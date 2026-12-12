/** Positive platform-owner SaaS mutation on the known disposable PostgreSQL database only. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { hashPassword } from '../src/utils/password.js';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifestPath = '/private/tmp/mq-release-platform-owner-fixture.json';
const base = 'http://127.0.0.1:4000/api/v1';
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });

async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}

async function ensureOwner() {
  if (existsSync(manifestPath)) return JSON.parse(readFileSync(manifestPath, 'utf8')) as { userId: string; username: string };
  const userId = randomUUID(), credentialId = randomUUID(), username = `releaseqa_platform_${randomUUID().slice(0, 8)}`;
  const credentialScope = (await pool.query<{ school_id: string; id: string }>(
    `SELECT school_id,id FROM locations WHERE school_id=(SELECT id FROM schools WHERE school_code='DPA')
     AND location_code='DEL-MAIN' AND deleted_at IS NULL`)).rows[0];
  assert.ok(credentialScope);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status,is_platform_owner)
      VALUES($1,NULL,'20000000-0000-0000-0000-000000000001',$2,$3,'Release QA Platform','ACTIVE',true)`,
      [userId, username, `${username}@example.invalid`]);
    await client.query(`INSERT INTO user_roles(user_id,role_id,school_id)
      VALUES($1,'40000000-0000-0000-0000-000000000001',NULL)`, [userId]);
    await client.query(`INSERT INTO user_credentials(id,user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin)
      VALUES($1,$2,$3,$4,'DPA',$5,$6,'ACTIVE',true)`,
      [credentialId, userId, credentialScope.school_id, credentialScope.id, username, hashPassword(password)]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  writeFileSync(manifestPath, JSON.stringify({ userId, credentialId, username }), { mode: 0o600 });
  return { userId, username };
}

async function login(schoolId: string, userId: string) {
  const response = await call('/auth/login', undefined, 'POST', { schoolId, userId, password });
  assert.equal(response.status, 200, JSON.stringify(response.body.error || {}));
  return response.body.data as { token: string; context: { is_super_admin: boolean } };
}

async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const owner = await ensureOwner();
  const ownerLogin = await login('', owner.username);
  assert.equal(ownerLogin.context.is_super_admin, true);
  const adminSpec = fixture.principals.find(p => p.label === 'admin')!;
  const admin = await login(adminSpec.schoolCode, adminSpec.username);
  assert.equal(admin.context.is_super_admin, false);
  const [plans, tenants, overview, denied] = await Promise.all([
    call('/saas/plans', ownerLogin.token), call('/saas/tenants?search=GWI', ownerLogin.token),
    call('/saas/overview', ownerLogin.token), call('/saas/plans', admin.token),
  ]);
  assert.equal(plans.status, 200); assert.equal(tenants.status, 200); assert.equal(overview.status, 200);
  assert.equal(denied.status, 403);
  assert.ok(plans.body.data.some((p: any) => p.code === 'Pro' && p.is_active));
  const target = (await pool.query<{ id: string; school_code: string }>("SELECT id,school_code FROM schools WHERE school_code='GWI'")).rows[0];
  assert.ok(target);
  if (process.env.MQ_ACTIVATION_READBACK === '1') {
    const preview = await call(`/saas/tenants/${target.id}/activation-preview`, ownerLogin.token);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.before, 'ACTIVE');
    const school = (await pool.query<{ status: string }>('SELECT status FROM schools WHERE id=$1', [target.id])).rows[0];
    assert.equal(school.status, 'ACTIVE');
    const audit = (await pool.query<{ count: string }>(
      "SELECT count(*) FROM audit_logs WHERE school_id=$1 AND action='ACTIVATE' AND record_id=$2",
      [target.id, target.id])).rows[0];
    assert.equal(Number(audit.count), 1);
    console.log(JSON.stringify({ activationAfterRestart: true, status: school.status, auditRows: Number(audit.count) }));
    return;
  }
  if (process.env.MQ_ACTIVATE_TEST === '1') {
    const initial = (await pool.query<{ status: string }>('SELECT status FROM schools WHERE id=$1', [target.id])).rows[0];
    assert.equal(initial.status, 'ACTIVE');
    await pool.query("UPDATE schools SET status='INACTIVE' WHERE id=$1", [target.id]);
    try {
      const preview = await call(`/saas/tenants/${target.id}/activation-preview`, ownerLogin.token);
      assert.equal(preview.status, 200);
      assert.equal(preview.body.data.before, 'INACTIVE');
      const body = { expected_status: 'INACTIVE', confirm_school_code: 'GWI', reason: 'Disposable owner activation QA' };
      const denied = await call(`/saas/tenants/${target.id}/activate`, admin.token, 'PUT', body);
      assert.equal(denied.status, 403);
      const wrong = await call(`/saas/tenants/${target.id}/activate`, ownerLogin.token, 'PUT',
        { ...body, confirm_school_code: 'DPA' });
      assert.equal(wrong.status, 409);
      const updated = await call(`/saas/tenants/${target.id}/activate`, ownerLogin.token, 'PUT', body);
      assert.equal(updated.status, 200, JSON.stringify(updated.body.error || {}));
      const stale = await call(`/saas/tenants/${target.id}/activate`, ownerLogin.token, 'PUT', body);
      assert.equal(stale.status, 409);
      const after = (await pool.query<{ status: string }>('SELECT status FROM schools WHERE id=$1', [target.id])).rows[0];
      assert.equal(after.status, 'ACTIVE');
      const audit = (await pool.query<{ count: string }>(
        "SELECT count(*) FROM audit_logs WHERE school_id=$1 AND action='ACTIVATE' AND record_id=$2",
        [target.id, target.id])).rows[0];
      assert.ok(Number(audit.count) >= 1);
      console.log(JSON.stringify({ activation: true, schoolAdminDenied: denied.status,
        wrongCode: wrong.status, staleWrite: stale.status, status: after.status, auditRows: Number(audit.count) }));
    } finally {
      await pool.query("UPDATE schools SET status='ACTIVE' WHERE id=$1 AND status='INACTIVE'", [target.id]);
    }
    return;
  }
  const current = await call(`/saas/tenants/${target.id}/subscription`, ownerLogin.token);
  assert.equal(current.status, 200);
  if (process.env.MQ_READBACK_ONLY === '1') {
    assert.equal(current.body.data.subscription.plan_code, 'Pro');
    assert.equal(current.body.data.subscription.status, 'ACTIVE');
    const pgSubscription = (await pool.query<{ plan_code: string; status: string }>(
      'SELECT plan_code,status FROM school_subscriptions WHERE school_id=$1', [target.id])).rows[0];
    assert.equal(pgSubscription.plan_code, 'Pro');
    assert.equal(pgSubscription.status, 'ACTIVE');
    const history = (await pool.query<{ count: string }>(
      'SELECT count(*) FROM subscription_history WHERE school_id=$1', [target.id])).rows[0];
    assert.equal(Number(history.count), 1);
    console.log(JSON.stringify({ afterRestart: true, plan: pgSubscription.plan_code,
      status: pgSubscription.status, history: Number(history.count), schoolAdminDenied: denied.status }));
    return;
  }
  assert.equal(current.body.data.subscription, null);
  const input = { plan_code: 'Pro', status: 'ACTIVE', starts_on: '2026-12-12', ends_on: '2027-12-11',
    expected_status: 'UNSPECIFIED', confirm_school_code: 'GWI', reason: 'Disposable platform owner SaaS mutation QA' };
  const preview = await call(`/saas/tenants/${target.id}/subscription/preview`, ownerLogin.token, 'POST', input);
  assert.equal(preview.status, 200, JSON.stringify(preview.body.error || {}));
  const deniedWrite = await call(`/saas/tenants/${target.id}/subscription`, admin.token, 'PUT', input);
  assert.equal(deniedWrite.status, 403);
  const wrongCode = await call(`/saas/tenants/${target.id}/subscription`, ownerLogin.token, 'PUT', { ...input, confirm_school_code: 'DPA' });
  assert.equal(wrongCode.status, 409);
  const updated = await call(`/saas/tenants/${target.id}/subscription`, ownerLogin.token, 'PUT', input);
  assert.equal(updated.status, 200, JSON.stringify(updated.body.error || {}));
  const stale = await call(`/saas/tenants/${target.id}/subscription`, ownerLogin.token, 'PUT', input);
  assert.equal(stale.status, 409);
  const readback = await call(`/saas/tenants/${target.id}/subscription`, ownerLogin.token);
  assert.equal(readback.status, 200);
  assert.equal(readback.body.data.subscription.plan_code, 'Pro');
  assert.equal(readback.body.data.subscription.status, 'ACTIVE');
  const pgSubscription = (await pool.query<{ plan_code: string; status: string }>(
    'SELECT plan_code,status FROM school_subscriptions WHERE school_id=$1', [target.id])).rows[0];
  assert.equal(pgSubscription.plan_code, 'Pro'); assert.equal(pgSubscription.status, 'ACTIVE');
  const history = (await pool.query<{ count: string }>('SELECT count(*) FROM subscription_history WHERE school_id=$1', [target.id])).rows[0];
  assert.equal(Number(history.count), 1);
  console.log(JSON.stringify({ ownerPositive: true, schoolAdminDenied: deniedWrite.status,
    wrongCode: wrongCode.status, staleWrite: stale.status, plan: pgSubscription.plan_code,
    status: pgSubscription.status, history: Number(history.count) }));
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
