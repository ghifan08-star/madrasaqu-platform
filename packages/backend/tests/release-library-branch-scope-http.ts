/** Branch-scoped librarian must not see or mutate another branch's copy. Disposable PG only. */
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
async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
}
async function login(label: string) {
  const principal = fixture.principals.find(p => p.label === label);
  assert.ok(principal);
  const result = await call('/auth/login', undefined, 'POST', { schoolId: principal.schoolCode,
    userId: principal.username, password });
  assert.equal(result.status, 200);
  return result.body.data.token as string;
}
async function main() {
  const [admin, branch] = await Promise.all(['admin', 'branch_admin'].map(login));
  const book = (await pool.query<{ id: string }>(
    "SELECT id FROM library_books WHERE school_id='a0000000-0000-0000-0000-000000000001' LIMIT 1")).rows[0];
  const otherLocation = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id='a0000000-0000-0000-0000-000000000001' AND location_code='NOI-EXT' LIMIT 1")).rows[0];
  assert.ok(book && otherLocation);
  const beforeDashboard = await call('/library/dashboard', branch);
  assert.equal(beforeDashboard.status, 200);
  const beforeBook = await call(`/library/books/${book.id}`, branch);
  assert.equal(beforeBook.status, 200);
  const copy = await call('/library/copies', admin, 'POST', { book_id: book.id,
    location_id: otherLocation.id, condition: 'GOOD', remarks: 'Branch scope fixture' });
  assert.equal(copy.status, 201, JSON.stringify(copy.body.error || {}));
  const copyId = copy.body.data.id as string;
  let issueId: string | undefined;
  try {
    const list = await call('/library/copies', branch);
    const books = await call('/library/books', branch);
    const bookAfter = await call(`/library/books/${book.id}`, branch);
    const afterDashboard = await call('/library/dashboard', branch);
    const direct = await call(`/library/copies/${copyId}`, branch);
    const barcode = await call(`/library/copies/barcode/${copy.body.data.barcode}`, branch);
    const update = await call(`/library/copies/${copyId}`, branch, 'PUT', { remarks: 'Unauthorized edit' });
    const selector = await call(`/library/copies?location_id=${otherLocation.id}`, branch);
    const create = await call('/library/copies', branch, 'POST', { book_id: book.id,
      location_id: otherLocation.id, condition: 'GOOD' });
    const damage = await call('/library/lost-damaged/damaged', branch, 'POST', {
      book_copy_id: copyId, description: 'Unauthorized damage' });
    const member = (await pool.query<{ id: string; user_id: string; status: string }>(
      `SELECT lm.id,lm.user_id,lm.status FROM library_members lm JOIN users u ON u.id=lm.user_id
       WHERE lm.school_id='a0000000-0000-0000-0000-000000000001'
       AND u.username='releaseqa_staff_472d9fc6' LIMIT 1`)).rows[0];
    assert.ok(member);
    const activated = await call(`/library/members/${member.id}`, admin, 'PUT', { status: 'ACTIVE' });
    assert.equal(activated.status, 200);
    const issue = await call('/library/issues', admin, 'POST', { book_copy_id: copyId,
      member_user_id: member.user_id, due_date: '2026-12-11' });
    assert.equal(issue.status, 201, JSON.stringify(issue.body.error || {}));
    issueId = issue.body.data.id;
    const issues = await call('/library/issues', branch);
    const directReturn = await call(`/library/issues/${issueId}/return`, branch, 'POST', { condition: 'GOOD' });
    const directRenew = await call(`/library/issues/${issueId}/renew`, branch, 'POST');
    const directIssue = await call('/library/issues', branch, 'POST', { book_copy_id: copyId,
      member_user_id: member.user_id, due_date: '2026-12-28' });
    console.log(JSON.stringify({ list: list.status,
      foreignCopyListed: Array.isArray(list.body.data) && list.body.data.some((row: any) => row.id === copyId),
      dashboardCopiesBefore: beforeDashboard.body.data.total_copies,
      dashboardCopiesAfter: afterDashboard.body.data.total_copies,
      direct: direct.status, barcode: barcode.status, update: update.status,
      selector: selector.status, create: create.status, damage: damage.status,
      foreignIssueListed: Array.isArray(issues.body.data) && issues.body.data.some((row: any) => row.id === issueId),
      directReturn: directReturn.status, directRenew: directRenew.status, directIssue: directIssue.status }));
    if (list.status === 200) assert.ok(!list.body.data.some((row: any) => row.id === copyId));
    assert.equal(afterDashboard.body.data.total_copies, beforeDashboard.body.data.total_copies);
    assert.equal(bookAfter.status, 200);
    assert.equal(bookAfter.body.data.total_copies_count, beforeBook.body.data.total_copies_count);
    assert.ok(!bookAfter.body.data.copies?.some((row: any) => row.id === copyId));
    assert.ok(!books.body.data.find((row: any) => row.id === book.id)?.copies?.some((row: any) => row.id === copyId));
    assert.ok([403, 404].includes(direct.status));
    assert.ok([403, 404].includes(update.status));
    for (const result of [barcode, selector, create, damage, directReturn, directRenew, directIssue]) {
      assert.equal(result.status, 403, JSON.stringify(result.body));
    }
    assert.equal(issues.status, 200);
    assert.ok(!issues.body.data.some((row: any) => row.id === issueId));
    const ownLocation = (await pool.query<{ id: string }>(
      "SELECT id FROM locations WHERE school_id='a0000000-0000-0000-0000-000000000001' AND location_code='DEL-MAIN' LIMIT 1")).rows[0];
    assert.ok(ownLocation);
    const ownCopy = await call('/library/copies', branch, 'POST', { book_id: book.id,
      location_id: ownLocation.id, condition: 'GOOD', remarks: 'Own branch scope fixture' });
    assert.equal(ownCopy.status, 201, JSON.stringify(ownCopy.body.error || {}));
    try {
      assert.equal((await call(`/library/copies/${ownCopy.body.data.id}`, branch)).status, 200);
      const ownIssue = await call('/library/issues', branch, 'POST', { book_copy_id: ownCopy.body.data.id,
        member_user_id: member.user_id, due_date: '2026-12-11' });
      assert.equal(ownIssue.status, 201, JSON.stringify(ownIssue.body.error || {}));
      const ownReturn = await call(`/library/issues/${ownIssue.body.data.id}/return`, branch,
        'POST', { condition: 'GOOD' });
      assert.equal(ownReturn.status, 200, JSON.stringify(ownReturn.body.error || {}));
      const ownFine = (await pool.query<{ id: string }>(
        'SELECT id FROM library_fines WHERE issue_id=$1', [ownIssue.body.data.id])).rows[0];
      assert.ok(ownFine);
      const ownPay = await call(`/library/fines/${ownFine.id}/pay`, branch, 'POST', {
        amount_paid: 1, payment_mode: 'CASH' });
      assert.equal(ownPay.status, 200, JSON.stringify(ownPay.body.error || {}));
      const ownWaive = await call(`/library/fines/${ownFine.id}/waive`, branch, 'POST', {
        waiver_reason: 'QA own branch fixture cleanup' });
      assert.equal(ownWaive.status, 200, JSON.stringify(ownWaive.body.error || {}));
    } finally {
      const ownCleanup = await call(`/library/copies/${ownCopy.body.data.id}`, branch, 'PUT', {
        status: 'DISPOSED', remarks: 'Own branch fixture completed' });
      assert.equal(ownCleanup.status, 200);
    }
    console.log(JSON.stringify({ ownBranchCopyIssueReturnAndFine: true }));
    const foreignReturned = await call(`/library/issues/${issueId}/return`, admin, 'POST', { condition: 'GOOD' });
    assert.equal(foreignReturned.status, 200, JSON.stringify(foreignReturned.body.error || {}));
    const fine = (await pool.query<{ id: string }>(
      'SELECT id FROM library_fines WHERE issue_id=$1', [issueId])).rows[0];
    issueId = undefined;
    assert.ok(fine);
    const branchFines = await call('/library/fines', branch);
    const branchPay = await call(`/library/fines/${fine.id}/pay`, branch, 'POST', {
      amount_paid: 1, payment_mode: 'CASH' });
    console.log(JSON.stringify({ fineList: branchFines.status,
      foreignFineListed: Array.isArray(branchFines.body.data) && branchFines.body.data.some((row: any) => row.id === fine.id),
      foreignFinePay: branchPay.status }));
    if (branchFines.status === 200) assert.ok(!branchFines.body.data.some((row: any) => row.id === fine.id));
    assert.equal(branchPay.status, 403);
  } finally {
    if (issueId) {
      const returned = await call(`/library/issues/${issueId}/return`, admin, 'POST', { condition: 'GOOD' });
      assert.equal(returned.status, 200, JSON.stringify(returned.body.error || {}));
    }
    const openFines = (await pool.query<{ id: string }>(
      `SELECT f.id FROM library_fines f JOIN library_issues i ON i.id=f.issue_id
       WHERE i.book_copy_id=$1 AND f.balance_amount>0`, [copyId])).rows;
    for (const fine of openFines) await call(`/library/fines/${fine.id}/waive`, admin, 'POST', {
      waiver_reason: 'QA foreign branch fine fixture cleanup' });
    const cleanup = await call(`/library/copies/${copyId}`, admin, 'PUT', {
      status: 'DISPOSED', remarks: 'Branch scope fixture completed' });
    assert.equal(cleanup.status, 200);
    const before = (await pool.query<{ count: string }>(
      'SELECT count(*) FROM library_lost_damaged WHERE book_copy_id=$1', [copyId])).rows[0].count;
    for (const [path, body] of [
      ['/library/lost-damaged/lost', { book_copy_id: copyId, description: 'Invalid repeat loss' }],
      ['/library/lost-damaged/damaged', { book_copy_id: copyId, description: 'Invalid repeat damage' }],
      ['/library/lost-damaged/dispose', { book_copy_id: copyId, reason: 'Invalid repeat disposal' }],
    ] as const) {
      const denied = await call(path, admin, 'POST', body);
      assert.equal(denied.status, 400, JSON.stringify(denied.body));
    }
    const after = (await pool.query<{ count: string }>(
      'SELECT count(*) FROM library_lost_damaged WHERE book_copy_id=$1', [copyId])).rows[0].count;
    assert.equal(after, before);
    console.log(JSON.stringify({ disposedRepeatLossDamageDisposalDenied: true }));
    console.log(JSON.stringify({ scopedBookMasterCountsAndCopies: true }));
    const member = (await pool.query<{ id: string }>(
      `SELECT lm.id FROM library_members lm JOIN users u ON u.id=lm.user_id
       WHERE lm.school_id='a0000000-0000-0000-0000-000000000001'
       AND u.username='releaseqa_staff_472d9fc6' LIMIT 1`)).rows[0];
    if (member) await call(`/library/members/${member.id}`, admin, 'PUT', { status: 'INACTIVE' });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
