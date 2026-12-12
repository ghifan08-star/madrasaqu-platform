/** Page 49: lost charge and disposal with persisted copy/fine/record readback. */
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
  const seed = (await pool.query<{ book_id: string; member_user_id: string; location_id: string }>(
    `SELECT i.book_id,i.member_user_id,c.location_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id='a0000000-0000-0000-0000-000000000001' AND i.status='RETURNED' LIMIT 1`)).rows[0];
  assert.ok(seed);
  const copy = await call('/library/copies', admin, 'POST', { book_id: seed.book_id,
    location_id: seed.location_id, condition: 'GOOD', remarks: 'Lost fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  assert.equal((await call('/library/lost-damaged/lost', student, 'POST', {
    book_copy_id: copyId, description: 'Tidak sah' })).status, 403);
  const lost = await call('/library/lost-damaged/lost', admin, 'POST', { book_copy_id: copyId,
    responsible_member_id: seed.member_user_id, description: 'Buku hilang fixture', replacement_cost: 20000, charge_fine: true });
  assert.equal(lost.status, 201, JSON.stringify(lost.body.error || {}));
  const lostId = lost.body.data.id as string;
  const pgLost = (await pool.query<{ status: string }>('SELECT status FROM library_book_copies WHERE id=$1', [copyId])).rows[0];
  assert.equal(pgLost.status, 'LOST');
  const fine = (await pool.query<{ id: string; amount: string; balance_amount: string }>(
    'SELECT id,amount,balance_amount FROM library_fines WHERE id=$1', [lost.body.data.fine_id])).rows[0];
  assert.ok(fine); assert.equal(Number(fine.amount), 20000); assert.equal(Number(fine.balance_amount), 20000);
  const own = await call('/library/lost-damaged', admin), other = await call('/library/lost-damaged', foreign);
  assert.equal(own.status, 200); assert.equal(other.status, 200);
  assert.ok(own.body.data.some((row: any) => row.id === lostId));
  assert.ok(!other.body.data.some((row: any) => row.id === lostId));
  const dispose = await call('/library/lost-damaged/dispose', admin, 'POST', {
    book_copy_id: copyId, reason: 'Fixture hilang selesai dicatat' });
  assert.equal(dispose.status, 201, JSON.stringify(dispose.body.error || {}));
  assert.equal((await pool.query<{ status: string }>('SELECT status FROM library_book_copies WHERE id=$1', [copyId])).rows[0].status, 'DISPOSED');
  assert.equal((await pool.query<{ record_type: string }>('SELECT record_type FROM library_lost_damaged WHERE id=$1',
    [dispose.body.data.id])).rows[0].record_type, 'DISPOSED');
  const paid = await call(`/library/fines/${fine.id}/pay`, admin, 'POST', { amount_paid: 20000, payment_mode: 'CASH' });
  assert.equal(paid.status, 200, JSON.stringify(paid.body.error || {}));
  assert.equal(Number((await pool.query<{ balance_amount: string }>(
    'SELECT balance_amount FROM library_fines WHERE id=$1', [fine.id])).rows[0].balance_amount), 0);
  console.log(JSON.stringify({ lost: true, charge: 20000, fineSettled: true, disposed: true,
    pgReadback: true, studentDenied: true, tenantIsolated: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
