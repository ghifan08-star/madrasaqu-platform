/** Disposable PostgreSQL operational asset lifecycle; fictional fixture only. */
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
  principals: Array<{ label: string; schoolCode: string; username: string; userId: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const result = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(result.status, 200, `${label} login`);
  return { token: result.body.data.token as string, userId: p.userId };
}
async function expect(path: string, token: string, method: string, body: unknown, status: number) {
  const result = await call(path, token, method, body);
  assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(result.body.error || result.body)}`);
  return result.body.data as any;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), staff = await login('staff'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  if (process.env.MQ_DISPOSE_ONLY === '1') {
    const asset = (await pool.query<{ id: string }>("SELECT id FROM assets WHERE school_id=$1 AND asset_name LIKE 'QA Asset %' AND status='AVAILABLE' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
    assert.ok(asset);
    const disposal = await expect('/assets/disposals', admin.token, 'POST', { asset_id: asset.id,
      disposal_reason: 'Fixture selesai diuji', disposal_method: 'SCRAP', disposal_value: 0 }, 201);
    const pgAsset = (await pool.query<{ status: string }>('SELECT status FROM assets WHERE id=$1', [asset.id])).rows[0];
    assert.equal(pgAsset.status, 'DISPOSED');
    console.log(JSON.stringify({ disposed: asset.id, disposal: disposal.id, status: pgAsset.status }));
    return;
  }
  if (process.env.MQ_READBACK_ONLY === '1') {
    const asset = (await pool.query<{ id: string; status: string }>("SELECT id,status FROM assets WHERE school_id=$1 AND asset_name LIKE 'QA Asset %' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
    assert.ok(asset);
    const own = await call(`/assets/assets/${asset.id}`, admin.token);
    assert.equal(own.status, 200);
    assert.equal(own.body.data.id, asset.id);
    const other = await call(`/assets/assets/${asset.id}`, foreign.token);
    assert.equal(other.status, 404);
    console.log(JSON.stringify({ readbackAfterRestart: true, asset: asset.id, status: asset.status, foreign: other.status }));
    return;
  }
  const location = (await pool.query<{ id: string }>("SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", [schoolId])).rows[0];
  assert.ok(location);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const category = await expect('/assets/categories', admin.token, 'POST', { code: `QA-${tag}`, name: `QA Asset Category ${tag}` }, 201);
  const subcategory = await expect('/assets/subcategories', admin.token, 'POST', { category_id: category.id, code: `QAS-${tag}`, name: `QA Asset Subcategory ${tag}` }, 201);
  const asset = await expect('/assets/assets', admin.token, 'POST', { asset_name: `QA Asset ${tag}`, category_id: category.id,
    subcategory_id: subcategory.id, current_location_id: location.id, purchase_price: 750000, condition: 'GOOD' }, 201);
  const assignment = await expect('/assets/assignments', admin.token, 'POST', { asset_id: asset.id, assigned_to_user_id: staff.userId,
    location_id: location.id, condition_at_assignment: 'GOOD' }, 201);
  const returned = await expect(`/assets/assignments/${assignment.id}/return`, admin.token, 'POST', { condition_at_return: 'GOOD' }, 200);
  const movement = await expect('/assets/movements', admin.token, 'POST', { asset_id: asset.id, to_location_id: location.id,
    to_room: `QA-Room-${tag}`, reason: 'Pemindahan uji lokal' }, 201);
  const maintenance = await expect('/assets/maintenance', admin.token, 'POST', { asset_id: asset.id, maintenance_type: 'ROUTINE',
    issue_description: 'Pemeriksaan rutin fixture', cost: 0 }, 201);
  const completed = await expect(`/assets/maintenance/${maintenance.id}/complete`, admin.token, 'PUT', {
    work_performed: 'Pemeriksaan selesai', cost: 0, final_condition: 'GOOD' }, 200);
  const own = await call(`/assets/assets/${asset.id}`, admin.token);
  assert.equal(own.status, 200);
  assert.equal(own.body.data.id, asset.id);
  const other = await call(`/assets/assets/${asset.id}`, foreign.token);
  assert.equal(other.status, 404);
  const pgRows = (await pool.query<any>('SELECT id,status,current_location_id,room FROM assets WHERE id=$1 AND school_id=$2', [asset.id, schoolId])).rows;
  assert.equal(pgRows.length, 1);
  console.log(JSON.stringify({ tag, ids: { category: category.id, subcategory: subcategory.id, asset: asset.id,
    assignment: assignment.id, movement: movement.id, maintenance: maintenance.id }, returned: returned.status,
    completed: completed.status, pg: pgRows[0], foreign: other.status }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
