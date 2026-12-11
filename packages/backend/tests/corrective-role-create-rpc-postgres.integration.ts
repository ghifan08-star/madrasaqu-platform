import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_056_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const actor = (await client.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL LIMIT 1')).rows[0];
    const outsider = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id IS NOT NULL AND school_id<>$1 LIMIT 1', [actor.school_id])).rows[0];
    const permission = (await client.query<{ id: string }>("SELECT id FROM permissions WHERE code='users.view' LIMIT 1")).rows[0];
    const localScope = (await client.query<{ id: string }>("SELECT id FROM data_scopes WHERE code='ALL_LOCATIONS' LIMIT 1")).rows[0];
    const globalScope = (await client.query<{ id: string }>("SELECT id FROM data_scopes WHERE code='ALL_SCHOOLS' LIMIT 1")).rows[0];
    assert.ok(actor && outsider && permission && localScope && globalScope);
    const prefix = `MQ_CREATE_${randomUUID().slice(0, 8).toUpperCase()}`;
    const grant = { permissionId: permission.id, dataScopeId: localScope.id };
    const call = (code: string, grants: unknown, actorId = actor.id, schoolId: string | null = actor.school_id) =>
      client.query<{ role: { id: string; code: string } }>('SELECT role_create_with_grants_atomic($1,$2,$3,$4,$5,$6::jsonb) AS role',
        [schoolId, actorId, code, 'Role Uji', null, JSON.stringify(grants)]);
    const created = (await call(`${prefix}_OK`, [grant])).rows[0].role;
    assert.equal(created.code, `${prefix}_OK`);
    assert.equal(Number((await client.query<{ count: string }>('SELECT count(*)::text AS count FROM role_permissions WHERE role_id=$1', [created.id])).rows[0].count), 1);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND entity_name='role'", [created.id])).rows[0].count), 1);
    await client.query('SAVEPOINT duplicate_code');
    await assert.rejects(call(`${prefix}_OK`, [grant]));
    await client.query('ROLLBACK TO SAVEPOINT duplicate_code');
    for (const [name, grants, actorId, schoolId] of [
      ['global_scope', [{ permissionId: permission.id, dataScopeId: globalScope.id }], actor.id, actor.school_id],
      ['duplicate_grant', [grant, grant], actor.id, actor.school_id],
      ['foreign_actor', [grant], outsider.id, actor.school_id],
      ['global_role', [grant], actor.id, null],
    ] as const) {
      await client.query(`SAVEPOINT ${name}`);
      await assert.rejects(call(`${prefix}_${name}`, grants, actorId, schoolId));
      await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
      assert.equal(Number((await client.query<{ count: string }>('SELECT count(*)::text AS count FROM roles WHERE code=$1', [`${prefix}_${name}`])).rows[0].count), 0);
    }
    await client.query(`CREATE FUNCTION mq_reject_role_create_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.entity_name='role' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await client.query(`CREATE TRIGGER mq_reject_role_create_audit BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_role_create_audit()`);
    await client.query('SAVEPOINT audit_fault');
    await assert.rejects(call(`${prefix}_FAULT`, [grant]));
    await client.query('ROLLBACK TO SAVEPOINT audit_fault');
    assert.equal(Number((await client.query<{ count: string }>('SELECT count(*)::text AS count FROM roles WHERE code=$1', [`${prefix}_FAULT`])).rows[0].count), 0);
    console.log('Role create RPC: role/grant/audit atomic; duplicate, tenant, scope and audit failure rollback passed');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
