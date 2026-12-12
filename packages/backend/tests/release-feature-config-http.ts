/** Local feature entitlement isolation check on disposable PostgreSQL. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1'+path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200);
  return r.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const key = 'homework';
  const row = (await pool.query<{ is_enabled: boolean; configuration: Record<string, unknown> }>(
    'SELECT is_enabled,configuration FROM school_features WHERE school_id=$1 AND feature_key=$2', [schoolId, key])).rows[0];
  assert.ok(row);
  const own = await call('/config/features', admin);
  assert.equal(own.status, 200);
  assert.ok(own.body.data.some((x: any) => x.feature_key === key));
  const other = await call(`/config/features?school_id=${schoolId}`, foreign);
  assert.equal(other.status, 403);
  const updated = await call(`/config/features/${key}`, admin, 'PUT', {
    isEnabled: !row.is_enabled, configuration: row.configuration });
  assert.equal(updated.status, 400);
  const after = (await pool.query<{ is_enabled: boolean; configuration: Record<string, unknown> }>(
    'SELECT is_enabled,configuration FROM school_features WHERE school_id=$1 AND feature_key=$2', [schoolId, key])).rows[0];
  assert.deepEqual(after, row);
  console.log(JSON.stringify({ ownRead: 200, foreignCrossTenantRead: other.status, schoolAdminWrite: updated.status, unchangedPg: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
