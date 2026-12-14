/** One physical copy must never have two simultaneous active loans. Disposable PostgreSQL only. */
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
  const seed = (await pool.query<{ book_id: string; member_user_id: string; location_id: string }>(
    `SELECT i.book_id,i.member_user_id,c.location_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id='a0000000-0000-0000-0000-000000000001' AND i.status='RETURNED'
     ORDER BY i.created_at LIMIT 1`)).rows[0];
  assert.ok(seed);
  const copy = await call('/library/copies', token, 'POST', { book_id: seed.book_id,
    location_id: seed.location_id, condition: 'GOOD', remarks: 'Concurrency fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  try {
    const payload = { book_copy_id: copyId, member_user_id: seed.member_user_id,
      due_date: '2026-12-28', remarks: 'Concurrency fixture' };
    const attempts = await Promise.all([
      call('/library/issues', token, 'POST', payload), call('/library/issues', token, 'POST', payload),
    ]);
    const rows = (await pool.query<{ id: string; status: string }>(
      'SELECT id,status FROM library_issues WHERE book_copy_id=$1 ORDER BY created_at', [copyId])).rows;
    const active = rows.filter(row => row.status === 'ISSUED');
    console.log(JSON.stringify({ statuses: attempts.map(x => x.status), activeLoans: active.length }));
    assert.equal(active.length, 1, 'A physical copy gained multiple active loans');
    assert.equal(attempts.filter(x => x.status === 201).length, 1);
  } finally {
    const active = (await pool.query<{ id: string }>(
      "SELECT id FROM library_issues WHERE book_copy_id=$1 AND status='ISSUED'", [copyId])).rows;
    for (const row of active) await call(`/library/issues/${row.id}/return`, token, 'POST', { condition: 'GOOD' });
    await call(`/library/copies/${copyId}`, token, 'PUT', { status: 'DISPOSED', remarks: 'Concurrency fixture completed' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
