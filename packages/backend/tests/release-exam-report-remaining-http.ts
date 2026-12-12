/** Pages 12-15: published results filters, reports and role/tenant denial. */
import assert from 'node:assert/strict';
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
async function call(path: string, token?: string) {
  const r = await fetch('http://127.0.0.1:4000/api/v1' + path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(15000) });
  return { status: r.status, body: await r.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label); assert.ok(p);
  const r = await fetch('http://127.0.0.1:4000/api/v1/auth/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schoolId: p.schoolCode, userId: p.username, password }),
    signal: AbortSignal.timeout(15000) });
  assert.equal(r.status, 200); return ((await r.json()) as any).data.token as string;
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), student = await login('student'), parent = await login('parent'),
    foreign = await login('foreign_admin');
  const fixture = (await pool.query<{ exam_id: string; session_id: string; class_id: string; student_user_id: string; location_id: string }>(
    `SELECT e.id exam_id,e.academic_session_id session_id,r.class_id,r.student_user_id,r.location_id
     FROM exam_master e JOIN exam_results r ON r.exam_id=e.id
     WHERE e.exam_code='REL-EXAM-1212' AND r.status='PUBLISHED' LIMIT 1`)).rows[0];
  assert.ok(fixture);
  const query = `examId=${fixture.exam_id}&academicSessionId=${fixture.session_id}&classId=${fixture.class_id}`;
  const all = await call(`/exams/results?${query}`, admin);
  assert.equal(all.status, 200);
  assert.equal(all.body.data.totalStudents, 1);
  assert.equal(all.body.data.isPublished, true);
  const filtered = await call(`/exams/results?${query}&studentUserId=${fixture.student_user_id}`, admin);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.data.results.length, 1);
  assert.equal(filtered.body.data.results[0].student_user_id, fixture.student_user_id);
  const unmatched = await call(`/exams/results?${query}&studentUserId=00000000-0000-4000-8000-000000000999`, admin);
  assert.equal(unmatched.status, 200);
  assert.equal(unmatched.body.data.results.length, 0);
  const card = await call(`/exams/report-card/${fixture.student_user_id}?examId=${fixture.exam_id}`, admin);
  assert.equal(card.status, 200);
  assert.ok(card.body.data);
  const otherCard = await call(`/exams/report-card/${fixture.student_user_id}?examId=${fixture.exam_id}`, foreign);
  assert.ok(otherCard.status !== 200 || !otherCard.body.data);
  const reports = [
    `/exams/reports/subject-performance?examId=${fixture.exam_id}&classId=${fixture.class_id}&locationId=${fixture.location_id}`,
    `/exams/reports/marks-entry-status?${query}&locationId=${fixture.location_id}`,
  ];
  for (const path of reports) {
    const r = await call(path, admin);
    assert.equal(r.status, 200, `${path} ${JSON.stringify(r.body.error || {})}`);
    assert.ok(Array.isArray(r.body.data));
    for (const token of [student, parent]) assert.equal((await call(path, token)).status, 403);
    assert.equal((await call(path)).status, 401);
  }
  const dashboard = await call(`/exams/analytics/dashboard?academicSessionId=${fixture.session_id}&locationId=${fixture.location_id}`, admin);
  assert.equal(dashboard.status, 200);
  console.log(JSON.stringify({ publishedFilter: true, unmatchedEmpty: true, reportCard: true,
    subjectPerformance: true, marksEntryStatus: true, dashboard: true, studentParentDenied: true, tenantDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
