/** Direct route/stop IDs must obey ONE_LOCATION on disposable PostgreSQL. */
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
  const admin = await login('admin'), branch = await login('branch_admin'), student = await login('student');
  const other = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id='a0000000-0000-0000-0000-000000000001' AND location_code='NOI-EXT'")).rows[0];
  const mainRoute = (await pool.query<{ id: string }>(
    "SELECT id FROM transport_routes WHERE school_id='a0000000-0000-0000-0000-000000000001' AND route_code LIKE 'QA-ROUTE-%' ORDER BY created_at LIMIT 1")).rows[0];
  assert.ok(other && mainRoute);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const create = await call('/transport/routes', admin, 'POST', { route_code: `QA-SCOPE-${tag}`,
    route_name: `Foreign Route ${tag}`, location_id: other.id, start_point: 'A', end_point: 'B' });
  assert.equal(create.status, 201, JSON.stringify(create.body.error || {}));
  const id = create.body.data.id as string;
  try {
    const stop = await call(`/transport/routes/${id}/stops`, admin, 'POST', { stop_name: 'Foreign Stop' });
    assert.equal(stop.status, 201, JSON.stringify(stop.body.error || {}));
    assert.equal((await call(`/transport/routes/${id}`, admin)).status, 200);
    assert.equal((await call(`/transport/routes/${id}`, branch)).status, 403, 'branch direct route ID');
    assert.equal((await call(`/transport/routes/${id}/stops`, branch)).status, 403, 'branch direct stops');
    assert.equal((await call(`/transport/routes/${id}/stops/${stop.body.data.id}`, branch, 'PUT', {
      stop_name: 'Unauthorized' })).status, 403, 'branch stop mutation');
    assert.equal((await call(`/transport/routes/${id}`, student)).status, 403);
    const list = await call('/transport/routes', branch);
    assert.equal(list.status, 200);
    assert.ok(!list.body.data.some((row: any) => row.id === id));
    assert.equal((await call(`/transport/routes?location_id=${other.id}`, branch)).status, 403);
    assert.equal((await call(`/transport/routes/${mainRoute.id}/stops/${stop.body.data.id}`, admin, 'PUT', {
      stop_name: 'Wrong route' })).status, 400, 'stop ID cannot be mutated through another route');
    console.log(JSON.stringify({ routeIdDenied: true, stopIdDenied: true, listScoped: true, wrongRouteDenied: true }));
  } finally {
    await pool.query('DELETE FROM transport_route_stops WHERE route_id=$1', [id]);
    await pool.query('DELETE FROM transport_routes WHERE id=$1', [id]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
