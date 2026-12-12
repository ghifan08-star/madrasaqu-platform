/** Operational renewal and reservation cancellation on disposable PostgreSQL. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PG only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label); assert.ok(p);
  const result = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(result.status, 200); return result.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const seed = (await pool.query<{ book_id: string; member_user_id: string; location_id: string }>(
    `SELECT i.book_id,i.member_user_id,c.location_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id='a0000000-0000-0000-0000-000000000001' AND i.status='RETURNED'
     ORDER BY i.created_at LIMIT 1`)).rows[0]; assert.ok(seed);
  const reservation = await call('/library/reservations', admin, 'POST', {
    book_id: seed.book_id, member_user_id: seed.member_user_id, remarks: 'Cancel fixture' });
  assert.equal(reservation.status, 201, JSON.stringify(reservation.body.error || {}));
  const reservationId = reservation.body.data.id as string;
  const cancel = await call(`/library/reservations/${reservationId}/cancel`, admin, 'POST');
  assert.equal(cancel.status, 200, JSON.stringify(cancel.body.error || {}));
  const pgReservation = (await pool.query<{ status: string }>('SELECT status FROM library_reservations WHERE id=$1', [reservationId])).rows[0];
  assert.equal(pgReservation.status, 'CANCELLED');
  const foreignList = await call('/library/reservations', foreign);
  assert.equal(foreignList.status, 200);
  assert.ok(!foreignList.body.data.some((row: any) => row.id === reservationId));
  assert.equal((await call(`/library/reservations/${reservationId}/cancel`, student, 'POST')).status, 403);

  const copy = await call('/library/copies', admin, 'POST', { book_id: seed.book_id,
    location_id: seed.location_id, condition: 'GOOD', remarks: 'Renew fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  try {
    const issue = await call('/library/issues', admin, 'POST', { book_copy_id: copyId,
      member_user_id: seed.member_user_id, due_date: '2026-12-19' });
    assert.equal(issue.status, 201, JSON.stringify(issue.body.error || {}));
    const issueId = issue.body.data.id as string;
    const before = (await pool.query<{ due_date: string; renewal_count: number }>(
      'SELECT due_date,renewal_count FROM library_issues WHERE id=$1', [issueId])).rows[0];
    assert.equal((await call(`/library/issues/${issueId}/renew`, student, 'POST')).status, 403);
    const renewal = await call(`/library/issues/${issueId}/renew`, admin, 'POST');
    assert.equal(renewal.status, 200, JSON.stringify(renewal.body.error || {}));
    const after = (await pool.query<{ due_date: string; renewal_count: number }>(
      'SELECT due_date,renewal_count FROM library_issues WHERE id=$1', [issueId])).rows[0];
    assert.equal(after.renewal_count, before.renewal_count + 1);
    assert.ok(String(after.due_date) > String(before.due_date));
    const readback = await call(`/library/issues?book_copy_id=${copyId}`, admin);
    assert.equal(readback.status, 200);
    assert.ok(readback.body.data.some((row: any) => row.id === issueId && row.renewal_count === after.renewal_count));
    const returned = await call(`/library/issues/${issueId}/return`, admin, 'POST', { condition: 'GOOD' });
    assert.equal(returned.status, 200, JSON.stringify(returned.body.error || {}));
    console.log(JSON.stringify({ reservationCancel: pgReservation.status, renewalCount: after.renewal_count,
      dueDateExtended: true, tenantDenied: true, studentDenied: true, returned: true }));
  } finally {
    await call(`/library/copies/${copyId}`, admin, 'PUT', { status: 'DISPOSED', remarks: 'Fixture completed' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
