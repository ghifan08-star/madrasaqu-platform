import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { authService } from '../src/services/auth.service.js';
import { accessControlService } from '../src/services/access-control.service.js';
import { accessControlRepository } from '../src/repositories/access-control.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { validateSecurityConfig, isOriginAllowed } from '../src/config/security.js';
import { createLoginRateLimiter } from '../src/middleware/login-rate-limit.middleware.js';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';

let server: any, base: string, user: any, loc: string, other: string, foreign: string, token: string;
const mem = getMemoryDbClient();
const vehicleId = randomUUID();
before(async () => {
  const app = createApp();
  user = mem.findAll('users', u => u.username === 'vikram.verma')[0];
  const locations = mem.findAll('locations', l => l.school_id === user.school_id);
  const initialCredential = mem.findAll('user_credentials', c => c.user_id === user.id)[0];
  loc = initialCredential.location_id; other = locations.find(l => l.id !== loc).id;
  foreign = mem.findAll('locations', l => l.school_id !== user.school_id)[0].id;
  for (const row of mem.findAll('user_location_access', r => r.user_id === user.id)) mem.delete('user_location_access', row.id);
  mem.insert('user_location_access', { user_id: user.id, school_id: user.school_id, location_id: loc, is_primary: true });
  const role = randomUUID();
  mem.insert('roles', { id: role, school_id: user.school_id, code: 'TEST_TRANSPORT', is_active: true });
  mem.insert('user_roles', { user_id: user.id, role_id: role });
  const scope = mem.findAll('data_scopes', s => s.code === 'ONE_LOCATION')[0];
  for (const code of ['transport.vehicle.view', 'transport.vehicle.update', 'transport.trip.view', 'transport.trip.manage']) {
    const permission = mem.findAll('permissions', p => p.code === code)[0];
    assert.ok(permission, code);
    mem.insert('role_permissions', { role_id: role, permission_id: permission.id, data_scope_id: scope.id });
  }
  mem.insert('vehicles', { id: vehicleId, school_id: user.school_id, location_id: other, vehicle_number: 'TEST', registration_number: 'TEST', status: 'ACTIVE' });
  const credential = mem.findAll('user_credentials', c => c.user_id === user.id)[0];
  token = authService.generateToken({ userId: user.id, schoolId: user.school_id, credentialId: credential.id });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); });
async function request(path: string, options: RequestInit = {}) {
  return fetch(base + path, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
}

test('production configuration fails closed and exact CORS matching', () => {
  assert.throws(() => validateSecurityConfig({ NODE_ENV: 'production', JWT_SECRET: '', CORS_ORIGIN: '' }));
  assert.throws(() => validateSecurityConfig({ NODE_ENV: 'production', JWT_SECRET: randomBytes(48).toString('hex'), CORS_ORIGIN: '*' }));
  validateSecurityConfig({ NODE_ENV: 'production', JWT_SECRET: randomBytes(48).toString('hex'), CORS_ORIGIN: 'https://school.example' });
  assert.equal(isOriginAllowed('https://school.example.attacker.example', 'https://school.example'), false);
  assert.equal(isOriginAllowed('https://school.example', 'https://school.example'), true);
});
test('role grants cannot exceed caller permission or scope through single, bulk, or creation', async () => {
  const role = mem.insert('roles', { school_id: user.school_id, code: `TEST_${randomUUID()}`, name: 'Limited', is_active: true, is_system: false });
  const one = mem.findAll('data_scopes', s => s.code === 'ONE_LOCATION')[0];
  const all = mem.findAll('data_scopes', s => s.code === 'ALL_LOCATIONS')[0];
  const held = mem.findAll('permissions', p => p.code === 'transport.vehicle.view')[0];
  const unheld = mem.findAll('permissions', p => p.code === 'fees.refunds.create')[0];
  const context = { user_id: user.id, school_id: user.school_id, is_super_admin: false, is_school_super_admin: false,
    permissions: [{ code: held.code, hierarchy_level: one.hierarchy_level }, { code: 'roles.manage', hierarchy_level: one.hierarchy_level }] } as any;
  const selfAssignment = mem.insert('user_roles', { user_id: user.id, role_id: role.id, school_id: user.school_id });
  try {
    await assert.rejects(accessControlService.setRolePermission(role.id, unheld.id, one.id, context), /Security Violation/);
    await assert.rejects(accessControlService.setRolePermission(role.id, held.id, all.id, context), /Security Violation/);
    await assert.rejects(accessControlService.setRolePermissionsBulk(role.id, [{ permissionId: held.id, dataScopeId: all.id }], context), /Security Violation/);
    const delegated = await accessControlService.createRole({ code: `TEST_${randomUUID()}`, name: 'Delegated', permissions: [{ permissionId: unheld.id, dataScopeId: one.id }] }, context);
    await assert.rejects(accessControlService.updateUserRoles(user.id, [role.id, delegated.id], user.school_id, context), /Security Violation|permission/);
    mem.delete('roles', delegated.id);
    await accessControlService.setRolePermission(role.id, held.id, one.id, context);
  } finally { mem.delete('user_roles', selfAssignment.id); mem.delete('roles', role.id); }
});
test('school super admin cannot grant platform-wide scope through role creation or edits', async () => {
  const role = mem.insert('roles', { school_id: user.school_id, code: `SCHOOL_SCOPE_${randomUUID()}`, name: 'Scope Uji', is_active: true, is_system: false });
  const permission = mem.findAll('permissions', p => p.code === 'users.view')[0];
  const allSchools = mem.findAll('data_scopes', s => s.code === 'ALL_SCHOOLS')[0];
  const allLocations = mem.findAll('data_scopes', s => s.code === 'ALL_LOCATIONS')[0];
  const context = { user_id: user.id, school_id: user.school_id, is_super_admin: false, is_school_super_admin: true,
    permissions: [] } as any;
  try {
    await assert.rejects(accessControlService.setRolePermission(role.id, permission.id, allSchools.id, context), /Security Violation/);
    await assert.rejects(accessControlService.setRolePermissionsBulk(role.id, [{ permissionId: permission.id, dataScopeId: allSchools.id }], context), /Security Violation/);
    await assert.rejects(accessControlService.createRole({ code: `ESCALATE_${randomUUID()}`, name: 'Denied', permissions: [{ permissionId: permission.id, dataScopeId: allSchools.id }] }, context), /Security Violation/);
    assert.equal(mem.findAll('role_permissions', p => p.role_id === role.id).length, 0);
    await accessControlService.setRolePermissionsBulk(role.id, [{ permissionId: permission.id }], context);
    assert.equal(mem.findAll('role_permissions', p => p.role_id === role.id)[0].data_scope_id, allLocations.id);
  } finally {
    for (const row of mem.findAll('role_permissions', p => p.role_id === role.id)) mem.delete('role_permissions', row.id);
    for (const row of mem.findAll('audit_logs', a => a.record_id === role.id)) mem.delete('audit_logs', row.id);
    mem.delete('roles', role.id);
  }
});
test('school account cannot receive platform role or inherit historical ALL_SCHOOLS grant', async () => {
  const target = mem.findAll('users', u => u.school_id === user.school_id && u.id !== user.id)[0];
  const platformRole = mem.findAll('roles', r => r.school_id === null && r.code === 'SUPER_ADMIN')[0];
  const before = mem.findAll('user_roles', r => r.user_id === target.id).map(r => r.role_id).sort();
  const context = { user_id: user.id, school_id: user.school_id, is_super_admin: false, is_school_super_admin: true,
    permissions: [] } as any;
  assert.ok(!(await accessControlService.listRoles(context)).some(role => role.id === platformRole.id));
  assert.equal(await accessControlService.getRoleById(platformRole.id, context), null);
  await assert.rejects(accessControlService.updateUserRoles(target.id, [platformRole.id], user.school_id, context), /Platform-wide role/);
  assert.deepEqual(mem.findAll('user_roles', r => r.user_id === target.id).map(r => r.role_id).sort(), before);
  await assert.rejects(accessControlRepository.assignRoleToUser(target.id, platformRole.id, user.school_id, user.id), /Platform-wide role/);
  const historical = mem.insert('user_roles', { user_id: target.id, role_id: platformRole.id, school_id: user.school_id });
  const tenantRole = mem.insert('roles', { school_id: user.school_id, code: `HISTORICAL_${randomUUID()}`, name: 'Historical', is_active: true, is_system: false });
  const scope = mem.findAll('data_scopes', s => s.code === 'ALL_SCHOOLS')[0];
  const permission = mem.findAll('permissions', p => p.code === 'users.view')[0];
  const historicalGrant = mem.insert('role_permissions', { role_id: tenantRole.id, permission_id: permission.id, data_scope_id: scope.id, school_id: user.school_id });
  const historicalTenantRole = mem.insert('user_roles', { user_id: target.id, role_id: tenantRole.id, school_id: user.school_id });
  try {
    await assert.rejects(accessControlRepository.assignPermissionToRole(tenantRole.id, permission.id, scope.id, user.school_id), /Cross-tenant role permission scope/);
    assert.ok(!(await accessControlRepository.getUserRoles(target.id)).some(role => role.id === platformRole.id));
    assert.ok(!(await accessControlRepository.getUserEffectivePermissions(target.id)).some(permission => permission.scope_code === 'ALL_SCHOOLS'));
  } finally {
    mem.delete('user_roles', historicalTenantRole.id);
    mem.delete('role_permissions', historicalGrant.id);
    mem.delete('roles', tenantRole.id);
    mem.delete('user_roles', historical.id);
  }
});
test('valid session, invalid token and expired token through full auth route', async () => {
  assert.equal((await request('/auth/me')).status, 200);
  for (const bad of ['invalid', jwt.sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: -1 })]) {
    assert.equal((await request('/auth/me', { headers: { Authorization: `Bearer ${bad}` } })).status, 401);
  }
});
test('header membership and tenant are checked before route', async () => {
  assert.equal((await request('/auth/me', { headers: { 'x-branch-id': loc } })).status, 200);
  for (const id of [other, foreign, 'malformed']) {
    assert.equal((await request('/auth/me', { headers: { 'x-branch-id': id } })).status, 403);
  }
});
test('accepted student can authenticate before section placement without branch membership', async () => {
  const type = mem.findAll('user_types', t => t.code === 'STUDENT')[0];
  const id = randomUUID();
  const username = `accepted.${id.slice(0, 8)}`;
  const password = randomBytes(20).toString('hex');
  mem.insert('users', { id, school_id: user.school_id, user_type_id: type.id, username, email: `${username}@example.invalid`, status: 'ACTIVE' });
  const credential = mem.insert('user_credentials', { user_id: id, school_id: user.school_id, location_id: loc,
    school_id_code: 'DPA-DEL-001', username, password_hash: hashPassword(password), login_status: 'ACTIVE', is_super_admin: false });
  const application = mem.insert('admission_applications', { school_id: user.school_id, converted_student_id: id, status: 'ADMITTED', section_id: null });
  try {
    const login = await authService.login('DPA-DEL-001', username, password);
    assert.equal(login.context.active_location_id, loc);
    assert.deepEqual(login.context.permitted_location_ids, []);
    await assert.rejects(authService.buildUserContext(mem.findById('users', id) as any, other, credential as any), /Unauthorized branch/);
  } finally {
    mem.delete('admission_applications', application.id);
    mem.delete('user_credentials', credential.id);
    mem.delete('users', id);
  }
});
test('ONE_LOCATION remains the active branch even when user belongs to a second branch', async () => {
  const role = mem.findAll('roles', r => r.school_id === user.school_id && r.code === 'TEST_TRANSPORT')[0];
  const permission = mem.findAll('permissions', p => p.code === 'inventory.stock.view')[0];
  const scope = mem.findAll('data_scopes', s => s.code === 'ONE_LOCATION')[0];
  const grant = mem.insert('role_permissions', { role_id: role.id, permission_id: permission.id, data_scope_id: scope.id });
  const membership = mem.insert('user_location_access', { user_id: user.id, school_id: user.school_id, location_id: other });
  try {
    assert.equal((await request('/inventory/stock?location_id=' + loc)).status, 200);
    assert.equal((await request('/inventory/stock?location_id=' + other)).status, 403);
  } finally {
    mem.delete('role_permissions', grant.id);
    mem.delete('user_location_access', membership.id);
  }
});
test('transport list enforces omitted, snake_case, camelCase and conflicting branch filters', async () => {
  for (const path of ['/transport/vehicles', '/transport/trips']) {
    const own = await request(path + '?location_id=' + loc);
    assert.equal(own.status, 200);
    assert.equal((await request(path + '?location_id=' + other)).status, 403);
    assert.equal((await request(path + '?locationId=' + other)).status, 403);
    assert.equal((await request(path + '?locationId=' + loc + '&location_id=' + other)).status, 403);
    assert.equal((await request(path + '?location_id=' + loc + '&location_id=' + other)).status, 403);
  }
  const data = await (await request('/transport/vehicles')).json() as any;
  assert.ok(!data.data.some((v: any) => v.id === vehicleId));
});
test('direct object read and write outside branch rejected', async () => {
  assert.equal((await request('/transport/vehicles/' + vehicleId)).status, 403);
  assert.equal((await request('/transport/vehicles/' + vehicleId, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location_id: loc }) })).status, 403);
  assert.equal(mem.findById('vehicles', vehicleId).location_id, other);
});
test('conflicting tenant aliases cannot mask cross-tenant request', async () => {
  assert.equal((await request('/transport/vehicles?schoolId=' + user.school_id + '&school_id=' + randomUUID())).status, 403);
});
test('school admin retains all-branch access without gaining platform privilege', async () => {
  const admin = mem.findAll('users', u => u.username === 'superadmin' && u.school_id === user.school_id)[0];
  const context = await authService.buildUserContext(admin, other);
  assert.equal(context.is_super_admin, false);
  assert.equal(context.active_location_id, other);
  const result = await request('/transport/vehicles?location_id=' + other, { headers: { Authorization: `Bearer ${authService.generateToken({ userId: admin.id, schoolId: admin.school_id })}` } });
  assert.equal(result.status, 200);
});
test('disabled credential revokes its session', async () => {
  const credential = mem.findAll('user_credentials', c => c.user_id === user.id)[0];
  mem.update('user_credentials', credential.id, { login_status: 'DISABLED' });
  assert.equal((await request('/auth/me')).status, 401);
  mem.update('user_credentials', credential.id, { login_status: 'ACTIVE' });
});
test('only stored password authenticates; wrong password cannot replace hash', async () => {
  const credential = mem.findAll('user_credentials', c => c.user_id === user.id)[0];
  const password = randomBytes(32).toString('hex');
  const hash = hashPassword(password);
  mem.update('user_credentials', credential.id, { password_hash: hash });
  await assert.rejects(authService.login(credential.school_id_code, credential.username, randomBytes(32).toString('hex')));
  assert.equal(mem.findById('user_credentials', credential.id).password_hash, hash);
  assert.ok((await authService.login(credential.school_id_code, credential.username, password)).token);
});
test('login rate limit ignores forged forwarding headers', () => {
  const limiter = createLoginRateLimiter(2);
  let passes = 0, status = 0;
  const res: any = { setHeader() {}, status(value: number) { status = value; return this; }, json() {} };
  for (let i = 0; i < 3; i++) limiter({ ip: '127.0.0.1', headers: { 'x-forwarded-for': String(i) }, socket: {} } as any, res, () => passes++);
  assert.equal(passes, 2); assert.equal(status, 429);
});

test('legitimate platform admin survives and a tenant username alone never grants platform rights', async () => {
  const admin = mem.findAll('users', u => u.username === 'ghifan.superadmin')[0];
  assert.equal((await authService.buildUserContext(admin)).is_super_admin, true);
  const credential = mem.findAll('user_credentials', c => c.user_id === admin.id)[0];
  const password = randomBytes(32).toString('hex');
  mem.update('user_credentials', credential.id, { password_hash: hashPassword(password) });
  const result = await authService.login('', admin.username, password);
  assert.equal(result.context.is_super_admin, true);
  assert.equal((await request('/auth/me', { headers: { Authorization: `Bearer ${result.token}` } })).status, 200);
  assert.equal((await authService.buildUserContext({ ...user, username: admin.username })).is_super_admin, false);
  const legacySuper = mem.findAll('users', u => u.username === 'superadmin' && u.school_id === user.school_id)[0];
  assert.equal((await authService.buildUserContext(legacySuper)).is_super_admin, false);
});
test('CORS preflight grants only configured origins', async () => {
  const allowed = await request('/auth/login', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const denied = await request('/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://untrusted.example', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('role without transport permission is rejected and authorized own-branch object is readable', async () => {
  const student = mem.findAll('users', u => u.username === 'aarav.sharma')[0];
  mem.insert('user_credentials', { user_id: student.id, school_id: student.school_id, login_status: 'ACTIVE', password_changed_at: new Date().toISOString() });
  const denied = await request('/transport/vehicles', { headers: { Authorization: `Bearer ${authService.generateToken({ userId: student.id, schoolId: student.school_id })}` } });
  assert.equal(denied.status, 403);
  const id = randomUUID();
  mem.insert('vehicles', { id, school_id: user.school_id, location_id: loc, vehicle_number: 'OWN', registration_number: 'OWN', status: 'ACTIVE' });
  assert.equal((await request('/transport/vehicles/' + id)).status, 200);
});
test('trip mutation by foreign-branch ID is rejected before state changes', async () => {
  const id = randomUUID();
  mem.insert('transport_trips', { id, school_id: user.school_id, location_id: other, status: 'SCHEDULED' });
  assert.equal((await request('/transport/trips/' + id + '/start', { method: 'PUT' })).status, 403);
  assert.equal(mem.findById('transport_trips', id).status, 'SCHEDULED');
});
test('password reset timestamp invalidates an older session', async () => {
  const credential = mem.findAll('user_credentials', c => c.user_id === user.id)[0];
  const original = credential.password_changed_at;
  mem.update('user_credentials', credential.id, { password_changed_at: new Date(Date.now() + 2000).toISOString() });
  assert.equal((await request('/auth/me')).status, 401);
  mem.update('user_credentials', credential.id, { password_changed_at: original });
});
