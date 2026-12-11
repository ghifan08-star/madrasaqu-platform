import assert from 'node:assert/strict';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_053_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = (await client.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL LIMIT 1')).rows[0];
    const otherSchool = (await client.query<{ id: string }>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [user.school_id])).rows[0];
    assert.ok(user && otherSchool);
    const categoryA = (await client.query<{ id: string }>("INSERT INTO user_categories(school_id,code,name) VALUES($1,'MQ_RPC_A','RPC A') RETURNING id", [user.school_id])).rows[0];
    const categoryB = (await client.query<{ id: string }>("INSERT INTO user_categories(school_id,code,name) VALUES($1,'MQ_RPC_B','RPC B') RETURNING id", [user.school_id])).rows[0];
    const foreignCategory = (await client.query<{ id: string }>("INSERT INTO user_categories(school_id,code,name) VALUES($1,'MQ_RPC_X','RPC foreign') RETURNING id", [otherSchool.id])).rows[0];
    const auditBefore = Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND entity_name='user_taxonomy_sync'", [user.school_id])).rows[0].count);
    await client.query('SELECT user_taxonomy_sync_atomic($1,$2::jsonb,$3)', [user.id, JSON.stringify({ categoryIds: [categoryA.id] }), user.id]);
    assert.deepEqual((await client.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [user.id])).rows.map(row => row.category_id), [categoryA.id]);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND entity_name='user_taxonomy_sync'", [user.school_id])).rows[0].count), auditBefore + 1);

    await client.query('SAVEPOINT foreign_target');
    await assert.rejects(client.query('SELECT user_taxonomy_sync_atomic($1,$2::jsonb,$3)', [user.id, JSON.stringify({ categoryIds: [foreignCategory.id] }), user.id]));
    await client.query('ROLLBACK TO SAVEPOINT foreign_target');

    await client.query('SAVEPOINT later_failure');
    await assert.rejects(client.query('SELECT user_taxonomy_sync_atomic($1,$2::jsonb,$3)', [user.id, JSON.stringify({ categoryIds: [categoryB.id], tagIds: [foreignCategory.id] }), user.id]));
    await client.query('ROLLBACK TO SAVEPOINT later_failure');
    assert.deepEqual((await client.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [user.id])).rows.map(row => row.category_id), [categoryA.id]);
    await client.query(`CREATE FUNCTION mq_reject_taxonomy_audit_rpc() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.entity_name='user_taxonomy_sync' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await client.query(`CREATE TRIGGER mq_reject_taxonomy_audit_rpc BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_taxonomy_audit_rpc()`);
    await client.query('SAVEPOINT audit_fault');
    await assert.rejects(client.query('SELECT user_taxonomy_sync_atomic($1,$2::jsonb,$3)', [user.id, JSON.stringify({ categoryIds: [categoryB.id] }), user.id]));
    await client.query('ROLLBACK TO SAVEPOINT audit_fault');
    assert.deepEqual((await client.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [user.id])).rows.map(row => row.category_id), [categoryA.id]);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND entity_name='user_taxonomy_sync'", [user.school_id])).rows[0].count), auditBefore + 1);

    await client.query('SELECT user_taxonomy_sync_atomic($1,$2::jsonb,$3)', [user.id, JSON.stringify({ categoryIds: [] }), null]);
    assert.deepEqual((await client.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [user.id])).rows, []);
    console.log('Taxonomy RPC: insert, replace rollback, tenant rejection, and empty-array removal passed');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
