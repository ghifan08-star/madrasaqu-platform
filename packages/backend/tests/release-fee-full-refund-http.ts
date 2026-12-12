/** Full SPP refund with idempotency and PostgreSQL readback on disposable fixture only. */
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
const schoolId = 'a0000000-0000-0000-0000-000000000001';
async function call(path: string, token?: string, method = 'GET', body?: unknown, key?: string) {
  const response = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label)!;
  const result = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(result.status, 200);
  return result.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), foreign = await login('foreign_admin');
  const payment = (await pool.query<{ id: string; total_amount: string; refunded_amount: string; status: string }>(
    "SELECT id,total_amount,refunded_amount,status FROM fee_payments WHERE school_id=$1 AND payment_number='PAY-2026-00001'", [schoolId])).rows[0];
  assert.ok(payment);
  const path = '/fees/refunds', reason = 'Full refund QA disposable';
  if (process.env.MQ_READBACK_ONLY !== '1') {
    assert.equal(payment.status, 'SUCCESS');
    assert.equal(Number(payment.refunded_amount), 0);
    const payload = { payment_id: payment.id, refund_amount: Number(payment.total_amount), refund_mode: 'CASH', reason };
    const result = await call(path, admin, 'POST', payload, 'qa-full-refund-pay-00001');
    assert.equal(result.status, 201, JSON.stringify(result.body.error || {}));
    const retry = await call(path, admin, 'POST', payload, 'qa-full-refund-pay-00001');
    assert.equal(retry.status, 201);
  }
  const refund = (await pool.query<{ id: string; refund_amount: string }>(
    'SELECT id,refund_amount FROM fee_refunds WHERE school_id=$1 AND payment_id=$2 AND reason=$3',
    [schoolId, payment.id, reason])).rows;
  assert.equal(refund.length, 1);
  assert.equal(Number(refund[0].refund_amount), Number(payment.total_amount));
  const after = (await pool.query<{ refunded_amount: string; status: string }>(
    'SELECT refunded_amount,status FROM fee_payments WHERE id=$1', [payment.id])).rows[0];
  assert.equal(Number(after.refunded_amount), Number(payment.total_amount));
  assert.equal(after.status, 'REFUNDED');
  const demand = (await pool.query<{ net_amount: string; paid_amount: string; status: string }>(
    `SELECT d.net_amount,d.paid_amount,d.status FROM student_fee_demands d
     JOIN fee_payment_allocations a ON a.student_fee_demand_id=d.id WHERE a.payment_id=$1`, [payment.id])).rows[0];
  assert.ok(demand);
  assert.equal(Number(demand.paid_amount), 0);
  assert.equal(demand.status, 'UNPAID');
  const own = await call(path, admin), other = await call(path, foreign);
  assert.equal(own.status, 200); assert.equal(other.status, 200);
  assert.ok(own.body.data.some((row: any) => row.id === refund[0].id));
  assert.ok(!other.body.data.some((row: any) => row.id === refund[0].id));
  console.log(JSON.stringify({ afterRestart: process.env.MQ_READBACK_ONLY === '1',
    refundCount: refund.length, paymentStatus: after.status, tenantLeak: false }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
