/** Page 31: real PO receipt updates stock once under idempotent retry. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
async function call(path: string, token?: string, method = 'GET', body?: unknown, key?: string) {
  const r = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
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
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const location = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", [schoolId])).rows[0];
  const sku = (await pool.query<{ id: string }>(
    "SELECT id FROM skus WHERE school_id=$1 AND sku_code LIKE 'REL-INV-SKU-%' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
  assert.ok(location && sku);
  const before = (await pool.query<{ quantity: string }>(
    'SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3',
    [schoolId, location.id, sku.id])).rows[0]; assert.ok(before);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const vendor = await call('/inventory/vendors', admin, 'POST', { code: `PO-QA-${tag}`, name: `Vendor QA ${tag}` });
  assert.equal(vendor.status, 201, JSON.stringify(vendor.body.error || {}));
  const vendorId = vendor.body.data.id as string;
  try {
    const po = await call('/inventory/purchase-orders', admin, 'POST', { location_id: location.id,
      vendor_id: vendorId, notes: `PO receipt fixture ${tag}`, items: [{ sku_id: sku.id, quantity_ordered: 2, unit_price: 1700 }] });
    assert.equal(po.status, 201, JSON.stringify(po.body.error || {}));
    const id = po.body.data.id as string;
    const payload = { location_id: location.id, received_items: [{ sku_id: sku.id, quantity_received: 2, unit_cost: 1700 }] };
    assert.equal((await call(`/inventory/purchase-orders/${id}/receive`, student, 'POST', payload)).status, 403);
    const key = `po-receive-${tag}`;
    const received = await call(`/inventory/purchase-orders/${id}/receive`, admin, 'POST', payload, key);
    assert.equal(received.status, 200, JSON.stringify(received.body.error || {}));
    const retry = await call(`/inventory/purchase-orders/${id}/receive`, admin, 'POST', payload, key);
    assert.equal(retry.status, 200, JSON.stringify(retry.body.error || {}));
    const after = (await pool.query<{ quantity: string }>(
      'SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3',
      [schoolId, location.id, sku.id])).rows[0];
    assert.equal(Number(after.quantity), Number(before.quantity) + 2);
    const saved = (await pool.query<{ status: string }>('SELECT status FROM purchase_orders WHERE id=$1', [id])).rows[0];
    assert.equal(saved.status, 'RECEIVED');
    assert.equal((await call(`/inventory/purchase-orders/${id}`, admin)).status, 200);
    assert.equal((await call(`/inventory/purchase-orders/${id}`, foreign)).status, 404);
    console.log(JSON.stringify({ purchaseOrderReceived: true, stockBefore: Number(before.quantity),
      stockAfter: Number(after.quantity), idempotent: true, pgReadback: true, studentDenied: true, tenantDenied: true }));
  } finally {
    await call(`/inventory/vendors/${vendorId}`, admin, 'DELETE');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
