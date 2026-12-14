/** Prepare one fictional active overdue loan for browser report/return/fine retest. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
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
  if (process.argv.includes('--cleanup')) {
    const saved = JSON.parse(readFileSync('/private/tmp/mq-release-library-overdue-fixture.json', 'utf8')) as {
      copyId: string; issueId: string;
    };
    const issue = (await pool.query<{ status: string }>(
      'SELECT status FROM library_issues WHERE id=$1', [saved.issueId])).rows[0];
    assert.equal(issue?.status, 'RETURNED', 'Return the loan before disposing its fixture copy');
    const updated = await call(`/library/copies/${saved.copyId}`, token, 'PUT', {
      status: 'DISPOSED', remarks: 'Overdue browser fixture completed' });
    assert.equal(updated.status, 200, JSON.stringify(updated.body.error || {}));
    const copy = (await pool.query<{ status: string }>(
      'SELECT status FROM library_book_copies WHERE id=$1', [saved.copyId])).rows[0];
    assert.equal(copy?.status, 'DISPOSED');
    console.log(JSON.stringify({ fixtureCopy: copy.status, loan: issue.status }));
    return;
  }
  const seed = (await pool.query<{ book_id: string; member_user_id: string; location_id: string }>(
    `SELECT i.book_id,i.member_user_id,c.location_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id='a0000000-0000-0000-0000-000000000001' AND i.status='RETURNED'
     ORDER BY i.created_at LIMIT 1`)).rows[0];
  assert.ok(seed);
  const copy = await call('/library/copies', token, 'POST', { book_id: seed.book_id,
    location_id: seed.location_id, condition: 'GOOD', remarks: 'Overdue browser fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  const issue = await call('/library/issues', token, 'POST', { book_copy_id: copyId,
    member_user_id: seed.member_user_id, due_date: '2026-12-11', remarks: 'Overdue browser fixture' });
  assert.equal(issue.status, 201, JSON.stringify(issue.body.error || {}));
  const issueId = issue.body.data.id as string;
  const stored = (await pool.query<{ status: string; due_date: string }>(
    'SELECT status,due_date::text FROM library_issues WHERE id=$1', [issueId])).rows[0];
  assert.equal(stored.status, 'ISSUED');
  assert.equal(stored.due_date, '2026-12-11');
  const path = '/private/tmp/mq-release-library-overdue-fixture.json';
  writeFileSync(path, JSON.stringify({ copyId, issueId, bookId: seed.book_id }), { mode: 0o600 });
  console.log(JSON.stringify({ fixturePath: path, copyCode: copy.body.data.copy_code,
    dueDate: stored.due_date, status: stored.status }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
