import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { accessControlService } from '../src/services/access-control.service.js';
import { profileRepository } from '../src/repositories/profile.repository.js';
import { userService } from '../src/services/user.service.js';
import { UserContext } from '../src/types/index.js';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.MADRASAQU_UAT_PG_TEST !== '1' || url.hostname !== '127.0.0.1' || url.port !== '55435' || url.pathname !== '/madrasaqu_uat_handover_46') {
  throw new Error('Refusing non-isolated PostgreSQL target');
}
const db = getDatabaseClient();
if (!(db instanceof PostgresDatabaseClient)) throw new Error('PostgreSQL is required');
after(async () => { await db.close(); });

test('official migration registers UAT permissions without default grants and permits scoped school role setup', async () => {
  const codes = ['users.manage_login', ...[
    'dashboard.view', 'books.view', 'books.manage', 'copies.manage', 'members.manage',
    'issue.manage', 'reservation.manage', 'fines.manage', 'reports.view', 'settings.manage',
  ].map(code => `library.${code}`)];
  const catalog = (await db.query<{ id: string; code: string; scope: string }>(
    `SELECT p.id, p.code, s.code AS scope FROM permissions p JOIN data_scopes s ON s.id = p.default_scope_id WHERE p.code = ANY($1::text[])`, [codes]
  )).rows;
  assert.deepEqual(new Set(catalog.map(item => item.code)), new Set(codes));
  assert.ok(catalog.every(item => item.scope === 'ALL_LOCATIONS'));
  const grants = await db.queryOne<{ count: string }>(
    `SELECT count(*)::text AS count FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id JOIN roles r ON r.id = rp.role_id
     WHERE p.code = ANY($1::text[]) AND r.school_id IS NULL`, [codes]
  );
  assert.equal(Number(grants?.count), 0);

  const actor = await db.queryOne<{ id: string; school_id: string }>('SELECT id, school_id FROM users WHERE school_id IS NOT NULL LIMIT 1');
  const rolePermission = await db.queryOne<{ id: string; scope_id: string }>(
    `SELECT p.id, rp.data_scope_id AS scope_id FROM roles r JOIN role_permissions rp ON rp.role_id = r.id JOIN permissions p ON p.id = rp.permission_id WHERE r.code = 'SCHOOL_ADMIN' AND r.school_id IS NULL AND p.code = 'roles.manage' LIMIT 1`
  );
  const locationScope = await db.queryOne<{ id: string }>(`SELECT id FROM data_scopes WHERE code = 'ALL_LOCATIONS'`);
  assert.ok(actor && rolePermission && locationScope);
  const context = {
    user_id: actor.id, school_id: actor.school_id, is_super_admin: false, is_school_super_admin: false,
    permissions: [{ code: 'roles.manage', hierarchy_level: 80, scope_code: 'ALL_LOCATIONS' }],
  } as UserContext;
  const role = await accessControlService.createRole({
    code: `UAT_LOGIN_${randomUUID().slice(0, 8)}`, name: 'UAT Operator Akun',
    permissions: [{ permissionId: catalog.find(item => item.code === 'users.manage_login')!.id, dataScopeId: locationScope.id }],
  }, context);
  assert.equal(role.school_id, actor.school_id);
  const assigned = await db.queryOne<{ count: string }>(
    `SELECT count(*)::text AS count FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1 AND p.code = 'users.manage_login'`, [role.id]
  );
  assert.equal(Number(assigned?.count), 1);
});

test('parent links reject cross-tenant users on PostgreSQL', async () => {
  const users = (await db.query<{ id: string; school_id: string }>(
    'SELECT id, school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL ORDER BY school_id, id'
  )).rows;
  const first = users[0];
  const other = users.find(item => item.school_id !== first?.school_id);
  assert.ok(first && other);
  await assert.rejects(
    profileRepository.linkParentStudent(first.school_id, first.id, other.id, 'GUARDIAN'),
    /same school/
  );
});

test('login provisioning rejects a branch from another school', async () => {
  const locations = (await db.query<{ id: string; school_id: string }>(
    'SELECT id, school_id FROM locations WHERE deleted_at IS NULL ORDER BY school_id, id'
  )).rows;
  const home = locations[0];
  const foreign = locations.find(item => item.school_id !== home?.school_id);
  assert.ok(home && foreign);
  const type = await db.queryOne<{ id: string }>(`SELECT id FROM user_types WHERE code = 'STAFF' AND school_id IS NULL LIMIT 1`);
  assert.ok(type);
  const suffix = randomUUID().slice(0, 8);
  const user = await db.insert<{ id: string }>('users', {
    school_id: home.school_id, user_type_id: type.id, username: `uat.boundary.${suffix}`,
    email: `uat-boundary-${suffix}@example.invalid`, first_name: 'UAT', status: 'ACTIVE',
  });
  await assert.rejects(
    userService.createUserLoginAccess(user.id, { locationId: home.id },
      { user_id: user.id, school_id: home.school_id, is_super_admin: false } as UserContext),
    /Password must be at least 6 characters/
  );
  await assert.rejects(
    userService.createUserLoginAccess(user.id, { password: 'FictitiousPass123!', locationId: foreign.id },
      { user_id: user.id, school_id: home.school_id, is_super_admin: false } as UserContext),
    /does not belong/
  );
  const credential = await db.queryOne<{ id: string }>('SELECT id FROM user_credentials WHERE user_id = $1', [user.id]);
  assert.equal(credential, null);
});
