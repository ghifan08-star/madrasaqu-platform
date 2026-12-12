/** Pages 5-6: period validation, remove-cell version and prior-version activation. */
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
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const r = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: r.status, body: await r.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label); assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200); return r.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const good = '/timetables/preview-periods?first_period_start_time=08:00&last_period_end_time=12:30&period_duration_minutes=60&lunch_start_time=10:00&lunch_end_time=10:30';
  assert.equal((await call(good, admin)).status, 200);
  assert.equal((await call(good, student)).status, 403);
  for (const bad of [
    good.replace('duration_minutes=60', 'duration_minutes=10'),
    good.replace('lunch_start_time=10:00', 'lunch_start_time=07:00'),
    good.replace('last_period_end_time=12:30', 'last_period_end_time=07:00'),
    good.replace('first_period_start_time=08:00', 'first_period_start_time=99:00'),
  ]) assert.equal((await call(bad, admin)).status, 400);
  const master = (await pool.query<{ id: string; version_no: number; academic_session_id: string; location_id: string }>(
    `SELECT id,version_no,academic_session_id,location_id FROM timetable_master
     WHERE school_id='a0000000-0000-0000-0000-000000000001' AND status='ACTIVE'
     ORDER BY created_at DESC LIMIT 1`)).rows[0]; assert.ok(master);
  const original = (await pool.query<{ day_of_week: string; period_no: number; class_id: string; section_id: string }>(
    'SELECT day_of_week,period_no,class_id,section_id FROM timetable_details WHERE timetable_master_id=$1 ORDER BY period_no', [master.id])).rows;
  assert.ok(original.length >= 2);
  const historyPath = `/timetables/history?sessionId=${master.academic_session_id}&locationId=${master.location_id}`;
  assert.equal((await call(historyPath, foreign)).status, 403);
  const removed = await call(`/timetables/${master.id}/remove-cell`, admin, 'POST', original[0]);
  assert.equal(removed.status, 200, JSON.stringify(removed.body.error || {}));
  const nextId = removed.body.data.master.id as string;
  assert.ok(removed.body.data.master.version_no > master.version_no);
  assert.equal((await pool.query('SELECT id FROM timetable_details WHERE timetable_master_id=$1', [nextId])).rowCount, original.length - 1);
  assert.equal((await call(`/timetables/${nextId}/remove-cell`, student, 'POST', original[1])).status, 403);
  const activeAfterRemove = await call(`/timetables/active?sessionId=${master.academic_session_id}&locationId=${master.location_id}`, admin);
  assert.equal(activeAfterRemove.status, 200);
  assert.equal(activeAfterRemove.body.data.master.id, nextId);
  const restored = await call(`/timetables/${master.id}/activate`, admin, 'POST');
  assert.equal(restored.status, 200, JSON.stringify(restored.body.error || {}));
  assert.equal((await call(`/timetables/${nextId}/activate`, student, 'POST')).status, 403);
  const active = await call(`/timetables/active?sessionId=${master.academic_session_id}&locationId=${master.location_id}`, admin);
  assert.equal(active.status, 200);
  assert.equal(active.body.data.master.id, master.id);
  assert.equal((await pool.query('SELECT id FROM timetable_details WHERE timetable_master_id=$1', [master.id])).rowCount, original.length);
  assert.equal((await pool.query("SELECT id FROM timetable_master WHERE academic_session_id=$1 AND location_id=$2 AND status='ACTIVE'",
    [master.academic_session_id, master.location_id])).rowCount, 1);
  const history = await call(historyPath, admin);
  assert.equal(history.status, 200);
  console.log(JSON.stringify({ periodValid: true, invalidBoundaries: 4, removedCellVersion: nextId,
    restoredOriginal: true, singleActiveVersion: true, studentDenied: true, foreignDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
