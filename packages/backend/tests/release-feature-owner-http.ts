/** Platform-owner feature entitlement mutation on disposable PostgreSQL only. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const owner = JSON.parse(readFileSync('/private/tmp/mq-release-platform-owner-fixture.json', 'utf8')) as { username: string };
const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const schoolId = 'a0000000-0000-0000-0000-000000000001', key = 'notifications_whatsapp';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(schoolCode: string, username: string) {
  const response = await call('/auth/login', undefined, 'POST', { schoolId: schoolCode, userId: username, password });
  assert.equal(response.status, 200, JSON.stringify(response.body.error || {}));
  return response.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const ownerToken = await login('', owner.username);
  const admin = fixture.principals.find(p => p.label === 'admin')!;
  const adminToken = await login(admin.schoolCode, admin.username);
  const before = (await pool.query<{ is_enabled: boolean; configuration: Record<string, unknown> }>(
    'SELECT is_enabled,configuration FROM school_features WHERE school_id=$1 AND feature_key=$2', [schoolId, key])).rows[0];
  assert.ok(before);
  const path = `/config/features/${key}?school_id=${schoolId}`;
  if (process.env.MQ_READBACK_ONLY === '1') {
    const api = await call(`/config/features?school_id=${schoolId}`, ownerToken);
    assert.equal(api.status, 200);
    assert.equal(before.is_enabled, true);
    assert.ok(api.body.data.some((row: any) => row.feature_key === key && row.is_enabled === true));
    console.log(JSON.stringify({ afterRestart: true, featureEnabled: true }));
    return;
  }
  if (process.env.MQ_RESTORE_FIXTURE === '1') {
    assert.equal(before.is_enabled, true);
    const restore = await call(path, ownerToken, 'PUT', { isEnabled: false, configuration: before.configuration });
    assert.equal(restore.status, 200, JSON.stringify(restore.body.error || {}));
    const after = (await pool.query<{ is_enabled: boolean }>(
      'SELECT is_enabled FROM school_features WHERE school_id=$1 AND feature_key=$2', [schoolId, key])).rows[0];
    assert.equal(after.is_enabled, false);
    console.log(JSON.stringify({ fixtureRestored: true }));
    return;
  }
  assert.equal(before.is_enabled, false);
  const denied = await call(path, adminToken, 'PUT', { isEnabled: true, configuration: before.configuration });
  assert.equal(denied.status, 400);
  const still = (await pool.query<{ is_enabled: boolean }>(
    'SELECT is_enabled FROM school_features WHERE school_id=$1 AND feature_key=$2', [schoolId, key])).rows[0];
  assert.equal(still.is_enabled, false);
  const enabled = await call(path, ownerToken, 'PUT', { isEnabled: true, configuration: before.configuration });
  assert.equal(enabled.status, 200, JSON.stringify(enabled.body.error || {}));
  const readback = await call(`/config/features?school_id=${schoolId}`, ownerToken);
  assert.equal(readback.status, 200);
  assert.ok(readback.body.data.some((row: any) => row.feature_key === key && row.is_enabled === true));
  const audit = (await pool.query<{ count: string }>(
    `SELECT count(*) FROM audit_logs WHERE school_id=$1 AND action='UPDATE_FEATURE' AND record_id=$2`,
    [schoolId, key])).rows[0];
  assert.ok(Number(audit.count) >= 1);
  console.log(JSON.stringify({ ownerWrite: 200, schoolAdminDenied: denied.status, pgReadback: true, auditRows: Number(audit.count) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
