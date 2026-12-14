/** Two fictional members must receive distinct FIFO queue positions. Disposable PostgreSQL only. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' ||
  url.pathname !== '/madrasaqu_corrective_057_clean') throw new Error('Disposable PG only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function main() {
  const principal = fixture.principals.find(p => p.label === 'admin');
  assert.ok(principal);
  const login = await call('/auth/login', undefined, 'POST', { schoolId: principal.schoolCode,
    userId: principal.username, password });
  assert.equal(login.status, 200);
  const token = login.body.data.token as string;
  const seed = (await pool.query<{ book_id: string }>(
    `SELECT book_id FROM library_issues WHERE school_id='a0000000-0000-0000-0000-000000000001' LIMIT 1`)).rows[0];
  assert.ok(seed);
  const people = (await pool.query<{ id: string; username: string }>(
    `SELECT id,username FROM users WHERE school_id='a0000000-0000-0000-0000-000000000001'
     AND username IN ('releaseqa_student_472d9fc6','releaseqa_staff_472d9fc6')`)).rows;
  assert.equal(people.length, 2);
  const memberIds: string[] = [];
  const reservationIds: string[] = [];
  try {
    for (const person of people) {
      const prior = (await pool.query<{ id: string }>(
        'SELECT id FROM library_members WHERE school_id=$1 AND user_id=$2',
        ['a0000000-0000-0000-0000-000000000001', person.id])).rows[0];
      if (prior) {
        const active = await call(`/library/members/${prior.id}`, token, 'PUT', { status: 'ACTIVE' });
        assert.equal(active.status, 200, JSON.stringify(active.body.error || {}));
        memberIds.push(prior.id);
      } else {
        const created = await call('/library/members', token, 'POST', { user_id: person.id,
          membership_type: person.username.includes('student') ? 'STUDENT' : 'STAFF',
          remarks: 'QA queue fixture' });
        assert.equal(created.status, 201, JSON.stringify(created.body.error || {}));
        memberIds.push(created.body.data.id);
      }
    }
    const attempts = await Promise.all(people.map(person => call('/library/reservations', token, 'POST', {
      book_id: seed.book_id, member_user_id: person.id, remarks: 'QA concurrent queue' })));
    for (const result of attempts) if (result.status === 201) reservationIds.push(result.body.data.id);
    const rows = (await pool.query<{ id: string; queue_position: number; status: string }>(
      `SELECT id,queue_position,status FROM library_reservations
       WHERE book_id=$1 AND member_user_id=ANY($2::uuid[]) AND status='ACTIVE'`,
      [seed.book_id, people.map(person => person.id)])).rows;
    console.log(JSON.stringify({ statuses: attempts.map(x => x.status), positions: rows.map(x => x.queue_position) }));
    assert.equal(rows.length, 2);
    assert.equal(new Set(rows.map(row => row.queue_position)).size, 2, 'Queue positions collided');
  } finally {
    for (const id of reservationIds) await call(`/library/reservations/${id}/cancel`, token, 'POST');
    for (const id of memberIds) await call(`/library/members/${id}`, token, 'PUT', { status: 'INACTIVE' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
