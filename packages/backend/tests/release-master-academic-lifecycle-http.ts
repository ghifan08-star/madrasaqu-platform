/** Pages 1-4: operational CRUD, filters and role/tenant denial on disposable PostgreSQL. */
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
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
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
  if (process.env.MQ_CLEANUP_ONLY === '1') {
    const stale = [
      ['user_subcategories', '/people/subcategories'], ['user_categories', '/people/categories'],
      ['designations', '/people/designations'], ['user_tags', '/people/tags'], ['user_labels', '/people/labels'],
    ] as const;
    let removed = 0;
    for (const [table, path] of stale) {
      const rows = (await pool.query<{ id: string }>(
        `SELECT id FROM ${table} WHERE code LIKE 'REL-%' AND name LIKE '%Diperbarui'
         AND created_at > now() - interval '15 minutes'`)).rows;
      for (const row of rows) {
        assert.equal((await call(`${path}/${row.id}`, admin, 'DELETE')).status, 200);
        removed++;
      }
    }
    console.log(JSON.stringify({ removedInterruptedLocalFixtureRows: removed }));
    return;
  }
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const items: Array<{ path: string; table: string; body: Record<string, unknown>; id?: string }> = [
    { path: '/people/designations', table: 'designations', body: { code: `REL-D-${suffix}`, name: `Jabatan ${suffix}` } },
    { path: '/people/categories', table: 'user_categories', body: { code: `REL-C-${suffix}`, name: `Kategori ${suffix}`, applicable_user_type: 'STAFF' } },
    { path: '/people/subcategories', table: 'user_subcategories', body: { code: `REL-S-${suffix}`, name: `Subkategori ${suffix}` } },
    { path: '/people/tags', table: 'user_tags', body: { code: `REL-T-${suffix}`, name: `Tag ${suffix}`, color: '#123456' } },
    { path: '/people/labels', table: 'user_labels', body: { code: `REL-L-${suffix}`, name: `Label ${suffix}`, color: '#654321' } },
  ];
  try {
    for (const item of items) {
      if (item.table === 'user_subcategories') item.body.category_id = items[1].id;
      const create = await call(item.path, admin, 'POST', item.body);
      assert.equal(create.status, 201, `${item.path} create ${JSON.stringify(create.body.error || {})}`);
      item.id = create.body.data.id;
      assert.equal((await call(item.path, student, 'POST', item.body)).status, 403);
      const updatedName = `${item.body.name} Diperbarui`;
      const update = await call(`${item.path}/${item.id}`, admin, 'PUT', { name: updatedName });
      assert.equal(update.status, 200, `${item.path} update ${JSON.stringify(update.body.error || {})}`);
      const saved = (await pool.query<{ name: string; school_id: string }>(
        `SELECT name,school_id FROM ${item.table} WHERE id=$1`, [item.id])).rows[0];
      assert.equal(saved.name, updatedName);
      const foreignUpdate = await call(`${item.path}/${item.id}`, foreign, 'PUT', { name: 'Foreign overwrite' });
      assert.ok([400, 403, 404].includes(foreignUpdate.status), `${item.path} foreign update ${foreignUpdate.status}`);
      assert.equal((await call(`${item.path}/${item.id}`, student, 'DELETE')).status, 403);
      const listPath = item.table === 'user_categories' ? `${item.path}?user_type=STAFF`
        : item.table === 'user_subcategories' ? `${item.path}?category_id=${items[1].id}` : item.path;
      const own = await call(listPath, admin), other = await call(item.path, foreign);
      assert.equal(own.status, 200); assert.equal(other.status, 200);
      assert.ok(own.body.data.some((row: any) => row.id === item.id), `${item.path} filtered read`);
      assert.ok(!other.body.data.some((row: any) => row.id === item.id), `${item.path} foreign list`);
    }
    const groupPath = '/academics/subject-groups';
    const subject = (await pool.query<{ id: string }>(
      "SELECT id FROM subjects WHERE school_id='a0000000-0000-0000-0000-000000000001' AND deleted_at IS NULL LIMIT 1")).rows[0];
    assert.ok(subject);
    const group = await call(groupPath, admin, 'POST', { code: `REL-G-${suffix}`, name: `Grup ${suffix}`, subject_ids: [subject.id] });
    assert.equal(group.status, 201, JSON.stringify(group.body.error || {}));
    const groupId = group.body.data.id as string;
    try {
      assert.equal((await call(groupPath, student, 'POST', { code: `DENY-${suffix}`, name: 'Tidak sah' })).status, 403);
      assert.equal((await call(`${groupPath}/${groupId}`, foreign, 'PUT', { name: 'Foreign overwrite' })).status, 400);
      const update = await call(`${groupPath}/${groupId}`, admin, 'PUT', { name: `Grup ${suffix} Diperbarui`, subject_ids: [] });
      assert.equal(update.status, 200, JSON.stringify(update.body.error || {}));
      const pgGroup = (await pool.query<{ name: string }>('SELECT name FROM subject_groups WHERE id=$1', [groupId])).rows[0];
      assert.equal(pgGroup.name, `Grup ${suffix} Diperbarui`);
      assert.equal((await pool.query('SELECT id FROM subject_group_items WHERE subject_group_id=$1', [groupId])).rowCount, 0);
      assert.ok(!(await call(groupPath, foreign)).body.data.some((row: any) => row.id === groupId));
    } finally {
      assert.equal((await call(`${groupPath}/${groupId}`, admin, 'DELETE')).status, 200);
    }
    console.log(JSON.stringify({ masters: 5, subjectGroup: true, pgReadback: true, roleDenied: true,
      tenantDenied: true, filters: ['user_type', 'category_id'] }));
  } finally {
    for (const item of [...items].reverse()) {
      if (!item.id) continue;
      const deleted = await call(`${item.path}/${item.id}`, admin, 'DELETE');
      assert.equal(deleted.status, 200, `${item.path} archive ${JSON.stringify(deleted.body.error || {})}`);
      const row = (await pool.query<{ deleted_at: string | null; status: string | null }>(
        `SELECT ${item.table === 'user_tags' || item.table === 'user_labels' ? 'NULL::text AS deleted_at,status' : 'deleted_at,NULL::text AS status'} FROM ${item.table} WHERE id=$1`, [item.id])).rows[0];
      assert.ok(!row || row.deleted_at || row.status === 'INACTIVE', `${item.path} deleted or archived in PG`);
      assert.ok(!(await call(item.path, admin)).body.data.some((x: any) => x.id === item.id), `${item.path} hidden after archive`);
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
