/** Branch member and reservation isolation against disposable PostgreSQL only. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
  const foreignUser = (await pool.query<{ id: string }>(
    "SELECT id FROM users WHERE school_id IS NOT NULL AND school_id<>'a0000000-0000-0000-0000-000000000001' AND deleted_at IS NULL LIMIT 1")).rows[0];
  assert.ok(foreignUser);
  try {
    const crossTenant = await call('/library/members', admin, 'POST', {
      user_id: foreignUser.id, membership_type: 'STAFF', remarks: 'Forbidden cross-tenant fixture' });
    console.log(JSON.stringify({ crossTenantMemberRegistration: crossTenant.status }));
    assert.equal(crossTenant.status, 400);
  } finally {
    await pool.query('DELETE FROM library_members WHERE user_id=$1 AND school_id=$2',
      [foreignUser.id, 'a0000000-0000-0000-0000-000000000001']);
  }
  const userId = randomUUID();
  const memberId = randomUUID();
  const username = `release_library_noida_${userId.slice(0, 8)}`;
  const schoolId = 'a0000000-0000-0000-0000-000000000001';
  const location = (await pool.query<{ id: string }>(
    "SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'", [schoolId])).rows[0];
  const staffType = (await pool.query<{ user_type_id: string }>(
    "SELECT user_type_id FROM users WHERE school_id=$1 AND username='releaseqa_staff_472d9fc6'", [schoolId])).rows[0];
  const book = (await pool.query<{ id: string }>('SELECT id FROM library_books WHERE school_id=$1 LIMIT 1', [schoolId])).rows[0];
  assert.ok(location && staffType && book);
  let reservationId: string | undefined;
  try {
    await pool.query(`INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status)
      VALUES($1,$2,$3,$4,$5,'Noida Library Fixture','ACTIVE')`,
      [userId, schoolId, staffType.user_type_id, username, `${username}@example.invalid`]);
    await pool.query(`INSERT INTO user_location_access(user_id,location_id,school_id,is_primary)
      VALUES($1,$2,$3,true)`, [userId, location.id, schoolId]);
    await pool.query(`INSERT INTO library_members(id,school_id,user_id,membership_number,membership_type,status)
      VALUES($1,$2,$3,$4,'STAFF','ACTIVE')`, [memberId, schoolId, userId, `MEM-QA-${userId.slice(0, 8)}`]);
    const reservation = await call('/library/reservations', admin, 'POST', { book_id: book.id,
      member_user_id: userId, remarks: 'Noida branch scope fixture' });
    assert.equal(reservation.status, 201, JSON.stringify(reservation.body.error || {}));
    reservationId = reservation.body.data.id;
    const results = {
      members: await call('/library/members', branch),
      memberId: await call(`/library/members/${memberId}`, branch),
      memberUser: await call(`/library/members/user/${userId}`, branch),
      memberUpdate: await call(`/library/members/${memberId}`, branch, 'PUT', { remarks: 'Unauthorized' }),
      memberCreate: await call('/library/members', branch, 'POST', { user_id: userId }),
      reservations: await call('/library/reservations', branch),
      reservationCreate: await call('/library/reservations', branch, 'POST', { book_id: book.id,
        member_user_id: userId }),
      reservationCancel: await call(`/library/reservations/${reservationId}/cancel`, branch, 'POST'),
    };
    console.log(JSON.stringify({ members: results.members.status,
      foreignMemberListed: results.members.body.data?.some((row: any) => row.id === memberId),
      memberId: results.memberId.status, memberUser: results.memberUser.status,
      memberUpdate: results.memberUpdate.status, memberCreate: results.memberCreate.status,
      reservations: results.reservations.status,
      foreignReservationListed: results.reservations.body.data?.some((row: any) => row.id === reservationId),
      reservationCreate: results.reservationCreate.status,
      reservationCancel: results.reservationCancel.status }));
    assert.equal(results.members.status, 200);
    assert.ok(!results.members.body.data.some((row: any) => row.id === memberId));
    assert.equal(results.reservations.status, 200);
    assert.ok(!results.reservations.body.data.some((row: any) => row.id === reservationId));
    for (const key of ['memberId', 'memberUser', 'memberUpdate', 'memberCreate',
      'reservationCreate', 'reservationCancel'] as const) {
      assert.ok([403, 404].includes(results[key].status), `${key}: ${results[key].status}`);
    }
    const ownMember = (await pool.query<{ id: string; user_id: string; status: string }>(
      `SELECT lm.id,lm.user_id,lm.status FROM library_members lm JOIN users u ON u.id=lm.user_id
       WHERE u.username='releaseqa_staff_472d9fc6' AND lm.school_id=$1`, [schoolId])).rows[0];
    assert.ok(ownMember);
    const activated = await call(`/library/members/${ownMember.id}`, branch, 'PUT', { status: 'ACTIVE' });
    assert.equal(activated.status, 200, JSON.stringify(activated.body.error || {}));
    let ownReservationId: string | undefined;
    try {
      assert.equal((await call(`/library/members/${ownMember.id}`, branch)).status, 200);
      assert.equal((await call(`/library/members/user/${ownMember.user_id}`, branch)).status, 200);
      const ownReservation = await call('/library/reservations', branch, 'POST', {
        book_id: book.id, member_user_id: ownMember.user_id, remarks: 'Own branch scope fixture' });
      assert.equal(ownReservation.status, 201, JSON.stringify(ownReservation.body.error || {}));
      ownReservationId = ownReservation.body.data.id;
      const list = await call('/library/reservations', branch);
      assert.ok(list.body.data.some((row: any) => row.id === ownReservationId));
      assert.equal((await call(`/library/reservations/${ownReservationId}/cancel`, branch, 'POST')).status, 200);
      console.log(JSON.stringify({ ownMemberReadUpdateReservationCancel: true }));
    } finally {
      if (ownReservationId) {
        const state = (await pool.query<{ status: string }>(
          'SELECT status FROM library_reservations WHERE id=$1', [ownReservationId])).rows[0];
        if (state?.status === 'ACTIVE') await call(`/library/reservations/${ownReservationId}/cancel`, branch, 'POST');
      }
      await call(`/library/members/${ownMember.id}`, branch, 'PUT', { status: ownMember.status });
    }
  } finally {
    if (reservationId) {
      const current = await pool.query<{ status: string }>('SELECT status FROM library_reservations WHERE id=$1', [reservationId]);
      if (current.rows[0]?.status === 'ACTIVE') await call(`/library/reservations/${reservationId}/cancel`, admin, 'POST');
    }
    await pool.query('DELETE FROM library_reservations WHERE member_user_id=$1', [userId]);
    await pool.query('DELETE FROM library_members WHERE id=$1', [memberId]);
    await pool.query('DELETE FROM user_location_access WHERE user_id=$1', [userId]);
    await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
