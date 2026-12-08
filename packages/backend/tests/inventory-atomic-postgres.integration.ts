import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';

const db = getDatabaseClient() as PostgresDatabaseClient;
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || !(db instanceof PostgresDatabaseClient)) throw new Error('Isolated PostgreSQL required');
after(async () => { await db.close(); });

test('direct inventory RPC commits stock and ledger together, rolls back and serializes concurrent issues', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const location = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const foreign = (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!;
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const product = randomUUID(), sku = randomUUID();
  const ids: string[] = [];
  const run = async (kind: string, quantity: number, schoolId = school.id) => {
    const id = randomUUID(); ids.push(id);
    const header = { id, school_id: schoolId, location_id: location.id, created_by: actor.id,
      ...(kind === 'IN' ? { receipt_number: `SI-${id}`, receipt_date: '2026-12-08', total_amount: quantity } :
        kind === 'OUT' ? { issue_number: `ISS-${id}`, issue_date: '2026-12-08' } :
          { adjustment_number: `ADJ-${id}`, adjustment_date: '2026-12-08', reason: 'Fixture' }),
      created_at: new Date().toISOString() };
    const item = { id: randomUUID(), sku_id: sku, quantity, unit_cost: 1, unit_price: 1,
      total_cost: quantity, total_price: quantity,
      ...(kind === 'IN' ? { stock_in_id: id } : kind === 'OUT' ? { stock_out_id: id } :
        { adjustment_id: id, adjustment_type: 'INCREASE' }) };
    return db.queryOne<any>('SELECT inventory_direct_stock_atomic($1,$2::jsonb,$3::jsonb) AS result', [kind, JSON.stringify(header), JSON.stringify([item])]);
  };
  await db.query('INSERT INTO products(id,school_id,code,name) VALUES($1,$2,$3,$4)', [product, school.id, product, 'Fixture']);
  await db.query('INSERT INTO skus(id,school_id,product_id,sku_code) VALUES($1,$2,$3,$4)', [sku, school.id, product, sku]);
  try {
    await assert.rejects(run('IN', 1, foreign.id));
    await run('IN', 5);
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '5.00');
    await db.query(`CREATE FUNCTION inv_test_ledger_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected ledger failure'; END $$`);
    await db.query('CREATE TRIGGER inv_test_fail BEFORE INSERT ON inventory_stock_ledger FOR EACH ROW EXECUTE FUNCTION inv_test_ledger_failure()');
    await assert.rejects(run('OUT', 2));
    await db.query('DROP TRIGGER inv_test_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION inv_test_ledger_failure()');
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '5.00');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM inventory_stock_out WHERE id=$1', [ids.at(-1)]))!.n, '0');
    const concurrent = await Promise.allSettled([run('OUT', 4), run('OUT', 4)]);
    assert.equal(concurrent.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '1.00');
    await run('ADJUST', 2);
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '3.00');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM inventory_stock_ledger WHERE sku_id=$1', [sku]))!.n, '3');
  } finally {
    await db.query('DROP TRIGGER IF EXISTS inv_test_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION IF EXISTS inv_test_ledger_failure()');
    await db.query('DELETE FROM inventory_stock_ledger WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_stock_in_details WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_stock_out_details WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_adjustment_details WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_stock_in WHERE id=ANY($1::uuid[])', [ids]);
    await db.query('DELETE FROM inventory_stock_out WHERE id=ANY($1::uuid[])', [ids]);
    await db.query('DELETE FROM inventory_adjustments WHERE id=ANY($1::uuid[])', [ids]);
    await db.query('DELETE FROM inventory_stock WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM skus WHERE id=$1', [sku]);
    await db.query('DELETE FROM products WHERE id=$1', [product]);
  }
});

test('opening stock RPC is atomic, branch-scoped and repeated same balance adds no ledger entry', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const branch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const foreign = (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!;
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const product = randomUUID(), sku = randomUUID();
  const run = (schoolId: string, amount: number) => db.queryOne<any>(
    'SELECT inventory_opening_stock_atomic($1,$2,$3,$4,$5,$6) AS result',
    [schoolId, branch.id, sku, amount, 2, actor.id]);
  await db.query('INSERT INTO products(id,school_id,code,name) VALUES($1,$2,$3,$4)', [product, school.id, product, 'Opening fixture']);
  await db.query('INSERT INTO skus(id,school_id,product_id,sku_code) VALUES($1,$2,$3,$4)', [sku, school.id, product, sku]);
  try {
    await assert.rejects(run(foreign.id, 5));
    const same = await Promise.all([run(school.id, 5), run(school.id, 5)]);
    assert.equal(same[0].result.id, same[1].result.id);
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM inventory_stock_ledger WHERE sku_id=$1', [sku]))!.n, '1');
    await db.query(`CREATE FUNCTION inv_test_opening_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected opening failure'; END $$`);
    await db.query('CREATE TRIGGER inv_test_opening_fail BEFORE INSERT ON inventory_stock_ledger FOR EACH ROW EXECUTE FUNCTION inv_test_opening_failure()');
    await assert.rejects(run(school.id, 7));
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '5.00');
  } finally {
    await db.query('DROP TRIGGER IF EXISTS inv_test_opening_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION IF EXISTS inv_test_opening_failure()');
    await db.query('DELETE FROM inventory_stock_ledger WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_stock WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM skus WHERE id=$1', [sku]);
    await db.query('DELETE FROM products WHERE id=$1', [product]);
  }
});

test('PO receipt and SO fulfillment RPCs are atomic, idempotent, scoped and concurrent safe', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const branch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const otherBranch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 AND id<>$2 LIMIT 1', [school.id, branch.id]))!;
  const foreign = (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!;
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const product = randomUUID(), sku = randomUUID(), vendor = randomUUID(), po = randomUUID(), so = randomUUID();
  const receive = (schoolId: string, qty: number, key: string) => db.queryOne<any>(
    'SELECT inventory_receive_purchase_order_atomic($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [schoolId, branch.id, po, JSON.stringify([{ sku_id: sku, quantity_received: qty, unit_cost: 3 }]), actor.id, key]);
  const fulfill = (schoolId: string, qty: number, key: string) => db.queryOne<any>(
    'SELECT inventory_fulfill_sales_order_atomic($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [schoolId, branch.id, so, JSON.stringify([{ sku_id: sku, quantity_fulfilled: qty }]), actor.id, key]);
  await db.query('INSERT INTO products(id,school_id,code,name) VALUES($1,$2,$3,$4)', [product, school.id, product, 'Order fixture']);
  await db.query('INSERT INTO skus(id,school_id,product_id,sku_code) VALUES($1,$2,$3,$4)', [sku, school.id, product, sku]);
  await db.query('INSERT INTO inventory_vendors(id,school_id,code,name) VALUES($1,$2,$3,$4)', [vendor, school.id, vendor, 'Vendor fixture']);
  await db.query('INSERT INTO purchase_orders(id,school_id,location_id,po_number,vendor_id,status) VALUES($1,$2,$3,$4,$5,$6)', [po, school.id, branch.id, po, vendor, 'ORDERED']);
  await db.query('INSERT INTO purchase_order_items(po_id,sku_id,quantity_ordered,unit_price) VALUES($1,$2,10,3)', [po, sku]);
  await db.query('INSERT INTO sales_orders(id,school_id,location_id,so_number,customer_name,status) VALUES($1,$2,$3,$4,$5,$6)', [so, school.id, branch.id, so, 'Fixture', 'CONFIRMED']);
  await db.query('INSERT INTO sales_order_items(so_id,sku_id,quantity_ordered,unit_price) VALUES($1,$2,10,4)', [so, sku]);
  try {
    await assert.rejects(receive(foreign.id, 4, randomUUID()));
    await assert.rejects(db.queryOne<any>('SELECT inventory_receive_purchase_order_atomic($1,$2,$3,$4::jsonb,$5,$6) AS result',
      [school.id, otherBranch.id, po, JSON.stringify([{ sku_id: sku, quantity_received: 4 }]), actor.id, randomUUID()]));
    const key = randomUUID();
    const [first, retry] = await Promise.all([receive(school.id, 4, key), receive(school.id, 4, key)]);
    assert.equal(first.result.id, retry.result.id);
    assert.equal((await db.queryOne<any>('SELECT quantity_received FROM purchase_order_items WHERE po_id=$1', [po]))!.quantity_received, '4.00');
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '4.00');
    await db.query(`CREATE FUNCTION inv_test_order_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected order ledger failure'; END $$`);
    await db.query('CREATE TRIGGER inv_test_order_fail BEFORE INSERT ON inventory_stock_ledger FOR EACH ROW EXECUTE FUNCTION inv_test_order_failure()');
    await assert.rejects(receive(school.id, 3, randomUUID()));
    await db.query('DROP TRIGGER inv_test_order_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION inv_test_order_failure()');
    assert.equal((await db.queryOne<any>('SELECT quantity_received FROM purchase_order_items WHERE po_id=$1', [po]))!.quantity_received, '4.00');
    await receive(school.id, 6, randomUUID());
    assert.equal((await db.queryOne<any>('SELECT status FROM purchase_orders WHERE id=$1', [po]))!.status, 'RECEIVED');
    const fulfillKey = randomUUID();
    await Promise.all([fulfill(school.id, 6, fulfillKey), fulfill(school.id, 6, fulfillKey)]);
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '4.00');
    await db.query(`CREATE FUNCTION inv_test_order_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected fulfillment ledger failure'; END $$`);
    await db.query('CREATE TRIGGER inv_test_order_fail BEFORE INSERT ON inventory_stock_ledger FOR EACH ROW EXECUTE FUNCTION inv_test_order_failure()');
    await assert.rejects(fulfill(school.id, 2, randomUUID()));
    await db.query('DROP TRIGGER inv_test_order_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION inv_test_order_failure()');
    assert.equal((await db.queryOne<any>('SELECT quantity_fulfilled FROM sales_order_items WHERE so_id=$1', [so]))!.quantity_fulfilled, '6.00');
    const race = await Promise.allSettled([fulfill(school.id, 4, randomUUID()), fulfill(school.id, 4, randomUUID())]);
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await db.queryOne<any>('SELECT status FROM sales_orders WHERE id=$1', [so]))!.status, 'FULFILLED');
    assert.equal((await db.queryOne<any>('SELECT quantity FROM inventory_stock WHERE sku_id=$1', [sku]))!.quantity, '0.00');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM inventory_stock_ledger WHERE sku_id=$1', [sku]))!.n, '4');
  } finally {
    await db.query('DROP TRIGGER IF EXISTS inv_test_order_fail ON inventory_stock_ledger');
    await db.query('DROP FUNCTION IF EXISTS inv_test_order_failure()');
    await db.query('DELETE FROM inventory_order_operations WHERE school_id=$1 AND result->>\'id\' IN ($2,$3)', [school.id, po, so]);
    await db.query('DELETE FROM inventory_stock_ledger WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM inventory_stock WHERE sku_id=$1', [sku]);
    await db.query('DELETE FROM purchase_order_items WHERE po_id=$1', [po]);
    await db.query('DELETE FROM sales_order_items WHERE so_id=$1', [so]);
    await db.query('DELETE FROM purchase_orders WHERE id=$1', [po]);
    await db.query('DELETE FROM sales_orders WHERE id=$1', [so]);
    await db.query('DELETE FROM inventory_vendors WHERE id=$1', [vendor]);
    await db.query('DELETE FROM skus WHERE id=$1', [sku]);
    await db.query('DELETE FROM products WHERE id=$1', [product]);
  }
});
