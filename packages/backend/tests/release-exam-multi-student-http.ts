/** Two-student ranking on the named disposable PostgreSQL fixture only. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const principals = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')).principals as
  Array<{ label: string; schoolCode: string; username: string }>;
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const admissionNumber = 'ADM-REL-EXAM-SECOND';
const autoAdmissionNumber = 'ADM-REL-EXAM-AUTO';
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch('http://127.0.0.1:4000/api/v1' + path, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = principals.find(item => item.label === label); assert.ok(p);
  const result = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(result.status, 200); return result.body.data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const fixture = (await pool.query<{
    exam_id: string; session_id: string; session_name: string; location_id: string;
    class_id: string; class_name: string; section_id: string; section_name: string;
    subject_id: string; first_student_id: string;
  }>(`SELECT m.exam_id, m.academic_session_id session_id, a.name session_name,
       m.location_id, m.class_id, c.name class_name, m.section_id, s.name section_name,
       m.subject_id, m.student_user_id first_student_id
       FROM exam_marks m JOIN exam_master e ON e.id=m.exam_id
       JOIN academic_sessions a ON a.id=m.academic_session_id
       JOIN classes c ON c.id=m.class_id JOIN sections s ON s.id=m.section_id
       WHERE e.exam_code='REL-CALC-7E1DCCEB' AND e.status='DRAFT' LIMIT 1`)).rows[0];
  assert.ok(fixture);
  const secondProfile = (await pool.query<{ user_id: string }>(
    'SELECT user_id FROM student_profiles WHERE admission_number=$1 LIMIT 1', [admissionNumber])).rows[0];
  let second = (await pool.query<{ student_user_id: string }>(
    'SELECT student_user_id FROM student_academic_enrollments WHERE admission_number=$1 AND academic_session_id=$2 LIMIT 1',
    [admissionNumber, fixture.session_id])).rows[0]?.student_user_id;
  if (!second && secondProfile) {
    const assigned = await call('/academics/student-enrollments', admin, 'POST', {
      student_user_id: secondProfile.user_id, academic_session_id: fixture.session_id,
      location_id: fixture.location_id, class_id: fixture.class_id,
      section_id: fixture.section_id, admission_number: admissionNumber,
    });
    assert.equal(assigned.status, 201, JSON.stringify(assigned.body.error || {}));
    second = secondProfile.user_id;
  }
  if (!second) {
    const created = await call('/people/students', admin, 'POST', {
      first_name: 'KeduaQA', last_name: 'Release', admission_number: admissionNumber,
      location_id: fixture.location_id, academic_session: fixture.session_name,
      class_name: fixture.class_name, section_name: fixture.section_name,
      create_login_access: false,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body.error || {}));
    second = (await pool.query<{ student_user_id: string }>(
      'SELECT student_user_id FROM student_academic_enrollments WHERE admission_number=$1 AND academic_session_id=$2 LIMIT 1',
      [admissionNumber, fixture.session_id])).rows[0]?.student_user_id;
    assert.ok(second, 'new student enrollment persisted');
  }
  let auto = (await pool.query<{ student_user_id: string }>(
    'SELECT student_user_id FROM student_academic_enrollments WHERE admission_number=$1 AND academic_session_id=$2 LIMIT 1',
    [autoAdmissionNumber, fixture.session_id])).rows[0]?.student_user_id;
  if (!auto) {
    const created = await call('/people/students', admin, 'POST', {
      first_name: 'OtomatisQA', last_name: 'Release', admission_number: autoAdmissionNumber,
      location_id: fixture.location_id, academic_session: fixture.session_name,
      class_name: fixture.class_name, section_name: fixture.section_name,
      create_login_access: false,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body.error || {}));
    auto = (await pool.query<{ student_user_id: string }>(
      'SELECT student_user_id FROM student_academic_enrollments WHERE admission_number=$1 AND academic_session_id=$2 LIMIT 1',
      [autoAdmissionNumber, fixture.session_id])).rows[0]?.student_user_id;
    assert.ok(auto, 'named active session must auto-enroll even when is_current=false');
  }
  const base = { exam_id: fixture.exam_id, academic_session_id: fixture.session_id,
    location_id: fixture.location_id, class_id: fixture.class_id,
    section_id: fixture.section_id, subject_id: fixture.subject_id };
  const mark = await call('/exams/marks/bulk', admin, 'POST', { ...base,
    marks: [
      { student_user_id: second, obtained_marks: 70, attendance_status: 'PRESENT' },
      { student_user_id: auto, obtained_marks: 80, attendance_status: 'PRESENT' },
    ] });
  assert.equal(mark.status, 200, JSON.stringify(mark.body.error || {}));
  const resultPath = `/exams/results?examId=${fixture.exam_id}&academicSessionId=${fixture.session_id}` +
    `&locationId=${fixture.location_id}&classId=${fixture.class_id}&sectionId=${fixture.section_id}`;
  const result = await call(resultPath, admin);
  assert.equal(result.status, 200, JSON.stringify(result.body.error || {}));
  assert.equal(result.body.data.isPublished, false);
  const rows = result.body.data.results as Array<any>;
  assert.equal(rows.length, 3);
  assert.equal(Number(rows.find(row => row.student_user_id === fixture.first_student_id)?.total_obtained_marks), 90);
  assert.equal(Number(rows.find(row => row.student_user_id === second)?.total_obtained_marks), 70);
  assert.equal(Number(rows.find(row => row.student_user_id === auto)?.total_obtained_marks), 80);
  const pgMark = (await pool.query<{ obtained_marks: string }>(
    'SELECT obtained_marks FROM exam_marks WHERE exam_id=$1 AND student_user_id=$2', [fixture.exam_id, second])).rows[0];
  assert.equal(Number(pgMark.obtained_marks), 70);
  assert.equal((await call('/exams/marks/bulk', student, 'POST', { ...base, marks: [] })).status, 403);
  const other = await call(resultPath, foreign);
  assert.ok(other.status !== 200 || other.body.data.results.length === 0);
  console.log(JSON.stringify({ exam: 'REL-CALC-7E1DCCEB', candidates: 3, marks: [90, 80, 70],
    persisted: true, published: false, studentDenied: true, tenantDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
