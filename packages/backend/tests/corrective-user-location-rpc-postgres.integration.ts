import assert from 'node:assert/strict';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_055_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const school = (await client.query<{ id: string }>(
      'SELECT school_id AS id FROM locations WHERE deleted_at IS NULL GROUP BY school_id HAVING count(*)>=2 LIMIT 1'
    )).rows[0];
    const user = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 AND deleted_at IS NULL LIMIT 1', [school.id])).rows[0];
    const outsider = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id IS NOT NULL AND school_id<>$1 LIMIT 1', [school.id])).rows[0];
    const locations = (await client.query<{ id: string }>('SELECT id FROM locations WHERE school_id=$1 AND deleted_at IS NULL ORDER BY id LIMIT 2', [school.id])).rows;
    const foreign = (await client.query<{ id: string }>('SELECT id FROM locations WHERE school_id<>$1 AND deleted_at IS NULL LIMIT 1', [school.id])).rows[0];
    assert.ok(school && user && outsider && locations.length === 2 && foreign);
    const call = (ids: string[], actorId = user.id) => client.query('SELECT user_location_access_replace_atomic($1,$2,$3,$4::jsonb)',
      [user.id, school.id, actorId, JSON.stringify(ids)]);
    const assigned = async () => (await client.query<{ location_id: string; is_primary: boolean }>('SELECT location_id,is_primary FROM user_location_access WHERE user_id=$1 ORDER BY is_primary DESC', [user.id])).rows;
    await call([locations[0].id]);
    assert.deepEqual(await assigned(), [{ location_id: locations[0].id, is_primary: true }]);
    const auditBefore = Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='UPDATE_LOCATION_ACCESS'", [user.id])).rows[0].count);
    assert.ok(auditBefore >= 1);
    for (const [name, ids, actorId] of [
      ['foreign_location', [locations[1].id, foreign.id], user.id],
      ['duplicate', [locations[1].id, locations[1].id], user.id],
      ['foreign_actor', [locations[1].id], outsider.id],
    ] as const) {
      await client.query(`SAVEPOINT ${name}`);
      await assert.rejects(call([...ids], actorId));
      await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
      assert.deepEqual(await assigned(), [{ location_id: locations[0].id, is_primary: true }]);
    }
    await client.query(`CREATE FUNCTION mq_reject_location_audit_rpc() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action='UPDATE_LOCATION_ACCESS' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await client.query(`CREATE TRIGGER mq_reject_location_audit_rpc BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_location_audit_rpc()`);
    await client.query('SAVEPOINT audit_fault');
    await assert.rejects(call([locations[1].id]));
    await client.query('ROLLBACK TO SAVEPOINT audit_fault');
    assert.deepEqual(await assigned(), [{ location_id: locations[0].id, is_primary: true }]);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='UPDATE_LOCATION_ACCESS'", [user.id])).rows[0].count), auditBefore);
    console.log('Location access RPC: primary, tenant/duplicate validation, and audit rollback passed');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
