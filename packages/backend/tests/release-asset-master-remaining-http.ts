/** Page 36: asset category/subcategory lifecycle with PG and negative roles. */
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
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const category = await call('/assets/categories', admin, 'POST', { code: `REL-A-${tag}`, name: `Aset ${tag}` });
  assert.equal(category.status, 201, JSON.stringify(category.body.error || {}));
  const id = category.body.data.id as string;
  let subId: string | undefined;
  try {
    const sub = await call('/assets/subcategories', admin, 'POST', { category_id: id,
      code: `REL-AS-${tag}`, name: `Sub Aset ${tag}` });
    assert.equal(sub.status, 201, JSON.stringify(sub.body.error || {}));
    subId = sub.body.data.id;
    assert.equal((await call(`/assets/categories/${id}`, student, 'PUT', { name: 'Tidak sah' })).status, 403);
    assert.equal((await call(`/assets/categories/${id}`, foreign, 'PUT', { name: 'Foreign overwrite' })).status, 400);
    assert.equal((await call(`/assets/categories/${id}`, admin, 'PUT', { name: `Aset ${tag} Baru` })).status, 200);
    assert.equal((await call(`/assets/subcategories/${subId}`, admin, 'PUT', { name: `Sub Aset ${tag} Baru` })).status, 200);
    const own = await call(`/assets/subcategories?category_id=${id}`, admin);
    assert.equal(own.status, 200);
    assert.ok(own.body.data.some((row: any) => row.id === subId));
    assert.ok(!(await call('/assets/categories', foreign)).body.data.some((row: any) => row.id === id));
    assert.equal((await pool.query<{ name: string }>('SELECT name FROM asset_categories WHERE id=$1', [id])).rows[0].name,
      `Aset ${tag} Baru`);
  } finally {
    if (subId) assert.equal((await call(`/assets/subcategories/${subId}`, admin, 'DELETE')).status, 200);
    assert.equal((await call(`/assets/categories/${id}`, admin, 'DELETE')).status, 200);
  }
  const archived = (await pool.query<{ deleted_at: string | null; is_active: boolean }>(
    'SELECT deleted_at,is_active FROM asset_categories WHERE id=$1', [id])).rows[0];
  assert.ok(!archived || archived.deleted_at || !archived.is_active);
  console.log(JSON.stringify({ assetCategoryLifecycle: true, subcategoryFiltered: true, pgReadback: true,
    roleDenied: true, tenantIsolated: true, archived: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
