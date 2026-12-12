/** Dynamic recalculation before publish, using a new fictional exam on disposable PG. */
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
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  if (process.env.MQ_CLEANUP_OLD === '1') {
    const old = (await pool.query<{ id: string }>(
      "SELECT id FROM exam_master WHERE exam_code LIKE 'REL-CALC-%' AND created_at > now()-interval '15 minutes' ORDER BY created_at LIMIT 1")).rows[0];
    assert.ok(old);
    const deleted = await call(`/exams/${old.id}`, admin, 'DELETE');
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body.error || {}));
    console.log(JSON.stringify({ archivedInterruptedDraft: old.id }));
    return;
  }
  const seed = (await pool.query<{ session_id: string; location_id: string; class_id: string; section_id: string; subject_id: string; student_user_id: string }>(
    `SELECT m.academic_session_id session_id,m.location_id,m.class_id,m.section_id,m.subject_id,m.student_user_id
     FROM exam_marks m JOIN exam_master e ON e.id=m.exam_id WHERE e.exam_code='REL-EXAM-1212' LIMIT 1`)).rows[0];
  assert.ok(seed);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const exam = await call('/exams', admin, 'POST', { academic_session_id: seed.session_id,
    exam_code: `REL-CALC-${tag}`, exam_name: `Recalculate QA ${tag}`, start_date: '2026-12-12', end_date: '2026-12-12' });
  assert.equal(exam.status, 201, JSON.stringify(exam.body.error || {}));
  const examId = exam.body.data.id as string;
  const structure = await call('/exams/structures', admin, 'POST', { exam_id: examId, academic_session_id: seed.session_id,
    location_id: seed.location_id, class_id: seed.class_id, section_id: seed.section_id,
    subjects: [{ subject_id: seed.subject_id, maximum_marks: 100, passing_marks: 75 }] });
  assert.equal(structure.status, 201, JSON.stringify(structure.body.error || {}));
  const base = { exam_id: examId, academic_session_id: seed.session_id, location_id: seed.location_id,
    class_id: seed.class_id, section_id: seed.section_id, subject_id: seed.subject_id };
  const mark = async (value: number) => call('/exams/marks/bulk', admin, 'POST', { ...base,
    marks: [{ student_user_id: seed.student_user_id, obtained_marks: value, attendance_status: 'PRESENT' }] });
  assert.equal((await mark(60)).status, 200);
  const resultPath = `/exams/results?examId=${examId}&academicSessionId=${seed.session_id}&locationId=${seed.location_id}&classId=${seed.class_id}&sectionId=${seed.section_id}`;
  const first = await call(resultPath, admin);
  assert.equal(first.status, 200, JSON.stringify(first.body.error || {}));
  assert.equal(first.body.data.isPublished, false);
  assert.equal(first.body.data.results.length, 1);
  const firstScore = Number(first.body.data.results[0].total_obtained_marks);
  assert.equal((await call('/exams/marks/bulk', student, 'POST', { ...base, marks: [] })).status, 403);
  assert.equal((await mark(90)).status, 200);
  const second = await call(resultPath, admin);
  assert.equal(second.status, 200, JSON.stringify(second.body.error || {}));
  const secondScore = Number(second.body.data.results[0].total_obtained_marks);
  assert.ok(secondScore > firstScore, `recalculation ${firstScore} -> ${secondScore}`);
  assert.equal(second.body.data.isPublished, false);
  const pgMark = (await pool.query<{ obtained_marks: string }>(
    'SELECT obtained_marks FROM exam_marks WHERE exam_id=$1 AND student_user_id=$2', [examId, seed.student_user_id])).rows[0];
  assert.equal(Number(pgMark.obtained_marks), 90);
  const foreignResult = await call(resultPath, foreign);
  assert.ok(foreignResult.status !== 200 || foreignResult.body.data.results.length === 0);
  console.log(JSON.stringify({ draftExam: examId, firstScore, secondScore, pgMarks: 90,
    recalculated: true, studentDenied: true, tenantDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
