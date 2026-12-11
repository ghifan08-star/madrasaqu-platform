import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_054_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = (await client.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL LIMIT 1')).rows[0];
    const outsider = (await client.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND school_id<>$1 LIMIT 1', [user.school_id])).rows[0];
    const platformRole = (await client.query<{ id: string }>("SELECT id FROM roles WHERE code='SUPER_ADMIN' AND school_id IS NULL LIMIT 1")).rows[0];
    assert.ok(user && outsider && platformRole);
    const code = randomUUID().slice(0, 8);
    const roleA = (await client.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id', [user.school_id, `MQ_A_${code}`, 'Role A'])).rows[0];
    const roleB = (await client.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id', [user.school_id, `MQ_B_${code}`, 'Role B'])).rows[0];
    const foreignRole = (await client.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id', [outsider.school_id, `MQ_X_${code}`, 'Role X'])).rows[0];
    const call = (ids: string[], actorId = user.id) => client.query('SELECT user_roles_replace_atomic($1,$2,$3,$4::jsonb)', [user.id, user.school_id, actorId, JSON.stringify(ids)]);
    await call([roleA.id]);
    const assigned = async () => (await client.query<{ role_id: string }>('SELECT role_id FROM user_roles WHERE user_id=$1 ORDER BY role_id', [user.id])).rows.map(row => row.role_id);
    assert.deepEqual(await assigned(), [roleA.id]);
    const auditBefore = Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='ASSIGN_USER_ROLES'", [user.id])).rows[0].count);
    assert.ok(auditBefore >= 1);
    for (const [name, ids, actorId] of [
      ['foreign_role', [roleB.id, foreignRole.id], user.id],
      ['platform_role', [platformRole.id], user.id],
      ['duplicate_role', [roleB.id, roleB.id], user.id],
      ['foreign_actor', [roleB.id], outsider.id],
    ] as const) {
      await client.query(`SAVEPOINT ${name}`);
      await assert.rejects(call([...ids], actorId));
      await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
      assert.deepEqual(await assigned(), [roleA.id]);
    }
    await client.query(`CREATE FUNCTION mq_reject_user_role_audit_rpc() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action='ASSIGN_USER_ROLES' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await client.query(`CREATE TRIGGER mq_reject_user_role_audit_rpc BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_user_role_audit_rpc()`);
    await client.query('SAVEPOINT audit_fault');
    await assert.rejects(call([roleB.id]));
    await client.query('ROLLBACK TO SAVEPOINT audit_fault');
    assert.deepEqual(await assigned(), [roleA.id]);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='ASSIGN_USER_ROLES'", [user.id])).rows[0].count), auditBefore);
    console.log('User role RPC: assignment, tenant/platform guard, and audit rollback passed');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
