/** Pages 16-19: scheduled, cancelled, duplicate, filters, inbox security. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string; userId: string }>;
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
  const admin = await login('admin'), student = await login('student'), parent = await login('parent'),
    foreign = await login('foreign_admin');
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const studentId = manifest.principals.find(p => p.label === 'student')!.userId;
  const location = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id='a0000000-0000-0000-0000-000000000001' AND location_code='DEL-MAIN'")).rows[0];
  assert.ok(location);
  const input = { communication_type: 'NOTICE', title: `QA Schedule ${tag}`, message: `Pesan fixture ${tag}`,
    location_id: location.id, delivery_channel: 'IN_APP', audience_type: 'SPECIFIC_USERS',
    audience_filters: { user_ids: [studentId] }, scheduled_at: '2027-01-10T09:00:00+07:00' };
  assert.equal((await call('/communication/schedule', student, 'POST', input)).status, 403);
  const scheduled = await call('/communication/schedule', admin, 'POST', input);
  assert.equal(scheduled.status, 200, JSON.stringify(scheduled.body.error || {}));
  const id = scheduled.body.data.id as string;
  const createdAt = (await pool.query<{ created_at: Date }>(
    'SELECT created_at FROM communications WHERE id=$1', [id])).rows[0].created_at;
  const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(createdAt);
  const sameDay = await call(`/communication?startDate=${localDay}&endDate=${localDay}&page=1&pageSize=50`, admin);
  assert.equal(sameDay.status, 200);
  assert.ok(sameDay.body.data.some((row: any) => row.id === id), 'Date-only end must include the whole Indonesian day');
  const previousDay = new Date(Date.parse(`${localDay}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const previous = await call(`/communication?startDate=${previousDay}&endDate=${previousDay}&page=1&pageSize=50`, admin);
  assert.equal(previous.status, 200);
  assert.ok(!previous.body.data.some((row: any) => row.id === id));
  const search = await call(`/communication?search=${tag}&status=SCHEDULED&page=1&pageSize=5`, admin);
  assert.equal(search.status, 200);
  assert.ok(search.body.data.some((row: any) => row.id === id));
  assert.equal((await call(`/communication/${id}`, foreign)).status, 403);
  assert.equal((await call(`/communication/${id}/cancel`, parent, 'POST')).status, 403);
  const cancel = await call(`/communication/${id}/cancel`, admin, 'POST');
  assert.equal(cancel.status, 200, JSON.stringify(cancel.body.error || {}));
  assert.equal((await pool.query<{ status: string }>('SELECT status FROM communications WHERE id=$1', [id])).rows[0].status, 'CANCELLED');
  assert.equal((await call(`/communication/${id}/cancel`, admin, 'POST')).status, 400);
  const duplicate = await call(`/communication/${id}/duplicate`, admin, 'POST');
  assert.equal(duplicate.status, 201, JSON.stringify(duplicate.body.error || {}));
  const duplicateId = duplicate.body.data.id as string;
  assert.equal(duplicate.body.data.status, 'DRAFT');
  const edit = await call(`/communication/${duplicateId}/draft`, admin, 'PUT', { ...input,
    title: `QA Draft Edited ${tag}`, scheduled_at: undefined });
  assert.equal(edit.status, 200, JSON.stringify(edit.body.error || {}));
  assert.equal((await pool.query<{ title: string }>('SELECT title FROM communications WHERE id=$1', [duplicateId])).rows[0].title,
    `QA Draft Edited ${tag}`);
  assert.equal((await call(`/communication/${duplicateId}/draft`, admin, 'DELETE')).status, 200);
  const inbox = await call('/communication/inbox/me?readStatus=UNREAD&page=1&pageSize=5', student);
  assert.equal(inbox.status, 200);
  assert.ok(!inbox.body.data.some((row: any) => row.communication_id === id));
  assert.equal((await call('/communication/inbox/me?readStatus=UNREAD', parent)).status, 200);
  console.log(JSON.stringify({ schedule: true, cancel: true, duplicateDraftEditDelete: true,
    searchAndPagination: true, inclusiveCalendarDay: true, inboxUnread: true, pgReadback: true, roleDenied: true, tenantDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
