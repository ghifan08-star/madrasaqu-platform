/** Disposable local PostgreSQL inventory lifecycle; never connects to production. */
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
const base = 'http://127.0.0.1:4000/api/v1';
async function request(path: string, token: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const response = await fetch(base + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schoolId: p.schoolCode, userId: p.username, password }), signal: AbortSignal.timeout(15000),
  });
  const body = await response.json() as any;
  assert.equal(response.status, 200, `${label} login`);
  return body.data.token as string;
}
async function created(path: string, token: string, data: unknown) {
  const result = await request(path, token, 'POST', data);
  assert.equal(result.status, 201, `${path}: ${JSON.stringify(result.body.error || result.body)}`);
  assert.ok(result.body.data?.id, `${path} id`);
  return result.body.data as { id: string };
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  assert.equal(health.database.status, 'connected');
  const admin = await login('admin'), foreign = await login('foreign_admin'), student = await login('student');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const location = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", [schoolId],
  )).rows[0];
  assert.ok(location);
  if (process.env.MQ_BROWSER_READBACK === '1') {
    const masterChecks = [
      ['/inventory/categories', 'REL-INV-C-BROWSER-12'],
      ['/inventory/subcategories', 'REL-INV-S-BROWSER-12'],
      ['/inventory/uoms', 'REL-INV-U-BROWSER-12'],
      ['/inventory/brands', 'REL-INV-B-BROWSER-12'],
    ] as const;
    for (const [path, code] of masterChecks) {
      const own = await request(path, admin), other = await request(path, foreign);
      assert.equal(own.status, 200); assert.equal(other.status, 200);
      assert.ok(own.body.data.some((row: any) => row.code === code), code);
      assert.ok(!other.body.data.some((row: any) => row.code === code), `${code} tenant isolation`);
    }
    const sku = (await pool.query<{ id: string }>(
      "SELECT id FROM skus WHERE school_id=$1 AND sku_code='REL-INV-SKU-A608723A'", [schoolId])).rows[0];
    assert.ok(sku);
    const stock = await request(`/inventory/stock?location_id=${location.id}&sku_id=${sku.id}`, admin);
    const ledger = await request(`/inventory/ledger?location_id=${location.id}&sku_id=${sku.id}`, admin);
    const incoming = await request('/inventory/stock-in', admin), outgoing = await request('/inventory/stock-out', admin);
    const adjustments = await request('/inventory/adjustments', admin);
    for (const response of [stock, ledger, incoming, outgoing, adjustments]) assert.equal(response.status, 200);
    assert.equal(Number(stock.body.data.find((row: any) => row.sku_id === sku.id)?.quantity), 8);
    assert.ok(incoming.body.data.some((row: any) => row.notes === 'Browser QA stock in 12 Dec'));
    assert.ok(outgoing.body.data.some((row: any) => row.notes === 'Browser QA stock out 12 Dec'));
    assert.ok(adjustments.body.data.some((row: any) => row.notes === 'Browser QA stock adjustment 12 Dec'));
    assert.deepEqual(ledger.body.data.slice(0, 3).map((row: any) => Number(row.quantity)), [-1, -1, 2]);
    const denied = await request(`/inventory/stock?location_id=${location.id}&sku_id=${sku.id}`, student);
    assert.equal(denied.status, 403);
    console.log(JSON.stringify({ readbackAfterRestart: true, masters: masterChecks.length,
      stock: 8, browserMovements: [-1, -1, 2], foreignVisible: false, studentDenied: denied.status }));
    return;
  }
  if (process.env.MQ_READBACK_ONLY === '1') {
    const existing = (await pool.query<{ id: string; sku_code: string }>(
      "SELECT id,sku_code FROM skus WHERE school_id=$1 AND sku_code LIKE 'REL-INV-SKU-%' ORDER BY created_at DESC LIMIT 1", [schoolId],
    )).rows[0];
    assert.ok(existing);
    const stock = await request(`/inventory/stock?location_id=${location.id}&sku_id=${existing.id}`, admin);
    const ledger = await request(`/inventory/ledger?location_id=${location.id}&sku_id=${existing.id}`, admin);
    assert.equal(stock.status, 200);
    assert.equal(ledger.status, 200);
    assert.equal(Number(stock.body.data.find((row: any) => row.sku_id === existing.id)?.quantity), 10);
    assert.equal(ledger.body.total, 4);
    const pgStock = (await pool.query<{ quantity: string }>('SELECT quantity FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3', [schoolId, location.id, existing.id])).rows[0];
    assert.equal(Number(pgStock?.quantity), 10);
    console.log(JSON.stringify({ database: 'postgresql', mode: 'readback-after-restart', sku: existing.sku_code, quantity: 10, ledger: 4 }));
    return;
  }
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const category = await created('/inventory/categories', admin, { code: `REL-INV-C-${tag}`, name: `QA Category ${tag}` });
  const subcategory = await created('/inventory/subcategories', admin, { category_id: category.id, code: `REL-INV-S-${tag}`, name: `QA Subcategory ${tag}` });
  const uom = await created('/inventory/uoms', admin, { code: `REL-INV-U-${tag}`, name: 'Unit QA', symbol: 'pcs' });
  const brand = await created('/inventory/brands', admin, { code: `REL-INV-B-${tag}`, name: `QA Brand ${tag}` });
  const product = await created('/inventory/products', admin, { code: `REL-INV-P-${tag}`, name: `QA Product ${tag}`, category_id: category.id, subcategory_id: subcategory.id, uom_id: uom.id, brand_id: brand.id });
  const sku = await created('/inventory/skus', admin, { sku_code: `REL-INV-SKU-${tag}`, sku_name: `QA SKU ${tag}`, product_id: product.id, category_id: category.id, subcategory_id: subcategory.id, uom_id: uom.id, brand_id: brand.id, cost_price: 1000, selling_price: 1500 });
  await created('/inventory/opening-stock', admin, { location_id: location.id, sku_id: sku.id, quantity: 10, unit_cost: 1000 });
  const incoming = await created('/inventory/stock-in', admin, { location_id: location.id, notes: `QA ${tag}`, items: [{ sku_id: sku.id, quantity: 5, unit_cost: 1100 }] });
  const outgoing = await created('/inventory/stock-out', admin, { location_id: location.id, notes: `QA ${tag}`, items: [{ sku_id: sku.id, quantity: 3, unit_price: 1500 }] });
  const adjustment = await created('/inventory/adjustments', admin, { location_id: location.id, reason: `QA ${tag}`, items: [{ sku_id: sku.id, adjustment_type: 'DECREASE', quantity: 2, unit_cost: 1100 }] });
  const stock = await request(`/inventory/stock?location_id=${location.id}&sku_id=${sku.id}`, admin);
  assert.equal(stock.status, 200);
  const apiStock = stock.body.data.find((row: any) => row.sku_id === sku.id);
  assert.ok(apiStock);
  assert.equal(Number(apiStock.quantity), 10, 'opening 10 + in 5 - out 3 - adjustment 2');
  const ledger = await request(`/inventory/ledger?location_id=${location.id}&sku_id=${sku.id}`, admin);
  assert.equal(ledger.status, 200);
  assert.equal(ledger.body.total, 4);
  assert.deepEqual(new Set(ledger.body.data.map((row: any) => row.movement_type)), new Set(['OPENING', 'STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT_OUT']));
  const pgStock = (await pool.query<any>('SELECT * FROM inventory_stock WHERE school_id=$1 AND location_id=$2 AND sku_id=$3', [schoolId, location.id, sku.id])).rows[0];
  assert.ok(pgStock);
  assert.equal(Number(pgStock.quantity), 10);
  const foreignSku = await request(`/inventory/skus/${sku.id}`, foreign);
  assert.ok(foreignSku.status === 403 || foreignSku.status === 404 || (foreignSku.status === 200 && !foreignSku.body.data), 'Foreign tenant cannot read SKU');
  const studentSku = await request(`/inventory/skus/${sku.id}`, student);
  assert.equal(studentSku.status, 403);
  console.log(JSON.stringify({ database: 'postgresql', tag, ids: { category: category.id, subcategory: subcategory.id, uom: uom.id, brand: brand.id, product: product.id, sku: sku.id, incoming: incoming.id, outgoing: outgoing.id, adjustment: adjustment.id },
    quantity: { api: Number(apiStock.quantity), pg: Number(pgStock.quantity) }, ledgerMovements: ledger.body.data.map((row: any) => row.movement_type),
    security: { foreignSku: foreignSku.status, studentSku: studentSku.status } }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
