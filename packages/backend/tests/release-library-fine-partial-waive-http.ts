/** Partial fine payment then waiver, local disposable PostgreSQL only. */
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
  // A prior interrupted local test may leave its fictional fine open; close only that marker.
  const abandoned = (await pool.query<{ id: string }>(
    `SELECT f.id FROM library_fines f JOIN library_issues i ON i.id=f.issue_id
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE c.remarks='Fixture completed' AND f.balance_amount>0 AND c.school_id='a0000000-0000-0000-0000-000000000001'`)).rows;
  for (const row of abandoned) {
    const closed = await call(`/library/fines/${row.id}/waive`, admin, 'POST', {
      waiver_reason: 'Pembersihan fixture tes lokal terputus' });
    assert.equal(closed.status, 200, JSON.stringify(closed.body.error || {}));
  }
  if (process.env.MQ_CLEANUP_ONLY === '1') {
    console.log(JSON.stringify({ closedInterruptedFictionalFines: abandoned.length }));
    return;
  }
  const seed = (await pool.query<{ book_id: string; member_user_id: string; location_id: string }>(
    `SELECT i.book_id,i.member_user_id,c.location_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id='a0000000-0000-0000-0000-000000000001' AND i.status='RETURNED'
     ORDER BY i.created_at LIMIT 1`)).rows[0]; assert.ok(seed);
  const copy = await call('/library/copies', admin, 'POST', { book_id: seed.book_id,
    location_id: seed.location_id, condition: 'GOOD', remarks: 'Fine fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  try {
    const issue = await call('/library/issues', admin, 'POST', { book_copy_id: copyId,
      member_user_id: seed.member_user_id, due_date: '2026-12-01' });
    assert.equal(issue.status, 201, JSON.stringify(issue.body.error || {}));
    const returned = await call(`/library/issues/${issue.body.data.id}/return`, admin, 'POST', {
      return_date: '2026-12-12', condition: 'GOOD' });
    assert.equal(returned.status, 200, JSON.stringify(returned.body.error || {}));
    const fine = (await pool.query<{ id: string; amount: string; balance_amount: string }>(
      'SELECT id,amount,balance_amount FROM library_fines WHERE issue_id=$1', [issue.body.data.id])).rows[0];
    assert.ok(fine); assert.ok(Number(fine.balance_amount) > 1);
    const part = Number(fine.balance_amount) / 2;
    assert.equal((await call(`/library/fines/${fine.id}/pay`, student, 'POST', {
      amount_paid: part, payment_mode: 'CASH' })).status, 403);
    const payment = await call(`/library/fines/${fine.id}/pay`, admin, 'POST', { amount_paid: part, payment_mode: 'CASH' });
    assert.equal(payment.status, 200, JSON.stringify(payment.body.error || {}));
    const afterPay = (await pool.query<{ balance_amount: string; paid_amount: string; status: string }>(
      'SELECT balance_amount,paid_amount,status FROM library_fines WHERE id=$1', [fine.id])).rows[0];
    assert.equal(Number(afterPay.paid_amount), part);
    assert.equal(Number(afterPay.balance_amount), Number(fine.amount) - part);
    const waiver = await call(`/library/fines/${fine.id}/waive`, admin, 'POST', {
      waiver_reason: 'Pengujian koreksi saldo lokal' });
    assert.equal(waiver.status, 200, JSON.stringify(waiver.body.error || {}));
    const afterWaive = (await pool.query<{ balance_amount: string; paid_amount: string; status: string }>(
      'SELECT balance_amount,paid_amount,status FROM library_fines WHERE id=$1', [fine.id])).rows[0];
    assert.equal(Number(afterWaive.balance_amount), 0);
    assert.equal(Number(afterWaive.paid_amount), part);
    const readback = await call('/library/fines', admin);
    assert.equal(readback.status, 200);
    assert.ok(readback.body.data.some((row: any) => row.id === fine.id && Number(row.balance_amount) === 0));
    const foreignRead = await call('/library/fines', foreign);
    assert.equal(foreignRead.status, 200);
    assert.ok(!foreignRead.body.data.some((row: any) => row.id === fine.id));
    console.log(JSON.stringify({ partialPaid: part, balanceAfterPay: Number(afterPay.balance_amount),
      finalStatus: afterWaive.status, finalBalance: 0, studentDenied: true, tenantIsolated: true }));
  } finally {
    await call(`/library/copies/${copyId}`, admin, 'PUT', { status: 'DISPOSED', remarks: 'Fixture completed' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
