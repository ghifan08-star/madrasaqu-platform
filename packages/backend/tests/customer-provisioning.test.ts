import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { getMemoryDbClient, getDatabaseClient, isPostgresDatabaseActive, PostgresDatabaseClient } from '../src/db/client.js';
import { credentialsRepository } from '../src/repositories/credentials.repository.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { hashPassword } from '../src/utils/password.js';

let server: any;
let base: string;
let superAdminToken: string;
const mem = getMemoryDbClient();

async function api(method: string, path: string, body?: any, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

before(async () => {
  const app = createApp();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  base = `http://127.0.0.1:${addr.port}/api/v1`;

  // Ensure test superadmin credential has known password in active store (Postgres or memory DB)
  let saUsername = 'superadmin';
  if (isPostgresDatabaseActive()) {
    const pg = getDatabaseClient() as PostgresDatabaseClient;
    let saCred = await pg.queryOne<any>('SELECT * FROM user_credentials WHERE is_super_admin = true LIMIT 1');
    if (!saCred) {
      const saUser = await pg.queryOne<any>("SELECT u.* FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'SUPER_ADMIN' LIMIT 1");
      const loc = await pg.queryOne<any>('SELECT * FROM locations LIMIT 1');
      assert.ok(saUser && loc, 'Seeded user and location required in PostgreSQL');
      saCred = await credentialsRepository.create({
        user_id: saUser.id,
        school_id: saUser.school_id || loc.school_id,
        location_id: loc.id,
        school_id_code: loc.school_id_code || 'MAK-ALH-001',
        username: `sa.pgtest.${Date.now().toString().slice(-4)}`,
        password_hash: hashPassword('TestSuperAdmin#2026'),
        login_status: 'ACTIVE',
        is_super_admin: true,
      });
    } else {
      await credentialsRepository.update(saCred.id, {
        password_hash: hashPassword('TestSuperAdmin#2026'),
        login_status: 'ACTIVE',
        failed_login_attempts: 0,
        locked_until: null,
      });
    }
    saUsername = saCred.username;
  } else {
    const saCred = mem.findAll('user_credentials', (c: any) => c.is_super_admin === true)[0];
    assert.ok(saCred, 'SuperAdmin credential fixture required');
    saUsername = saCred.username;
    mem.update('user_credentials', saCred.id, {
      password_hash: hashPassword('TestSuperAdmin#2026'),
      login_status: 'ACTIVE',
    });
  }

  const loginRes = await api('POST', '/auth/login', {
    schoolId: '',
    userId: saUsername,
    password: 'TestSuperAdmin#2026',
  });
  assert.equal(loginRes.status, 200, `SuperAdmin login must succeed: ${JSON.stringify(loginRes.json)}`);
  superAdminToken = loginRes.json.data.token;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (isPostgresDatabaseActive()) {
    await (getDatabaseClient() as PostgresDatabaseClient).close();
  }
});

test('GET /api/v1/users/meta/user-types returns 200 for authenticated admin', async () => {
  const res = await api('GET', '/users/meta/user-types', undefined, {
    Authorization: `Bearer ${superAdminToken}`,
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.ok(Array.isArray(res.json.data) && res.json.data.length > 0);
});

test('Super Admin provisions new school, inspects via x-school-id, creates School Admin, and enforces isolation + anti-escalation', async () => {
  const saHeaders = { Authorization: `Bearer ${superAdminToken}` };

  // 1. Create new school
  const schoolCode = `TST-${Date.now().toString().slice(-5)}`;
  const schoolRes = await api('POST', '/schools', {
    school_code: schoolCode,
    school_name: 'MA Simulasi Uji Terpadu',
    legal_entity_name: 'Yayasan Uji Terpadu',
    email: 'uji@simulasi.sch.id',
    phone: '021-5550101',
    city: 'Sleman',
    state: 'DI Yogyakarta',
  }, saHeaders);
  assert.equal(schoolRes.status, 201, `Create school failed: ${JSON.stringify(schoolRes.json)}`);
  const newSchoolId = schoolRes.json.data.id;

  // 2. Create branch for new school
  const locRes = await api('POST', '/locations', {
    school_id: newSchoolId,
    location_code: `${schoolCode}-PST`,
    location_name: 'Kampus Utama Uji',
    city: 'Sleman',
    state: 'DI Yogyakarta',
    status: 'ACTIVE',
  }, saHeaders);
  assert.equal(locRes.status, 201);
  const newLocId = locRes.json.data.id;

  // 3. Mode Pantau Sekolah via x-school-id scopes users & locations to new school
  const inspectHeaders = { ...saHeaders, 'x-school-id': newSchoolId };
  const usersInNewSchool = await api('GET', '/users', undefined, inspectHeaders);
  assert.equal(usersInNewSchool.status, 200);
  assert.equal(usersInNewSchool.json.data.length, 0);

  const locsInNewSchool = await api('GET', '/locations', undefined, inspectHeaders);
  assert.equal(locsInNewSchool.status, 200);
  assert.equal(locsInNewSchool.json.data.length, 1);
  assert.equal(locsInNewSchool.json.data[0].id, newLocId);

  // 4. Create School Admin in new school
  const userTypesRes = await api('GET', '/users/meta/user-types', undefined, inspectHeaders);
  const adminType = userTypesRes.json.data.find((t: any) => t.code === 'ADMIN');
  const rolesRes = await api('GET', '/roles', undefined, inspectHeaders);
  const schoolAdminRole = rolesRes.json.data.find((r: any) => r.code === 'SCHOOL_ADMIN');
  assert.ok(adminType && schoolAdminRole);

  const adminCreateRes = await api('POST', '/users', {
    school_id: newSchoolId,
    user_type_id: adminType.id,
    username: 'admin.simulasi',
    email: 'admin@simulasi.sch.id',
    first_name: 'Admin',
    last_name: 'Simulasi',
    role_ids: [schoolAdminRole.id],
    location_ids: [newLocId],
    primary_location_id: newLocId,
    create_login_access: true,
    login_password: 'SimUser#2026!',
  }, inspectHeaders);
  assert.equal(adminCreateRes.status, 201, `Create School Admin failed: ${JSON.stringify(adminCreateRes.json)}`);
  assert.equal(adminCreateRes.json.data.school_id, newSchoolId);

  // 5. Login as newly created School Admin
  const adminLoginRes = await api('POST', '/auth/login', {
    schoolId: schoolCode,
    userId: 'admin.simulasi',
    password: 'SimUser#2026!',
  });
  assert.equal(adminLoginRes.status, 200);
  assert.equal(adminLoginRes.json.data.context.is_super_admin, false);
  assert.equal(adminLoginRes.json.data.context.school_id, newSchoolId);
  const adminToken = adminLoginRes.json.data.token;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  // 6. Cross-tenant rejection for School Admin: x-school-id header is ignored and foreign school_id in body/query is rejected
  const foreignSchoolId = 'a0000000-0000-0000-0000-000000000001';
  const crossQueryRes = await api('GET', `/users?school_id=${foreignSchoolId}`, undefined, {
    ...adminHeaders,
    'x-school-id': foreignSchoolId,
  });
  assert.equal(crossQueryRes.status, 403);
  assert.equal(crossQueryRes.json.error.code, 'TENANT_VIOLATION');

  // 7. Privilege escalation prevention: School Admin cannot create SUPER_ADMIN user or access /saas/tenants
  const superAdminType = userTypesRes.json.data.find((t: any) => t.code === 'SUPER_ADMIN');
  if (superAdminType) {
    const escRes = await api('POST', '/users', {
      user_type_id: superAdminType.id,
      username: 'fake.super',
      email: 'fake@simulasi.sch.id',
      first_name: 'Fake',
      last_name: 'Super',
    }, adminHeaders);
    assert.equal(escRes.status, 400);
  }
  const saasRes = await api('GET', '/saas/tenants', undefined, adminHeaders);
  assert.equal(saasRes.status, 403);
});

test('Atomic user creation rolls back partial user record when role assignment fails', async () => {
  const saHeaders = { Authorization: `Bearer ${superAdminToken}` };
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const userTypesRes = await api('GET', '/users/meta/user-types', undefined, saHeaders);
  const staffType = userTypesRes.json.data.find((t: any) => t.code === 'STAFF');

  const failRes = await api('POST', '/users', {
    school_id: schoolId,
    user_type_id: staffType.id,
    username: 'atomic.rollback.test',
    email: 'atomic.rollback@test.sch.id',
    first_name: 'Atomic',
    last_name: 'Rollback',
    role_ids: [randomUUID()], // non-existent role triggers failure
  }, saHeaders);
  assert.equal(failRes.status, 400);

  // Verify no partial user record was left behind
  const leftover = await userRepository.findUsers({ schoolId, search: 'atomic.rollback.test' });
  assert.equal(leftover.length, 0, 'Partial user record must be rolled back');
});
