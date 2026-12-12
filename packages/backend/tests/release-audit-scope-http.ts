/** Reproduces audit branch scope with temporary fictional rows on disposable PostgreSQL. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' ||
  dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function login(label: string) {
  const principal = manifest.principals.find(p => p.label === label);
  assert.ok(principal);
  const response = await fetch(base + '/auth/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schoolId: principal.schoolCode, userId: principal.username, password }),
    signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, `${label} login`);
  return (await response.json()).data.token as string;
}
async function getAudit(token: string, query = '') {
  const response = await fetch(base + '/audit?limit=100' + query,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  return { status: response.status, data: (await response.json()).data as { logs: Array<{id:string}> } };
}
async function main() {
  const [admin, branch, foreignAdmin] = await Promise.all([login('admin'), login('branch_admin'), login('foreign_admin')]);
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const foreignSchoolId = 'b0000000-0000-0000-0000-000000000001';
  const locations = (await pool.query<{id:string;school_id:string;location_code:string}>(
    "SELECT id,school_id,location_code FROM locations WHERE (school_id=$1 AND location_code IN ('DEL-MAIN','NOI-EXT')) OR school_id=$2",
    [schoolId, foreignSchoolId])).rows;
  const own = locations.find(row => row.school_id === schoolId && row.location_code === 'DEL-MAIN');
  const other = locations.find(row => row.school_id === schoolId && row.location_code === 'NOI-EXT');
  const foreign = locations.find(row => row.school_id === foreignSchoolId);
  assert.ok(own && other && foreign);
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  try {
    for (const [index, school, location] of [
      [0, schoolId, own.id], [1, schoolId, other.id], [2, foreignSchoolId, foreign.id],
    ] as const) {
      await pool.query(`INSERT INTO audit_logs
        (id, school_id, location_id, action, module, entity_name, record_id, created_at)
        VALUES ($1,$2,$3,'CREATE','RELEASE_SCOPE_TEST','fictional_branch_event',$4,now())`,
      [ids[index], school, location, ids[index]]);
    }
    const adminList = await getAudit(admin, '&module=RELEASE_SCOPE_TEST');
    assert.equal(adminList.status, 200);
    assert.ok(adminList.data.logs.some(row => row.id === ids[0]), 'School admin should see first branch log');
    assert.ok(adminList.data.logs.some(row => row.id === ids[1]), 'School admin should see second branch log');
    assert.ok(!adminList.data.logs.some(row => row.id === ids[2]), 'School admin must not see foreign school log');
    const branchList = await getAudit(branch, '&module=RELEASE_SCOPE_TEST');
    assert.equal(branchList.status, 200);
    assert.ok(branchList.data.logs.some(row => row.id === ids[0]), 'Branch admin should see own branch log');
    assert.ok(!branchList.data.logs.some(row => row.id === ids[1]), 'Branch admin must not see other branch log');
    assert.ok(!branchList.data.logs.some(row => row.id === ids[2]), 'Branch admin must not see foreign school log');
    const direct = await getAudit(branch, `&location_id=${other.id}&module=RELEASE_SCOPE_TEST`);
    assert.equal(direct.status, 403, 'Branch admin direct foreign location selector must be denied');
    const foreignList = await getAudit(foreignAdmin, '&module=RELEASE_SCOPE_TEST');
    assert.equal(foreignList.status, 200);
    assert.ok(foreignList.data.logs.some(row => row.id === ids[2]), 'Foreign school should see own log');
    assert.ok(!foreignList.data.logs.some(row => row.id === ids[0] || row.id === ids[1]), 'Foreign school must not see DPA logs');
    console.log(JSON.stringify({ branchAuditIsolation: true, tenantAuditIsolation: true, directLocationDenied: true }));
  } finally {
    await pool.query('DELETE FROM audit_logs WHERE id=ANY($1::uuid[])', [ids]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
