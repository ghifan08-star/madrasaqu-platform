/** Pages 7-9: fee master lifecycle, receipt permissions and report projections. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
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
  const admin = await login('admin'), branch = await login('branch_admin'), student = await login('student'),
    foreign = await login('foreign_admin');
  const seed = (await pool.query<{ academic_session_id: string; location_id: string; class_id: string }>(
    `SELECT academic_session_id,location_id,class_id FROM fee_structures
     WHERE school_id='a0000000-0000-0000-0000-000000000001' AND deleted_at IS NULL LIMIT 1`)).rows[0];
  assert.ok(seed);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const head = await call('/fees/heads', admin, 'POST', { code: `REL-F-${tag}`, name: `Tarif QA ${tag}`, category: 'ACADEMIC' });
  assert.equal(head.status, 201, JSON.stringify(head.body.error || {}));
  const headId = head.body.data.id as string;
  let structureId: string | undefined;
  try {
    assert.equal((await call('/fees/heads', student, 'POST', { code: `DENY-${tag}`, name: 'Tidak sah' })).status, 403);
    const updatedHead = await call(`/fees/heads/${headId}`, admin, 'PUT', { name: `Tarif QA ${tag} Baru` });
    assert.equal(updatedHead.status, 200, JSON.stringify(updatedHead.body.error || {}));
    assert.equal((await call(`/fees/heads/${headId}`, foreign, 'PUT', { name: 'Foreign overwrite' })).status, 400);
    const filtered = await call(`/fees/heads?search=${tag}`, admin);
    assert.equal(filtered.status, 200);
    assert.ok(filtered.body.data.some((row: any) => row.id === headId));
    const structure = await call('/fees/structures', admin, 'POST', { ...seed,
      fee_head_id: headId, amount: 123456, frequency: 'MONTHLY', status: 'ACTIVE' });
    assert.equal(structure.status, 201, JSON.stringify(structure.body.error || {}));
    structureId = structure.body.data.id;
    assert.equal((await call(`/fees/heads/${headId}`, admin, 'DELETE')).status, 400,
      'Referenced head cannot be deleted while structure exists');
    assert.equal((await call(`/fees/structures/${structureId}`, student, 'PUT', { amount: 1 })).status, 403);
    assert.equal((await call(`/fees/structures/${structureId}`, foreign, 'PUT', { amount: 1 })).status, 403);
    assert.equal((await call(`/fees/structures/${structureId}`, admin, 'PUT', { amount: 135790 })).status, 200);
    const saved = (await pool.query<{ amount: string; deleted_at: string | null }>(
      'SELECT amount,deleted_at FROM fee_structures WHERE id=$1', [structureId])).rows[0];
    assert.equal(Number(saved.amount), 135790);
    const ownStructure = await call(`/fees/structures?feeHeadId=${headId}`, admin);
    assert.equal(ownStructure.status, 200);
    assert.ok(ownStructure.body.data.some((row: any) => row.id === structureId));
    assert.ok(!(await call('/fees/structures', foreign)).body.data.some((row: any) => row.id === structureId));
  } finally {
    if (structureId) assert.equal((await call(`/fees/structures/${structureId}`, admin, 'DELETE')).status, 200);
    assert.equal((await call(`/fees/heads/${headId}`, admin, 'DELETE')).status, 200);
  }
  const archived = (await pool.query<{ deleted_at: string | null }>('SELECT deleted_at FROM fee_heads WHERE id=$1', [headId])).rows[0];
  assert.ok(archived.deleted_at);
  const receipt = (await pool.query<{ id: string }>(
    "SELECT id FROM fee_receipts WHERE school_id='a0000000-0000-0000-0000-000000000001' ORDER BY created_at LIMIT 1")).rows[0];
  assert.ok(receipt);
  const ownReceipt = await call(`/fees/receipts/${receipt.id}`, admin);
  assert.equal(ownReceipt.status, 200);
  assert.equal((await call(`/fees/receipts/${receipt.id}`, student)).status, 403);
  assert.equal((await call(`/fees/receipts/${receipt.id}`, foreign)).status, 403);
  assert.equal((await call(`/fees/receipts/${receipt.id}`)).status, 401);
  const reportTypes = ['daily_collection', 'monthly_collection', 'head_wise', 'class_wise', 'payment_mode'];
  for (const type of reportTypes) {
    const own = await call(`/fees/reports/${type}`, admin);
    assert.equal(own.status, 200, `${type} ${JSON.stringify(own.body.error || {})}`);
    assert.equal(own.body.data.report_type, type);
    assert.ok(Array.isArray(own.body.data.data));
    assert.equal((await call(`/fees/reports/${type}`, student)).status, 403);
  }
  const otherLocation = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id='a0000000-0000-0000-0000-000000000001' AND location_code='NOI-EXT'")).rows[0];
  assert.ok(otherLocation);
  assert.equal((await call(`/fees/reports/daily_collection?locationId=${otherLocation.id}`, branch)).status, 403);
  assert.equal((await call(`/fees/reports/daily_collection?locationId=${seed.location_id}`, branch)).status, 200);
  console.log(JSON.stringify({ headAndStructureLifecycle: true, referencedDeleteDenied: true, receiptAuth: true,
    reports: reportTypes, branchDenied: true, pgReadback: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
