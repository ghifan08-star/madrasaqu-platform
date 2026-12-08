import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { AccessControlRepository } from '../src/repositories/access-control.repository.js';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { isDatabaseConfigured } from '../src/config/env.js';

import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { credentialsRepository } from '../src/repositories/credentials.repository.js';
import { hashPassword } from '../src/utils/password.js';

const db = getDatabaseClient() as PostgresDatabaseClient;
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || !isDatabaseConfigured() || !(db instanceof PostgresDatabaseClient)) {
  throw new Error('RBAC integration test requires the isolated loopback database');
}
const repo = new AccessControlRepository();
let lastToken: string;

test('RBAC persists reads, writes, revocation and branch/class/section membership across repository reinitialization', async () => {
  const schools = await db.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 2');
  assert.equal(schools.rows.length, 2);
  const schoolId = schools.rows[0].id;
  const otherSchoolId = schools.rows[1].id;
  const user = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE school_id = $1 LIMIT 1', [schoolId]);
  const location = await db.queryOne<{ id: string }>('SELECT id FROM locations WHERE school_id = $1 LIMIT 1', [schoolId]);
  const otherLocation = await db.queryOne<{ id: string }>('SELECT id FROM locations WHERE school_id = $1 LIMIT 1', [otherSchoolId]);
  const permission = (await repo.getPermissions())[0];
  const scope = (await repo.getDataScopes()).find(s => s.code === 'ONE_LOCATION');
  assert.ok(user && location && otherLocation && permission && scope);
  const code = `TEST_${randomUUID().slice(0, 8)}`;
  const role = await repo.createRole({ school_id: schoolId, code, name: 'Local RBAC test', description: '', is_system: false, is_active: true } as any);
  await repo.assignPermissionToRole(role.id, permission.id, scope.id, schoolId);
  await repo.assignRoleToUser(user.id, role.id, schoolId);
  await repo.assignLocationToUser(user.id, location.id, schoolId);
  const classId = randomUUID(), sectionId = randomUUID();
  await repo.assignClassToUser(user.id, classId, schoolId);
  await repo.assignSectionToUser(user.id, sectionId, schoolId);
  const restartedId = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e',
    "const { AccessControlRepository } = await import('./src/repositories/access-control.repository.ts'); const role = await new AccessControlRepository().getRoleByCode(process.argv[1], process.argv[2]); process.stdout.write(role?.id || ''); process.exit(0);",
    code, schoolId], { cwd: process.cwd(), env: process.env, encoding: 'utf8' });
  assert.equal(restartedId, role.id);
  const reopened = new AccessControlRepository();
  assert.equal((await reopened.getRoleByCode(code, schoolId))?.id, role.id);
  assert.ok((await reopened.getRolePermissions(role.id)).some(p => p.permission.id === permission.id));
  assert.ok((await reopened.getUserRoles(user.id)).some(r => r.id === role.id));
  assert.ok((await reopened.getUserLocationAccess(user.id)).some(l => l.location_id === location.id));
  assert.ok((await reopened.getUserClassAccess(user.id)).some(c => c.class_id === classId));
  assert.ok((await reopened.getUserSectionAccess(user.id)).some(c => c.section_id === sectionId));
  await assert.rejects(repo.assignLocationToUser(user.id, otherLocation.id, schoolId), /Cross-tenant/);
  await assert.rejects(repo.assignRoleToUser(user.id, role.id, otherSchoolId), /Cross-tenant/);
  assert.equal((await repo.revokePermissionFromRole(role.id, permission.id)), true);
  assert.equal((await reopened.getRolePermissions(role.id)).some(p => p.permission.id === permission.id), false);
  await repo.removeRoleFromUser(user.id, role.id);
  assert.equal((await reopened.getUserRoles(user.id)).some(r => r.id === role.id), false);
  await repo.deleteRole(role.id);
  assert.equal(await reopened.getRoleByCode(code, schoolId), null);
});

test('Fees HTTP authorization reads PostgreSQL grants on every request and fails closed', async () => {
  const user = await db.queryOne<any>("SELECT * FROM users WHERE school_id IS NOT NULL AND status = 'ACTIVE' AND username <> 'ghifan.superadmin' LIMIT 1");
  const location = await db.queryOne<any>('SELECT * FROM locations WHERE school_id = $1 LIMIT 1', [user.school_id]);
  const other = await db.queryOne<any>('SELECT * FROM locations WHERE school_id <> $1 LIMIT 1', [user.school_id]);
  const role = await repo.createRole({school_id:user.school_id,code:'HTTP_' + randomUUID(),name:'HTTP fixture',is_active:true,is_system:false} as any);
  const permission = (await repo.getPermissions()).find(p => p.code === 'fees.read')!;
  const scope = (await repo.getDataScopes()).find(s => s.code === 'ONE_LOCATION')!;
  const credential = await credentialsRepository.create({user_id:user.id,school_id:user.school_id,location_id:location.id,school_id_code:'TEST-'+randomUUID().slice(0,8),username:'http-'+randomUUID().slice(0,8),password_hash:hashPassword(randomBytes(32).toString('hex')),is_super_admin:false});
  await repo.assignRoleToUser(user.id,role.id,user.school_id);
  await repo.assignLocationToUser(user.id,location.id,user.school_id);
  const token = authService.generateToken({userId:user.id,schoolId:user.school_id,credentialId:credential.id});
  lastToken = token;
  const server = createApp().listen(0,'127.0.0.1');
  await new Promise<void>(r => server.once('listening',r));
  const url = `http://127.0.0.1:${(server.address() as any).port}/api/v1/fees/heads`;
  const request = (suffix = '') => fetch(url + suffix,{headers:{Authorization:`Bearer ${token}`,'x-branch-id':location.id}});
  try {
    assert.equal((await request()).status,403);
    await repo.assignPermissionToRole(role.id,permission.id,scope.id,user.school_id);
    assert.equal((await request()).status,200);
    assert.equal((await request('?locationId='+other.id)).status,403);
    assert.equal((await request('?school_id='+other.school_id)).status,403);
    await repo.revokePermissionFromRole(role.id,permission.id);
    assert.equal((await request()).status,403);
  } finally {
    await new Promise<void>(r => server.close(() => r()));
    await repo.removeRoleFromUser(user.id,role.id);
    await repo.deleteRole(role.id);
    await db.query('DELETE FROM user_credentials WHERE id = $1',[credential.id]);
  }
});

test('database failure does not return in-memory RBAC grants', async () => {
  await db.close();
  await assert.rejects(repo.getPermissions());
  const server = createApp().listen(0,'127.0.0.1');
  await new Promise<void>(r=>server.once('listening',r));
  try {
    const response=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/v1/fees/heads`,{headers:{Authorization:`Bearer ${lastToken}`}});
    assert.equal(response.status,500);
  } finally {await new Promise<void>(r=>server.close(()=>r()));}
});
