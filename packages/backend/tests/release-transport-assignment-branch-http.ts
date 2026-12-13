/** Student transport list and direct IDs must respect branch scope on disposable PostgreSQL. */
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
  principals: Array<{ label: string; schoolCode: string; username: string; userId: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1' + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = manifest.principals.find(item => item.label === label); assert.ok(principal);
  const result = await call('/auth/login', undefined, 'POST', {
    schoolId: principal.schoolCode, userId: principal.username, password });
  assert.equal(result.status, 200); return result.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(response => response.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), branch = await login('branch_admin'), student = await login('student');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const other = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'", [schoolId])).rows[0];
  const source = (await pool.query<{ academic_session_id: string; student_user_id: string }>(
    'SELECT academic_session_id,student_user_id FROM student_transport_assignments WHERE school_id=$1 LIMIT 1', [schoolId])).rows[0];
  const own = (await pool.query<{ location_id: string }>(
    "SELECT location_id FROM transport_routes WHERE school_id=$1 AND route_code LIKE 'QA-ROUTE-%' LIMIT 1", [schoolId])).rows[0];
  const unassigned = (await pool.query<{ user_id: string }>(
    `SELECT sp.user_id FROM student_profiles sp WHERE sp.school_id=$1 AND NOT EXISTS (
      SELECT 1 FROM student_transport_assignments sta WHERE sta.student_user_id=sp.user_id
        AND sta.school_id=sp.school_id AND sta.status='ACTIVE' AND sta.deleted_at IS NULL) LIMIT 1`, [schoolId])).rows[0];
  assert.ok(other && source && own && unassigned);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const created = await call('/transport/routes', admin, 'POST', { route_code: `QA-ASCOPE-${tag}`,
    route_name: `Assignment Scope ${tag}`, location_id: other.id, start_point: 'A', end_point: 'B' });
  assert.equal(created.status, 201, JSON.stringify(created.body.error || {}));
  const routeId = created.body.data.id as string;
  const assignmentId = randomUUID();
  let attemptedCreateId: string | undefined;
  let attemptedForeignStudentId: string | undefined;
  try {
    const crossRouteCreate = await call('/transport/student-assignments', branch, 'POST', {
      academic_session_id: source.academic_session_id, location_id: own.location_id,
      student_user_id: unassigned.user_id, route_id: routeId });
    attemptedCreateId = crossRouteCreate.body.data?.id;
    assert.notEqual(crossRouteCreate.status, 201, 'branch created an assignment on a foreign route');
    const foreignUser = manifest.principals.find(item => item.label === 'foreign_admin'); assert.ok(foreignUser);
    const foreignStudentCreate = await call('/transport/student-assignments', admin, 'POST', {
      academic_session_id: source.academic_session_id, location_id: own.location_id,
      student_user_id: foreignUser.userId, route_id: (await pool.query<{ id: string }>(
        'SELECT id FROM transport_routes WHERE school_id=$1 AND location_id=$2 AND status=\'ACTIVE\' LIMIT 1',
        [schoolId, own.location_id])).rows[0].id });
    attemptedForeignStudentId = foreignStudentCreate.body.data?.id;
    assert.notEqual(foreignStudentCreate.status, 201, 'foreign-tenant user assigned as student');
    await pool.query(`INSERT INTO student_transport_assignments
      (id,school_id,academic_session_id,location_id,student_user_id,route_id,start_date,status,remarks)
      VALUES ($1,$2,$3,$4,$5,$6,CURRENT_DATE,'INACTIVE','QA cross-branch fixture')`,
    [assignmentId, schoolId, source.academic_session_id, other.id, source.student_user_id, routeId]);
    const visibleAdmin = await call('/transport/student-assignments?status=INACTIVE', admin);
    assert.equal(visibleAdmin.status, 200);
    assert.ok(visibleAdmin.body.data.some((row: any) => row.id === assignmentId));
    const branchList = await call('/transport/student-assignments?status=INACTIVE', branch);
    assert.equal(branchList.status, 200);
    assert.ok(!branchList.body.data.some((row: any) => row.id === assignmentId), 'branch list leaked foreign assignment');
    assert.equal((await call(`/transport/student-assignments?location_id=${other.id}`, branch)).status, 403);
    assert.equal((await call(`/transport/student-assignments/${assignmentId}/end`, branch, 'PUT')).status, 403);
    assert.equal((await call(`/transport/student-assignments/${assignmentId}/end`, student, 'PUT')).status, 403);
    assert.equal((await pool.query<{ status: string }>(
      'SELECT status FROM student_transport_assignments WHERE id=$1', [assignmentId])).rows[0].status, 'INACTIVE');
    assert.equal((await call(`/transport/student-assignments/${assignmentId}/end`, admin, 'PUT')).status, 200);
    assert.equal((await pool.query<{ status: string }>(
      'SELECT status FROM student_transport_assignments WHERE id=$1', [assignmentId])).rows[0].status, 'COMPLETED');
    console.log(JSON.stringify({ branchListScoped: true, branchFilterDenied: true,
      branchDirectIdDenied: true, branchCrossRouteCreateDenied: true,
      foreignTenantUserDenied: true, studentDenied: true, adminMutationPersisted: true }));
  } finally {
    if (attemptedCreateId) await pool.query('DELETE FROM student_transport_assignments WHERE id=$1', [attemptedCreateId]);
    if (attemptedForeignStudentId) await pool.query('DELETE FROM student_transport_assignments WHERE id=$1', [attemptedForeignStudentId]);
    await pool.query('DELETE FROM student_transport_assignments WHERE id=$1', [assignmentId]);
    await pool.query('DELETE FROM transport_routes WHERE id=$1', [routeId]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
