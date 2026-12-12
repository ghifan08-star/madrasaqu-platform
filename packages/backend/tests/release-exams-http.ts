/** Live exam authorization/readback on the disposable local PostgreSQL fixture only. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const base = 'http://127.0.0.1:4000';

async function request(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = manifest.principals.find(item => item.label === label);
  assert.ok(principal);
  const result = await request('/api/v1/auth/login', undefined, 'POST', {
    schoolId: principal.schoolCode, userId: principal.username, password,
  });
  assert.equal(result.status, 200, `${label} login`);
  return result.body.data.token as string;
}

async function main() {
  const health = await request('/health');
  assert.equal(health.body.database.mode, 'postgresql');
  assert.equal(health.body.database.status, 'connected');
  const fixture = (await pool.query<{ exam_id: string; session_id: string; class_id: string; student_user_id: string; school_id: string }>(
    `SELECT e.id AS exam_id, e.academic_session_id AS session_id, r.class_id, r.student_user_id, e.school_id
       FROM exam_master e JOIN exam_results r ON r.exam_id = e.id
      WHERE e.exam_code = $1 AND r.status = 'PUBLISHED'`, ['REL-EXAM-1212'],
  )).rows[0];
  assert.ok(fixture);
  const tokens = Object.fromEntries(await Promise.all(
    ['admin', 'foreign_admin', 'teacher', 'student', 'parent'].map(async label => [label, await login(label)]),
  )) as Record<string, string>;
  const query = `examId=${fixture.exam_id}&academicSessionId=${fixture.session_id}&classId=${fixture.class_id}`;
  const path = `/api/v1/exams/results?${query}`;
  const own = await request(path, tokens.admin);
  assert.equal(own.status, 200);
  assert.equal(own.body.data.isPublished, true);
  assert.equal(own.body.data.results.length, 1);
  assert.equal(own.body.data.results[0].student_user_id, fixture.student_user_id);
  const card = await request(`/api/v1/exams/report-card/${fixture.student_user_id}?examId=${fixture.exam_id}`, tokens.admin);
  assert.equal(card.status, 200);
  assert.ok(card.body.data, 'Admin must read back published report card');
  const foreign = await request(path, tokens.foreign_admin);
  assert.ok(foreign.status === 200 || foreign.status === 403 || foreign.status === 400);
  if (foreign.status === 200) assert.equal(foreign.body.data?.results?.length ?? 0, 0);
  const foreignCard = await request(`/api/v1/exams/report-card/${fixture.student_user_id}?examId=${fixture.exam_id}`, tokens.foreign_admin);
  assert.ok(foreignCard.status !== 200 || !foreignCard.body.data, 'Foreign tenant must not see report card');
  const restricted: Record<string, number> = {};
  for (const label of ['student', 'parent']) {
    const result = await request(path, tokens[label]);
    assert.equal(result.status, 403, `${label} direct results`);
    const publish = await request('/api/v1/exams/results/publish', tokens[label], 'POST', {
      examId: fixture.exam_id, academicSessionId: fixture.session_id, classId: fixture.class_id,
    });
    assert.equal(publish.status, 403, `${label} direct publish`);
    restricted[label] = result.status;
  }
  const unauthenticated = await request(path);
  assert.equal(unauthenticated.status, 401);
  const teacher = await request(path, tokens.teacher);
  console.log(JSON.stringify({ database: 'postgresql', examId: fixture.exam_id, published: true,
    admin: own.status, reportCard: card.status, foreign: foreign.status, foreignCard: foreignCard.status,
    restricted, unauthenticated: unauthenticated.status, teacher: teacher.status }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
