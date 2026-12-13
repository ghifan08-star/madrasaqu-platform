/** Optional user references on inventory transactions must belong to the current school. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' ||
  url.pathname !== '/madrasaqu_corrective_057_clean') throw new Error('Disposable PG only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, body?: unknown) {
  const response = await fetch(base + path, { method: body ? 'POST' : 'GET',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = fixture.principals.find(p => p.label === label);
  assert.ok(principal);
  const response = await call('/auth/login', undefined, { schoolId: principal.schoolCode,
    userId: principal.username, password });
  assert.equal(response.status, 200);
  return response.body.data.token as string;
}
async function main() {
  const [admin, foreign, branch, student] = await Promise.all(
    ['admin', 'foreign_admin', 'branch_admin', 'student'].map(login));
  const ownMe = (await call('/auth/me', admin)).body.data;
  const foreignMe = (await call('/auth/me', foreign)).body.data;
  assert.notEqual(ownMe.school_id, foreignMe.school_id);
  const foreignPrincipal = fixture.principals.find(p => p.label === 'foreign_admin')!;
  const foreignUser = (await pool.query<{ id: string; school_id: string }>(
    'SELECT id, school_id FROM users WHERE username=$1 AND deleted_at IS NULL',
    [foreignPrincipal.username])).rows[0];
  assert.ok(foreignUser?.id);
  assert.notEqual(foreignUser.school_id, ownMe.school_id);
  const location = (await pool.query<{ id: string }>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1',
    [ownMe.school_id])).rows[0];
  const sku = (await pool.query<{ id: string }>('SELECT id FROM skus WHERE school_id=$1 LIMIT 1',
    [ownMe.school_id])).rows[0];
  assert.ok(location && sku);
  const recipients = await call(`/inventory/stock-out/recipients?location_id=${location.id}&type=STUDENT`, admin);
  assert.equal(recipients.status, 200, JSON.stringify(recipients.body));
  assert.ok(Array.isArray(recipients.body.data));
  assert.ok(recipients.body.data.every((person: any) => person.id && person.name && !person.email && !person.password_hash));
  assert.equal((await call(`/inventory/stock-out/recipients?location_id=${location.id}&type=STUDENT`, student)).status, 403);
  const before = await pool.query<{ count: string }>('SELECT count(*) FROM inventory_stock_out WHERE school_id=$1',
    [ownMe.school_id]);
  const deniedIssue = await call('/inventory/stock-out', admin, { location_id: location.id,
    issued_to_type: 'STUDENT', issued_to_id: foreignUser.id,
    items: [{ sku_id: sku.id, quantity: 1, unit_price: 1000 }] });
  assert.equal(deniedIssue.status, 400, JSON.stringify(deniedIssue.body));
  const after = await pool.query<{ count: string }>('SELECT count(*) FROM inventory_stock_out WHERE school_id=$1',
    [ownMe.school_id]);
  assert.equal(after.rows[0].count, before.rows[0].count);
  const deniedOrder = await call('/inventory/sales-orders', admin, { location_id: location.id,
    customer_type: 'STUDENT', customer_id: foreignUser.id, customer_name: 'Foreign user',
    items: [{ sku_id: sku.id, quantity_ordered: 1, unit_price: 1000 }] });
  assert.equal(deniedOrder.status, 400, JSON.stringify(deniedOrder.body));
  const otherBranch = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'", [ownMe.school_id])).rows[0];
  assert.ok(otherBranch);
  assert.equal((await call(`/inventory/stock-out/recipients?location_id=${otherBranch.id}&type=STUDENT`, branch)).status, 403);
  assert.equal((await call('/inventory/stock-out', branch, { location_id: otherBranch.id,
    issued_to_type: 'GENERAL', items: [{ sku_id: sku.id, quantity: 1, unit_price: 1000 }] })).status, 403);
  assert.equal((await call('/inventory/ledger', student)).status, 403);
  assert.equal((await call(`/inventory/ledger?location_id=${otherBranch.id}`, branch)).status, 403);
  console.log(JSON.stringify({ foreignRecipientDenied: true, foreignCustomerDenied: true,
    rejectedIssueDidNotMutate: true, ledgerStudentDenied: true, ledgerOtherBranchDenied: true,
    recipientListSanitized: true, recipientListBranchScoped: true, stockOutBranchMutationDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
