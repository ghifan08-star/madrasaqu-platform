/** Asset custody must accept only active staff of the asset branch. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' ||
  url.pathname !== '/madrasaqu_corrective_057_clean') throw new Error('Disposable PG only');
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path: string, token?: string, body?: unknown) {
  const response = await fetch(base + path, { method: body ? 'POST' : 'GET',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = fixture.principals.find(p => p.label === label);
  assert.ok(principal);
  const response = await call('/auth/login', undefined, { schoolId: principal.schoolCode,
    userId: principal.username, password });
  assert.equal(response.status, 200);
  return response.body.data.token as string;
}
async function main() {
  const [admin, branch, student] = await Promise.all(['admin', 'branch_admin', 'student'].map(login));
  const asset = (await pool.query<{ id: string; school_id: string; status: string }>(
    "SELECT id,school_id,status FROM assets WHERE asset_name='QA Warranty Browser 13 Dec' AND deleted_at IS NULL LIMIT 1"
  )).rows[0];
  assert.ok(asset && asset.status === 'AVAILABLE');
  const people = (await pool.query<{ id: string; username: string }>(
    'SELECT id,username FROM users WHERE school_id=$1 AND deleted_at IS NULL AND username LIKE $2',
    [asset.school_id, 'releaseqa_%'])).rows;
  const studentUser = people.find(person => person.username.includes('_student_'));
  assert.ok(studentUser);
  const foreignUser = (await pool.query<{ id: string }>(
    "SELECT id FROM users WHERE school_id<>$1 AND username LIKE 'releaseqa_foreign_admin_%' LIMIT 1",
    [asset.school_id])).rows[0];
  assert.ok(foreignUser);
  const before = (await pool.query<{ count: string }>('SELECT count(*) FROM asset_assignments WHERE asset_id=$1',
    [asset.id])).rows[0].count;
  const list = await call(`/assets/assignment-recipients?asset_id=${asset.id}`, admin);
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.ok(list.body.data.length > 0);
  assert.ok(!list.body.data.some((person: any) => person.id === studentUser.id));
  assert.ok(list.body.data.every((person: any) => !person.email && !person.password_hash));
  assert.equal((await call(`/assets/assignment-recipients?asset_id=${asset.id}`, student)).status, 403);
  for (const recipientId of [studentUser.id, foreignUser.id]) {
    const denied = await call('/assets/assignments', admin, {
      asset_id: asset.id, assigned_to_user_id: recipientId, assignment_date: '2026-12-13' });
    assert.equal(denied.status, 400, JSON.stringify(denied.body));
  }
  const after = (await pool.query<{ count: string }>('SELECT count(*) FROM asset_assignments WHERE asset_id=$1',
    [asset.id])).rows[0].count;
  assert.equal(after, before);
  const disposed = (await pool.query<{ id: string; current_location_id: string }>(
    "SELECT id,current_location_id FROM assets WHERE school_id=$1 AND asset_name='QA Browser Lifecycle 13 Dec' AND status='DISPOSED' AND deleted_at IS NULL LIMIT 1",
    [asset.school_id])).rows[0];
  assert.ok(disposed);
  assert.equal((await call(`/assets/assignment-recipients?asset_id=${disposed.id}`, branch)).status, 403);
  const movementCount = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_movements WHERE asset_id=$1', [disposed.id])).rows[0].count;
  const deniedTransfer = await call('/assets/movements', admin, { asset_id: disposed.id,
    to_location_id: disposed.current_location_id, reason: 'QA denied disposed transfer',
    to_room: 'QA-invalid-room' });
  assert.equal(deniedTransfer.status, 400, JSON.stringify(deniedTransfer.body));
  await assert.rejects(pool.query(
    "SELECT asset_lifecycle_atomic('TRANSFER',$1::uuid,$2::uuid,$3::jsonb)",
    [asset.school_id, disposed.id, JSON.stringify({ to_location_id: disposed.current_location_id,
      reason: 'QA direct SQL denied', to_room: 'QA-invalid-room' })]));
  const movementAfter = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_movements WHERE asset_id=$1', [disposed.id])).rows[0].count;
  assert.equal(movementAfter, movementCount);
  const maintenanceCount = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_maintenance WHERE asset_id=$1', [disposed.id])).rows[0].count;
  const deniedService = await call('/assets/maintenance', admin, { asset_id: disposed.id,
    maintenance_type: 'INSPECTION', issue_description: 'QA disposed service denial', cost: 1 });
  assert.equal(deniedService.status, 400, JSON.stringify(deniedService.body));
  await assert.rejects(pool.query(
    "SELECT asset_lifecycle_atomic('MAINTAIN_START',$1::uuid,$2::uuid,$3::jsonb)",
    [asset.school_id, disposed.id, JSON.stringify({ maintenance_type: 'INSPECTION',
      issue_description: 'QA direct SQL denied', cost: 1 })]));
  const maintenanceAfter = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_maintenance WHERE asset_id=$1', [disposed.id])).rows[0].count;
  assert.equal(maintenanceAfter, maintenanceCount);
  const approvers = await call('/assets/disposal-approvers', admin);
  assert.equal(approvers.status, 200, JSON.stringify(approvers.body));
  assert.ok(approvers.body.data.length > 0);
  assert.ok(!approvers.body.data.some((person: any) => person.id === studentUser.id));
  assert.ok(approvers.body.data.every((person: any) => !person.email && !person.password_hash));
  assert.equal((await call('/assets/disposal-approvers', student)).status, 403);
  const disposalCount = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_disposals WHERE asset_id=$1', [asset.id])).rows[0].count;
  const deniedDisposal = await call('/assets/disposals', admin, { asset_id: asset.id,
    disposal_date: '2026-12-13', disposal_reason: 'QA invalid approver',
    disposal_method: 'SCRAP_SALE', disposal_value: 0, approved_by: studentUser.id });
  assert.equal(deniedDisposal.status, 400, JSON.stringify(deniedDisposal.body));
  const disposalAfter = (await pool.query<{ count: string }>(
    'SELECT count(*) FROM asset_disposals WHERE asset_id=$1', [asset.id])).rows[0].count;
  assert.equal(disposalAfter, disposalCount);
  console.log(JSON.stringify({ staffListed: true, studentExcluded: true, sanitized: true,
    studentAndForeignDenied: true, rejectedAssignmentsDidNotMutate: true,
    disposedTransferApiAndSqlDenied: true, disposedServiceApiAndSqlDenied: true,
    studentApproverDenied: true, rejectedDisposalDidNotMutate: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
