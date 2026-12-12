/** Local POS/sales order fulfillment against disposable PostgreSQL only. */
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
  const admin = await login('admin'), foreign = await login('foreign_admin'), student = await login('student');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const location = (await pool.query<{ id: string }>("SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", [schoolId])).rows[0];
  const sku = (await pool.query<{ id: string }>("SELECT id FROM skus WHERE school_id=$1 AND sku_code LIKE 'REL-INV-SKU-%' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
  assert.ok(location && sku);
  if (process.env.MQ_READBACK_ONLY === '1') {
    const order = (await pool.query<{ id: string; status: string }>(
      "SELECT id,status FROM sales_orders WHERE school_id=$1 AND customer_name='Pelanggan QA disposable' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
    assert.ok(order);
    const own = await call(`/inventory/sales-orders/${order.id}`, admin);
    assert.equal(own.status, 200);
    assert.equal(own.body.data.status, 'FULFILLED');
    const other = await call(`/inventory/sales-orders/${order.id}`, foreign);
    assert.equal(other.status, 404);
    const stock = (await pool.query<{ quantity: string }>(
      'SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3', [schoolId, location.id, sku.id])).rows[0];
    assert.equal(Number(stock.quantity), 8);
    console.log(JSON.stringify({ readbackAfterRestart: true, order: order.id, status: order.status, quantity: 8, foreign: other.status }));
    return;
  }
  const before = (await pool.query<{ quantity: string }>(
    'SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3', [schoolId, location.id, sku.id])).rows[0];
  assert.equal(Number(before.quantity), 10);
  const order = await call('/inventory/sales-orders', admin, 'POST', { location_id: location.id,
    customer_type: 'EXTERNAL', customer_name: 'Pelanggan QA disposable', payment_status: 'PENDING',
    notes: 'Transaksi uji koperasi lokal', items: [{ sku_id: sku.id, quantity_ordered: 2, unit_price: 1500 }] });
  assert.equal(order.status, 201, JSON.stringify(order.body.error || {}));
  const id = order.body.data.id as string;
  const key = `qa-pos-${randomUUID()}`;
  const payload = { location_id: location.id, fulfilled_items: [{ sku_id: sku.id, quantity_fulfilled: 2 }] };
  const fulfilled = await call(`/inventory/sales-orders/${id}/fulfill`, admin, 'POST', payload, key);
  assert.equal(fulfilled.status, 200, JSON.stringify(fulfilled.body.error || {}));
  const repeated = await call(`/inventory/sales-orders/${id}/fulfill`, admin, 'POST', payload, key);
  assert.equal(repeated.status, 200, JSON.stringify(repeated.body.error || {}));
  const after = (await pool.query<{ quantity: string }>(
    'SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3', [schoolId, location.id, sku.id])).rows[0];
  assert.equal(Number(after.quantity), 8);
  const pgOrder = (await pool.query<{ status: string; total_amount: string }>(
    'SELECT status,total_amount FROM sales_orders WHERE id=$1 AND school_id=$2', [id, schoolId])).rows[0];
  assert.equal(pgOrder.status, 'FULFILLED');
  assert.equal(Number(pgOrder.total_amount), 3000);
  const other = await call(`/inventory/sales-orders/${id}`, foreign);
  assert.equal(other.status, 404);
  const denied = await call(`/inventory/sales-orders/${id}`, student);
  assert.equal(denied.status, 403);
  console.log(JSON.stringify({ order: id, status: pgOrder.status, total: pgOrder.total_amount, stockBefore: 10,
    stockAfter: 8, idempotent: true, foreign: other.status, student: denied.status }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
