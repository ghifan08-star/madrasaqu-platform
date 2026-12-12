/** Local-only library reservation, fine, and damaged copy workflow. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1'+path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200);
  return r.body.data.token as string;
}
async function expect(path: string, token: string, method: string, body: unknown, status: number) {
  const r = await call(path, token, method, body);
  assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(r.body.error || r.body)}`);
  return r.body.data as any;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const seed = (await pool.query<{ book_id: string; copy_id: string; member_user_id: string }>(
    `SELECT i.book_id, i.book_copy_id AS copy_id, i.member_user_id FROM library_issues i
     JOIN library_book_copies c ON c.id=i.book_copy_id
     WHERE i.school_id=$1 AND i.status='RETURNED' AND c.status IN ('AVAILABLE','DAMAGED')
     ORDER BY i.created_at ASC LIMIT 1`, [schoolId])).rows[0];
  assert.ok(seed, 'prior library returned copy fixture');
  if (process.env.MQ_READBACK_ONLY === '1') {
    const reservations = await call('/library/reservations', admin);
    const fines = await call('/library/fines', admin);
    const damaged = await call('/library/lost-damaged', admin);
    assert.equal(reservations.status, 200); assert.equal(fines.status, 200); assert.equal(damaged.status, 200);
    assert.ok(reservations.body.data.some((x: any) => x.book_id === seed.book_id));
    assert.ok(fines.body.data.some((x: any) => x.member_user_id === seed.member_user_id));
    assert.ok(damaged.body.data.some((x: any) => x.book_copy_id === seed.copy_id));
    const foreignReservations = await call('/library/reservations', foreign);
    assert.equal(foreignReservations.status, 200);
    assert.ok(!foreignReservations.body.data.some((x: any) => x.book_id === seed.book_id));
    console.log(JSON.stringify({ readbackAfterRestart: true, book: seed.book_id, copy: seed.copy_id, foreignReservation: 0 }));
    return;
  }
  const reservation = await expect('/library/reservations', admin, 'POST', { book_id: seed.book_id,
    member_user_id: seed.member_user_id, remarks: 'Fixture reservasi lokal' }, 201);
  const issue = await expect('/library/issues', admin, 'POST', { book_copy_id: seed.copy_id,
    member_user_id: seed.member_user_id, due_date: '2026-12-10' }, 201);
  const returned = await expect(`/library/issues/${issue.id}/return`, admin, 'POST', { return_date: '2026-12-12', condition: 'GOOD' }, 200);
  const fine = (await pool.query<{ id: string; status: string; balance_amount: string }>(
    "SELECT id,status,balance_amount FROM library_fines WHERE school_id=$1 AND issue_id=$2 ORDER BY created_at DESC LIMIT 1", [schoolId, issue.id])).rows[0];
  assert.ok(fine, 'overdue return generated fine');
  assert.ok(Number(fine.balance_amount) > 0);
  const paid = await expect(`/library/fines/${fine.id}/pay`, admin, 'POST', { amount_paid: Number(fine.balance_amount), payment_mode: 'CASH' }, 200);
  const damaged = await expect('/library/lost-damaged/damaged', admin, 'POST', { book_copy_id: seed.copy_id,
    responsible_member_id: seed.member_user_id, description: 'Sampul rusak fixture lokal', repair_cost: 0, charge_fine: false }, 201);
  const pgFine = (await pool.query<{ status: string; balance_amount: string }>('SELECT status,balance_amount FROM library_fines WHERE id=$1', [fine.id])).rows[0];
  assert.equal(Number(pgFine.balance_amount), 0);
  console.log(JSON.stringify({ reservation: reservation.id, issue: issue.id, returned: returned.status,
    fine: fine.id, paid: paid.status, pgFine, damaged: damaged.id }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
