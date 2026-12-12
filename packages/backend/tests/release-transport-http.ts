/** Local transport lifecycle on disposable PostgreSQL and fictional accounts only. */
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
  const response = await fetch(base + path, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const result = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(result.status, 200, `${label} login`);
  return { token: result.body.data.token as string, userId: p.userId };
}
async function created(path: string, token: string, body: unknown) {
  const result = await call(path, token, 'POST', body);
  assert.equal(result.status, 201, `${path}: ${JSON.stringify(result.body.error || result.body)}`);
  assert.ok(result.body.data?.id);
  return result.body.data as { id: string };
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), staff = await login('staff'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  if (process.env.MQ_READBACK_ONLY === '1') {
    const vehicle = (await pool.query<{ id: string }>("SELECT id FROM vehicles WHERE school_id=$1 AND vehicle_number LIKE 'QA-BUS-%' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
    const trip = (await pool.query<{ id: string; status: string }>("SELECT id,status FROM transport_trips WHERE school_id=$1 AND status='COMPLETED' ORDER BY created_at DESC LIMIT 1", [schoolId])).rows[0];
    assert.ok(vehicle && trip);
    const ownVehicle = await call(`/transport/vehicles/${vehicle.id}`, admin.token);
    assert.equal(ownVehicle.status, 200);
    assert.equal(ownVehicle.body.data.id, vehicle.id);
    const foreignVehicle = await call(`/transport/vehicles/${vehicle.id}`, foreign.token);
    assert.ok(foreignVehicle.status === 403 || foreignVehicle.status === 404 || !foreignVehicle.body.data);
    const ownTrips = await call('/transport/trips', admin.token);
    assert.equal(ownTrips.status, 200);
    assert.ok(ownTrips.body.data.some((row: any) => row.id === trip.id && row.status === 'COMPLETED'));
    console.log(JSON.stringify({ readbackAfterRestart: true, vehicle: vehicle.id, trip: trip.id, status: trip.status,
      foreignVehicle: foreignVehicle.status }, null, 2));
    return;
  }
  const location = (await pool.query<{ id: string }>("SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", [schoolId])).rows[0];
  assert.ok(location);
  const enrollment = (await pool.query<{ student_user_id: string; academic_session_id: string }>(
    "SELECT student_user_id,academic_session_id FROM student_academic_enrollments WHERE school_id=$1 AND enrollment_status='ENROLLED' ORDER BY created_at DESC LIMIT 1", [schoolId],
  )).rows[0];
  assert.ok(enrollment);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const vehicle = await created('/transport/vehicles', admin.token, { vehicle_number: `QA-BUS-${tag}`, registration_number: `QA-${tag}`, vehicle_type: 'SCHOOL_BUS', location_id: location.id, capacity: 20 });
  const profile = await created('/transport/drivers/profile', admin.token, { user_id: staff.userId, license_number: `QA-LIC-${tag}`, status: 'ACTIVE' });
  const driver = await call(`/transport/vehicles/${vehicle.id}/assign-driver`, admin.token, 'POST', { driver_user_id: staff.userId });
  assert.equal(driver.status, 200, JSON.stringify(driver.body.error || {}));
  const route = await created('/transport/routes', admin.token, { route_name: `QA Route ${tag}`, route_code: `QA-ROUTE-${tag}`, location_id: location.id,
    start_point: 'Sekolah QA', end_point: 'Halte QA', assigned_vehicle_id: vehicle.id, primary_driver_user_id: staff.userId });
  const stop = await created(`/transport/routes/${route.id}/stops`, admin.token, { stop_name: `Halte QA ${tag}`, sequence_number: 1, pickup_time: '07:00' });
  const assignment = await created('/transport/student-assignments', admin.token, { academic_session_id: enrollment.academic_session_id,
    location_id: location.id, student_user_id: enrollment.student_user_id, route_id: route.id, pickup_stop_id: stop.id, vehicle_id: vehicle.id });
  const trip = await created('/transport/trips', admin.token, { trip_date: '2026-12-12', route_id: route.id, vehicle_id: vehicle.id,
    driver_user_id: staff.userId, location_id: location.id, trip_type: 'PICKUP', scheduled_start_time: '07:00' });
  const started = await call(`/transport/trips/${trip.id}/start`, admin.token, 'PUT');
  assert.equal(started.status, 200, JSON.stringify(started.body.error || {}));
  const completed = await call(`/transport/trips/${trip.id}/complete`, admin.token, 'PUT');
  assert.equal(completed.status, 200, JSON.stringify(completed.body.error || {}));
  const pgTrip = (await pool.query<any>('SELECT status FROM transport_trips WHERE id=$1 AND school_id=$2', [trip.id, schoolId])).rows[0];
  assert.equal(pgTrip?.status, 'COMPLETED');
  const ownRoutes = await call('/transport/routes', admin.token);
  assert.equal(ownRoutes.status, 200);
  assert.ok(ownRoutes.body.data.some((row: any) => row.id === route.id));
  const foreignVehicle = await call(`/transport/vehicles/${vehicle.id}`, foreign.token);
  assert.ok(foreignVehicle.status === 403 || foreignVehicle.status === 404 || !foreignVehicle.body.data);
  console.log(JSON.stringify({ database: 'postgresql', tag, ids: { vehicle: vehicle.id, profile: profile.id, route: route.id, stop: stop.id,
    assignment: assignment.id, trip: trip.id }, trip: pgTrip.status, foreignVehicle: foreignVehicle.status }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
