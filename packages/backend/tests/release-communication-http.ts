/** Local IN_APP communication lifecycle on disposable PostgreSQL only. */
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
async function main() {
  const health = await fetch('http://127.0.0.1:4000/health').then(r => r.json()) as any;
  assert.equal(health.database.mode, 'postgresql');
  const admin = await login('admin'), student = await login('student'), foreign = await login('foreign_admin');
  const location = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'", ['a0000000-0000-0000-0000-000000000001'],
  )).rows[0];
  assert.ok(location);
  if (process.env.MQ_READBACK_ONLY === '1') {
    const branchStats = await call(`/communication/dashboard/stats?locationId=${location.id}`, admin.token);
    const schoolStats = await call('/communication/dashboard/stats', admin.token);
    assert.equal(branchStats.status, 200);
    assert.equal(schoolStats.status, 200);
    const counts = (await pool.query<{ branch_comms: number; branch_recipients: number; school_comms: number; school_recipients: number }>(
      `SELECT
        (SELECT COUNT(*)::int FROM communications WHERE school_id=$1 AND location_id=$2 AND deleted_at IS NULL) AS branch_comms,
        (SELECT COUNT(*)::int FROM communication_recipients r JOIN communications c ON c.id=r.communication_id WHERE c.school_id=$1 AND c.location_id=$2 AND c.deleted_at IS NULL) AS branch_recipients,
        (SELECT COUNT(*)::int FROM communications WHERE school_id=$1 AND deleted_at IS NULL) AS school_comms,
        (SELECT COUNT(*)::int FROM communication_recipients r JOIN communications c ON c.id=r.communication_id WHERE c.school_id=$1 AND c.deleted_at IS NULL) AS school_recipients`,
      ['a0000000-0000-0000-0000-000000000001', location.id],
    )).rows[0];
    assert.equal(branchStats.body.data.total_communications, counts.branch_comms);
    assert.equal(branchStats.body.data.total_recipients, counts.branch_recipients);
    assert.equal(schoolStats.body.data.total_communications, counts.school_comms);
    assert.equal(schoolStats.body.data.total_recipients, counts.school_recipients);
    assert.ok(counts.school_recipients > counts.branch_recipients, 'School-wide recipient must not leak into branch totals');
    const branchAdmin = await login('branch_admin');
    const branchScoped = await call('/communication/dashboard/stats', branchAdmin.token);
    assert.ok(branchScoped.status === 200 || branchScoped.status === 403);
    if (branchScoped.status === 200) {
      assert.equal(branchScoped.body.data.total_communications, counts.branch_comms);
      assert.equal(branchScoped.body.data.total_recipients, counts.branch_recipients);
    }
    console.log(JSON.stringify({ database: 'postgresql', mode: 'readback', branch: branchStats.body.data,
      school: schoolStats.body.data, branchAdmin: branchScoped.status }, null, 2));
    return;
  }
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const body = { communication_type: 'NOTICE', title: `QA IN_APP ${tag}`, message: `Pesan uji lokal ${tag}`,
    location_id: location.id, delivery_channel: 'IN_APP', audience_type: 'SPECIFIC_USERS', audience_filters: { user_ids: [student.userId] },
    requires_acknowledgement: true };
  const preview = await call('/communication/preview-audience', admin.token, 'POST', { audience_type: body.audience_type, audience_filters: body.audience_filters });
  assert.equal(preview.status, 200, JSON.stringify(preview.body.error || {}));
  assert.equal(preview.body.data.total, 1);
  const draft = await call('/communication/draft', admin.token, 'POST', body);
  assert.equal(draft.status, 201, JSON.stringify(draft.body.error || {}));
  const id = draft.body.data.id as string;
  assert.ok(id);
  assert.equal((await pool.query<any>('SELECT status FROM communications WHERE id=$1', [id])).rows[0]?.status, 'DRAFT');
  const published = await call('/communication/publish', admin.token, 'POST', { ...body, id });
  assert.equal(published.status, 200, JSON.stringify(published.body.error || {}));
  assert.equal(published.body.data.recipientCount, 1);
  const recipient = (await pool.query<any>('SELECT * FROM communication_recipients WHERE communication_id=$1', [id])).rows[0];
  assert.ok(recipient);
  assert.equal(recipient.recipient_user_id, student.userId);
  assert.equal(recipient.delivery_status, 'DELIVERED');
  assert.equal((await pool.query<any>('SELECT status FROM communications WHERE id=$1', [id])).rows[0]?.status, 'DELIVERED');
  const inbox = await call('/communication/inbox/me', student.token);
  assert.equal(inbox.status, 200);
  assert.ok(inbox.body.data.some((row: any) => row.id === recipient.id));
  const foreignDirect = await call(`/communication/${id}`, foreign.token);
  assert.ok(foreignDirect.status === 403 || foreignDirect.status === 404 || !foreignDirect.body.data);
  const foreignInbox = await call('/communication/inbox/me', foreign.token);
  assert.equal(foreignInbox.status, 200);
  assert.ok(!foreignInbox.body.data.some((row: any) => row.id === recipient.id));
  const read = await call(`/communication/inbox/${recipient.id}/read`, student.token, 'POST');
  assert.equal(read.status, 200, JSON.stringify(read.body.error || {}));
  const acknowledged = await call(`/communication/inbox/${recipient.id}/acknowledge`, student.token, 'POST');
  assert.equal(acknowledged.status, 200, JSON.stringify(acknowledged.body.error || {}));
  const final = (await pool.query<any>('SELECT read_status,acknowledgement_status FROM communication_recipients WHERE id=$1', [recipient.id])).rows[0];
  assert.equal(final.read_status, 'READ');
  assert.equal(final.acknowledgement_status, 'ACKNOWLEDGED');
  console.log(JSON.stringify({ database: 'postgresql', tag, communication: id, recipient: recipient.id, preview: 1, published: 1,
    inboxRead: true, acknowledged: true, foreignDirect: foreignDirect.status, foreignInbox: 0 }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
