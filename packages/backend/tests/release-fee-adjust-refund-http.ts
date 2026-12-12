/** Local-only fee discount and refund operational verification. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
async function call(path: string, token?: string, method = 'GET', body?: unknown, key?: string) {
  const response = await fetch('http://127.0.0.1:4000/api/v1'+path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200);
  return r.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  if (process.env.MQ_READBACK_ONLY === '1') {
    const refunds = await call('/fees/refunds', admin), ownDemands = await call('/fees/demands', admin), otherRefunds = await call('/fees/refunds', foreign);
    const adjustments = await call('/fees/adjustments', admin), otherAdjustments = await call('/fees/adjustments', foreign);
    assert.equal(refunds.status, 200); assert.equal(ownDemands.status, 200); assert.equal(otherRefunds.status, 200);
    assert.equal(adjustments.status, 200); assert.equal(otherAdjustments.status, 200);
    const fixtureRefund = refunds.body.data.find((x: any) => x.reason === 'Refund QA disposable');
    assert.ok(fixtureRefund);
    const fixtureAdjustment = adjustments.body.data.find((x: any) => x.discount_name === 'Beasiswa QA disposable');
    assert.ok(fixtureAdjustment);
    assert.equal(fixtureAdjustment.reason, 'Uji keringanan pada fixture lokal');
    const noida = (await pool.query<{ id: string }>("SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'", [schoolId])).rows[0];
    assert.ok(noida);
    const otherBranch = await call(`/fees/adjustments?locationId=${noida.id}`, admin);
    assert.equal(otherBranch.status, 200);
    assert.ok(!otherBranch.body.data.some((x: any) => x.id === fixtureAdjustment.id));
    assert.ok(!otherRefunds.body.data.some((x: any) => x.id === fixtureRefund.id));
    assert.ok(!otherAdjustments.body.data.some((x: any) => x.id === fixtureAdjustment.id));
    const pgRefund = (await pool.query<{ refund_amount: string }>('SELECT refund_amount FROM fee_refunds WHERE id=$1 AND school_id=$2', [fixtureRefund.id, schoolId])).rows[0];
    assert.equal(Number(pgRefund.refund_amount), 10000);
    console.log(JSON.stringify({ readbackAfterRestart: true, refund: fixtureRefund.id, adjustment: fixtureAdjustment.id,
      amount: 10000, foreignVisible: false, otherBranchVisible: false }));
    return;
  }
  const demand = (await pool.query<{ id: string; student_user_id: string; net_amount: string; paid_amount: string }>(
    `SELECT id,student_user_id,net_amount,paid_amount FROM student_fee_demands WHERE school_id=$1 AND status='UNPAID'
     AND net_amount-paid_amount>=10000 ORDER BY created_at DESC LIMIT 1`, [schoolId])).rows[0];
  const payment = (await pool.query<{ id: string; total_amount: string; refunded_amount: string }>(
    `SELECT id,total_amount,refunded_amount FROM fee_payments WHERE school_id=$1 AND status='SUCCESS'
     AND total_amount-refunded_amount>=10000 ORDER BY created_at DESC LIMIT 1`, [schoolId])).rows[0];
  assert.ok(demand && payment);
  const tag = randomUUID();
  const adjustBody = { adjustment_type: 'DISCOUNT', discount_name: 'Beasiswa QA disposable', amount: 10000,
    reason: 'Uji keringanan pada fixture lokal' };
  const adj = await call(`/fees/demands/${demand.id}/adjustments`, admin, 'POST', adjustBody, `qa-adjust-${tag}`);
  assert.equal(adj.status, 200, JSON.stringify(adj.body.error || {}));
  const repeat = await call(`/fees/demands/${demand.id}/adjustments`, admin, 'POST', adjustBody, `qa-adjust-${tag}`);
  assert.equal(repeat.status, 200);
  const adjustments = (await pool.query<{ id: string }>(
    "SELECT id FROM fee_demand_adjustments WHERE student_fee_demand_id=$1 AND discount_name='Beasiswa QA disposable'", [demand.id])).rows;
  assert.equal(adjustments.length, 1);
  const refundBody = { payment_id: payment.id, refund_amount: 10000, refund_mode: 'CASH', reason: 'Refund QA disposable' };
  const refund = await call('/fees/refunds', admin, 'POST', refundBody, `qa-refund-${tag}`);
  assert.equal(refund.status, 201, JSON.stringify(refund.body.error || {}));
  const refundRepeat = await call('/fees/refunds', admin, 'POST', refundBody, `qa-refund-${tag}`);
  assert.equal(refundRepeat.status, 201);
  const pgRefunds = (await pool.query<{ id: string }>(
    "SELECT id FROM fee_refunds WHERE payment_id=$1 AND reason='Refund QA disposable'", [payment.id])).rows;
  assert.equal(pgRefunds.length, 1);
  const pgDemand = (await pool.query<{ discount_amount: string; net_amount: string }>(
    'SELECT discount_amount,net_amount FROM student_fee_demands WHERE id=$1', [demand.id])).rows[0];
  const pgPayment = (await pool.query<{ refunded_amount: string; status: string }>(
    'SELECT refunded_amount,status FROM fee_payments WHERE id=$1', [payment.id])).rows[0];
  assert.equal(Number(pgDemand.discount_amount), 10000);
  assert.equal(Number(pgPayment.refunded_amount), 10000);
  console.log(JSON.stringify({ adjustment: adjustments[0].id, demand: demand.id, discount: pgDemand.discount_amount,
    refund: pgRefunds[0].id, payment: payment.id, refunded: pgPayment.refunded_amount, paymentStatus: pgPayment.status, idempotent: true }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
