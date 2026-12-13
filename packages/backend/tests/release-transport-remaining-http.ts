/** Pages 21-24: driver expiry, stop reorder/delete and trip cancellation. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string; userId: string }>;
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
  const staff = manifest.principals.find(p => p.label === 'staff')!;
  const route = (await pool.query<{ id: string; location_id: string; assigned_vehicle_id: string }>(
    "SELECT id,location_id,assigned_vehicle_id FROM transport_routes WHERE school_id='a0000000-0000-0000-0000-000000000001' AND route_code LIKE 'QA-ROUTE-%' ORDER BY created_at DESC LIMIT 1")).rows[0];
  assert.ok(route);
  const oldStops = (await pool.query<{ id: string; sequence_number: number }>(
    'SELECT id,sequence_number FROM transport_route_stops WHERE route_id=$1 AND deleted_at IS NULL ORDER BY sequence_number', [route.id])).rows;
  assert.equal(oldStops.length, 1);
  if (oldStops[0].sequence_number !== 1) {
    const normalized = await call(`/transport/routes/${route.id}/stops/reorder`, admin, 'PUT', { stop_ids: [oldStops[0].id] });
    assert.equal(normalized.status, 200, JSON.stringify(normalized.body.error || {}));
  }
  const profileBefore = (await pool.query<{ license_number: string; license_expiry: string | null }>(
    "SELECT license_number,license_expiry FROM transport_driver_profiles WHERE school_id='a0000000-0000-0000-0000-000000000001' AND user_id=$1", [staff.userId])).rows[0];
  assert.ok(profileBefore);
  const profile = await call('/transport/drivers/profile', admin, 'POST', {
    user_id: staff.userId, license_number: profileBefore.license_number, license_expiry: '2027-12-31', status: 'ACTIVE' });
  assert.equal(profile.status, 201, JSON.stringify(profile.body.error || {}));
  assert.equal((await pool.query<{ license_expiry: string }>(
    'SELECT license_expiry::text AS license_expiry FROM transport_driver_profiles WHERE user_id=$1', [staff.userId])).rows[0].license_expiry, '2027-12-31');
  const stop = await call(`/transport/routes/${route.id}/stops`, admin, 'POST', {
    stop_name: 'Halte Tambahan QA', sequence_number: 2, pickup_time: '07:15' });
  assert.equal(stop.status, 201, JSON.stringify(stop.body.error || {}));
  const stopId = stop.body.data.id as string;
  try {
    assert.equal((await call(`/transport/routes/${route.id}/stops/reorder`, student, 'PUT', {
      stop_ids: [stopId, oldStops[0].id] })).status, 403);
    const reordered = await call(`/transport/routes/${route.id}/stops/reorder`, admin, 'PUT', {
      stop_ids: [stopId, oldStops[0].id] });
    assert.equal(reordered.status, 200, JSON.stringify(reordered.body.error || {}));
    const positions = (await pool.query<{ id: string; sequence_number: number }>(
      'SELECT id,sequence_number FROM transport_route_stops WHERE route_id=$1 AND deleted_at IS NULL ORDER BY sequence_number', [route.id])).rows;
    assert.deepEqual(positions.map(row => row.id), [stopId, oldStops[0].id]);
    assert.equal((await call(`/transport/routes/${route.id}/stops/${stopId}`, foreign, 'DELETE')).status, 400);
  } finally {
    const deleted = await call(`/transport/routes/${route.id}/stops/${stopId}`, admin, 'DELETE');
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body.error || {}));
    const afterDelete = (await pool.query<{ id: string; sequence_number: number }>(
      'SELECT id,sequence_number FROM transport_route_stops WHERE route_id=$1 AND deleted_at IS NULL ORDER BY sequence_number',
      [route.id])).rows;
    assert.deepEqual(afterDelete, [{ id: oldStops[0].id, sequence_number: 1 }],
      'Deleting the first stop must compact the remaining sequence in the same transaction');
    const restore = await call(`/transport/routes/${route.id}/stops/reorder`, admin, 'PUT', { stop_ids: [oldStops[0].id] });
    assert.equal(restore.status, 200, JSON.stringify(restore.body.error || {}));
  }
  const trip = await call('/transport/trips', admin, 'POST', { trip_date: '2026-12-20', route_id: route.id,
    vehicle_id: route.assigned_vehicle_id, location_id: route.location_id, trip_type: 'PICKUP', scheduled_start_time: '07:00' });
  assert.equal(trip.status, 201, JSON.stringify(trip.body.error || {}));
  const tripId = trip.body.data.id as string;
  assert.equal((await call(`/transport/trips/${tripId}/cancel`, student, 'PUT', { notes: 'Tidak sah' })).status, 403);
  const cancelled = await call(`/transport/trips/${tripId}/cancel`, admin, 'PUT', { notes: 'Fixture dibatalkan' });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body.error || {}));
  assert.equal((await pool.query<{ status: string }>('SELECT status FROM transport_trips WHERE id=$1', [tripId])).rows[0].status, 'CANCELLED');
  console.log(JSON.stringify({ driverExpiryUpdated: true, stopReorderedAndDeleted: true,
    stopSequenceCompacted: true, tripCancelled: true, pgReadback: true, roleDenied: true, tenantDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
