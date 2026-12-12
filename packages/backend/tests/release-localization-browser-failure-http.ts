/** Reproduces the browser localization Save failure with the real audit path. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const r = await fetch(base + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000) });
  return { status: r.status, body: await r.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label); assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200); return r.body.data.token as string;
}
async function main() {
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const before = (await pool.query<{ date_format: string }>('SELECT date_format FROM schools WHERE id=$1', [schoolId])).rows[0];
  assert.ok(before);
  const altered = before.date_format === 'DD-MM-YYYY' ? 'YYYY-MM-DD' : 'DD-MM-YYYY';
  try {
    assert.equal((await call('/config/settings/localization', student, 'PUT', { date_format: altered })).status, 403);
    assert.notEqual((await call(`/config/settings/localization?school_id=${schoolId}`, foreign, 'PUT', { date_format: altered })).status, 200);
    const saved = await call('/config/settings/localization', admin, 'PUT', { date_format: altered });
    assert.equal(saved.status, 200, JSON.stringify(saved.body.error || {}));
    assert.equal(saved.body.data.date_format, altered);
    const row = (await pool.query<{ date_format: string }>('SELECT date_format FROM schools WHERE id=$1', [schoolId])).rows[0];
    assert.equal(row.date_format, altered);
    const structured = (await pool.query<{ setting_value: string }>(
      "SELECT setting_value FROM school_settings WHERE school_id=$1 AND setting_key='date_format'", [schoolId])).rows[0];
    assert.equal(structured.setting_value, altered);
    const audit = (await pool.query<{ count: string }>(
      "SELECT count(*) FROM audit_logs WHERE school_id=$1 AND action='UPDATE_LOCALIZATION' AND new_values->>'date_format'=$2",
      [schoolId, altered])).rows[0];
    assert.ok(Number(audit.count) >= 1);
    const readback = await call('/config/settings/localization', admin);
    assert.equal(readback.status, 200); assert.equal(readback.body.data.date_format, altered);
    console.log(JSON.stringify({ save: true, pgSchool: true, pgStructured: true,
      audit: true, apiReadback: true, studentDenied: true, foreignDenied: true }));
  } finally {
    const restore = await call('/config/settings/localization', admin, 'PUT', { date_format: before.date_format });
    assert.equal(restore.status, 200, 'local fixture restore');
    assert.equal((await pool.query<{ date_format: string }>('SELECT date_format FROM schools WHERE id=$1',
      [schoolId])).rows[0].date_format, before.date_format);
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
