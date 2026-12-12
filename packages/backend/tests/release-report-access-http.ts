/** Direct report API permission/tenant regression on the disposable 057 fixture. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
    dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' ||
    dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const base = 'http://127.0.0.1:4000/api/v1';
async function request(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = manifest.principals.find(p => p.label === label);
  assert.ok(principal, `Missing ${label} fixture`);
  const response = await request('/auth/login', undefined, 'POST', {
    schoolId: principal.schoolCode, userId: principal.username, password,
  });
  assert.equal(response.status, 200, `${label} login`);
  return response.body.data.token as string;
}

async function main() {
  const [admin, foreignAdmin, branchAdmin, finance, student, parent] = await Promise.all(
    ['admin', 'foreign_admin', 'branch_admin', 'finance', 'student', 'parent'].map(login));
  const report = '/fees/reports/daily_collection';
  assert.equal((await request(report, admin)).status, 200, 'School admin fee report');
  assert.equal((await request(report, foreignAdmin)).status, 200, 'Foreign admin own fee report');
  const otherBranch = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'",
    ['a0000000-0000-0000-0000-000000000001'])).rows[0];
  assert.ok(otherBranch);
  assert.equal((await request(report, branchAdmin)).status, 200, 'Branch admin own fee report');
  assert.equal((await request(`${report}?locationId=${otherBranch.id}`, branchAdmin)).status, 403,
    'Branch admin must not export another branch fee report');
  for (const [label, token] of [['finance', finance], ['student', student], ['parent', parent]] as const) {
    assert.equal((await request(report, token)).status, 403, `${label} must not export fee report`);
  }
  assert.equal((await request(report)).status, 401, 'Anonymous fee report');

  const message = (await pool.query<{ id: string }>(
    "SELECT id FROM communications WHERE school_id=$1 AND title LIKE 'QA IN_APP %' ORDER BY created_at DESC LIMIT 1",
    ['a0000000-0000-0000-0000-000000000001'])).rows[0];
  assert.ok(message, 'Expected fictional DPA communication fixture');
  const delivery = `/communication/${message.id}/delivery-report`;
  assert.equal((await request(delivery, admin)).status, 200, 'Own delivery report');
  assert.ok([400, 403, 404].includes((await request(delivery, foreignAdmin)).status),
    'Foreign tenant must not receive direct delivery report');
  for (const [label, token] of [['student', student], ['parent', parent]] as const) {
    assert.equal((await request(delivery, token)).status, 403, `${label} delivery report`);
  }
  assert.equal((await request(delivery)).status, 401, 'Anonymous delivery report');

  assert.equal((await request('/audit?limit=5', admin)).status, 200, 'School audit read');
  assert.equal((await request('/audit?limit=5', student)).status, 403, 'Student audit read');
  assert.equal((await request('/audit?limit=5', parent)).status, 403, 'Parent audit read');
  console.log(JSON.stringify({ feeReport: 'authorized, branch and role denied', deliveryReport: 'tenant and role denied',
    audit: 'authorized and denied', database: 'disposable PostgreSQL' }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
