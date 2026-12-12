/** Parent relationship, inbox and cross-tenant unlink on disposable PostgreSQL only. */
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
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const p = manifest.principals.find(x => x.label === label)!;
  assert.ok(p);
  const r = await call('/auth/login', undefined, 'POST', { schoolId: p.schoolCode, userId: p.username, password });
  assert.equal(r.status, 200, `${label} login`);
  return { token: r.body.data.token as string, userId: p.userId };
}
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), parent = await login('parent'), foreign = await login('foreign_admin');
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const foreignSchoolId = 'b0000000-0000-0000-0000-000000000001';
  const student = (await pool.query<{ student_user_id: string; location_id: string }>(
    "SELECT student_user_id,location_id FROM student_academic_enrollments WHERE school_id=$1 AND admission_number='ADM-2026-9068' AND enrollment_status='ENROLLED'",
    [schoolId])).rows[0];
  assert.ok(student);
  if (process.env.MQ_READBACK_ONLY === '1') {
    const relation = (await pool.query<{ count: string }>(
      'SELECT count(*) FROM parent_student_relationships WHERE school_id=$1 AND parent_user_id=$2 AND student_user_id=$3',
      [schoolId, parent.userId, student.student_user_id])).rows[0];
    assert.equal(Number(relation.count), 1);
    const recipient = (await pool.query<{ id: string; read_status: string; acknowledgement_status: string }>(
      `SELECT r.id,r.read_status,r.acknowledgement_status FROM communication_recipients r
       JOIN communications c ON c.id=r.communication_id
       WHERE r.recipient_user_id=$1 AND c.title LIKE 'QA Parent %'
       ORDER BY c.created_at DESC LIMIT 1`, [parent.userId])).rows[0];
    assert.ok(recipient);
    assert.equal(recipient.read_status, 'READ');
    assert.equal(recipient.acknowledgement_status, 'ACKNOWLEDGED');
    const inbox = await call('/communication/inbox/me', parent.token);
    const foreignInbox = await call('/communication/inbox/me', foreign.token);
    assert.equal(inbox.status, 200);
    assert.equal(foreignInbox.status, 200);
    assert.ok(inbox.body.data.some((row: any) => row.id === recipient.id));
    assert.ok(!foreignInbox.body.data.some((row: any) => row.id === recipient.id));
    console.log(JSON.stringify({ afterRestart: true, parentLinked: true,
      inboxReadAck: true, foreignInboxVisible: false }));
    return;
  }
  const link = await call(`/people/parents/${parent.userId}/students`, admin.token, 'POST',
    { student_user_id: student.student_user_id, relationship_type: 'GUARDIAN', is_emergency_contact: true });
  assert.equal(link.status, 200, JSON.stringify(link.body.error || {}));
  const relation = (await pool.query<{ id: string }>(
    'SELECT id FROM parent_student_relationships WHERE school_id=$1 AND parent_user_id=$2 AND student_user_id=$3',
    [schoolId, parent.userId, student.student_user_id])).rows[0];
  assert.ok(relation);
  const parents = await call(`/people/students/${student.student_user_id}/parents`, admin.token);
  assert.equal(parents.status, 200);
  assert.ok(parents.body.data.some((row: any) => row.parent?.id === parent.userId));

  const tag = randomUUID().slice(0, 8).toUpperCase();
  const body = { communication_type: 'NOTICE', title: `QA Parent ${tag}`, message: `Pesan wali fiktif ${tag}`,
    location_id: student.location_id, delivery_channel: 'IN_APP', audience_type: 'PARENTS',
    audience_filters: { location_id: student.location_id }, requires_acknowledgement: true };
  const preview = await call('/communication/preview-audience', admin.token, 'POST',
    { audience_type: 'PARENTS', audience_filters: body.audience_filters });
  assert.equal(preview.status, 200, JSON.stringify(preview.body.error || {}));
  assert.ok(preview.body.data.total >= 1);
  const draft = await call('/communication/draft', admin.token, 'POST', body);
  assert.equal(draft.status, 201, JSON.stringify(draft.body.error || {}));
  const published = await call('/communication/publish', admin.token, 'POST', { ...body, id: draft.body.data.id });
  assert.equal(published.status, 200, JSON.stringify(published.body.error || {}));
  const recipient = (await pool.query<{ id: string }>(
    'SELECT id FROM communication_recipients WHERE communication_id=$1 AND recipient_user_id=$2',
    [draft.body.data.id, parent.userId])).rows[0];
  assert.ok(recipient);
  const inbox = await call('/communication/inbox/me', parent.token);
  assert.equal(inbox.status, 200);
  assert.ok(inbox.body.data.some((row: any) => row.id === recipient.id));
  const foreignInbox = await call('/communication/inbox/me', foreign.token);
  assert.equal(foreignInbox.status, 200);
  assert.ok(!foreignInbox.body.data.some((row: any) => row.id === recipient.id));
  const read = await call(`/communication/inbox/${recipient.id}/read`, parent.token, 'POST');
  const ack = await call(`/communication/inbox/${recipient.id}/acknowledge`, parent.token, 'POST');
  assert.equal(read.status, 200); assert.equal(ack.status, 200);
  const recipientPg = (await pool.query<{ read_status: string; acknowledgement_status: string }>(
    'SELECT read_status,acknowledgement_status FROM communication_recipients WHERE id=$1', [recipient.id])).rows[0];
  assert.equal(recipientPg.read_status, 'READ'); assert.equal(recipientPg.acknowledgement_status, 'ACKNOWLEDGED');
  for (const path of ['/people/parents', '/saas/plans', '/fees/demands']) {
    const denied = await call(path, parent.token);
    assert.equal(denied.status, 403, `${path} parent denied`);
  }

  const otherParent = randomUUID(), otherStudent = randomUUID();
  try {
    await pool.query(`INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status)
      VALUES($1,$3,'20000000-0000-0000-0000-000000000007',$4,$5,'QA Foreign Parent','ACTIVE'),
            ($2,$3,'20000000-0000-0000-0000-000000000006',$6,$7,'QA Foreign Student','ACTIVE')`,
      [otherParent, otherStudent, foreignSchoolId, `qa_${otherParent}`, `qa_${otherParent}@example.invalid`,
        `qa_${otherStudent}`, `qa_${otherStudent}@example.invalid`]);
    await pool.query(`INSERT INTO parent_student_relationships(school_id,parent_user_id,student_user_id,relationship_type,is_emergency_contact)
      VALUES($1,$2,$3,'GUARDIAN',false)`, [foreignSchoolId, otherParent, otherStudent]);
    const crossTenant = await call(`/people/parents/${otherParent}/students/${otherStudent}`, admin.token, 'DELETE');
    assert.equal(crossTenant.status, 200);
    assert.equal(crossTenant.body.data.unlinked, false);
    const intact = (await pool.query<{ count: string }>(
      'SELECT count(*) FROM parent_student_relationships WHERE school_id=$1 AND parent_user_id=$2 AND student_user_id=$3',
      [foreignSchoolId, otherParent, otherStudent])).rows[0];
    assert.equal(Number(intact.count), 1);
  } finally {
    await pool.query('DELETE FROM parent_student_relationships WHERE parent_user_id=$1 AND student_user_id=$2', [otherParent, otherStudent]);
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[otherParent, otherStudent]]);
  }
  console.log(JSON.stringify({ parentLinked: true, audience: preview.body.data.total,
    inboxReadAck: true, foreignInboxVisible: false, parentOperationsDenied: 3, crossTenantUnlinkBlocked: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
