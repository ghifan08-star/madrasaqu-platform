import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_053_final') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const school = (await client.query<{ id: string }>('SELECT id FROM schools LIMIT 1')).rows[0];
    const actor = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 AND deleted_at IS NULL LIMIT 1', [school.id])).rows[0];
    const outsider = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id IS NOT NULL AND school_id<>$1 LIMIT 1', [school.id])).rows[0];
    const permissions = (await client.query<{ id: string }>("SELECT id FROM permissions WHERE code IN ('users.view','users.update') ORDER BY code")).rows;
    const scopes = (await client.query<{ id: string; code: string }>("SELECT id,code FROM data_scopes WHERE code IN ('ALL_LOCATIONS','ALL_SCHOOLS')")).rows;
    const localScope = scopes.find(row => row.code === 'ALL_LOCATIONS')!;
    const globalScope = scopes.find(row => row.code === 'ALL_SCHOOLS')!;
    assert.ok(school && actor && outsider && permissions.length === 2 && localScope && globalScope);
    const role = (await client.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [school.id, `MQ_ATOMIC_${randomUUID().slice(0, 8)}`, 'Role Uji Atomik'])).rows[0];
    const first = [{ permissionId: permissions[0].id, dataScopeId: localScope.id }];
    const second = [{ permissionId: permissions[1].id, dataScopeId: localScope.id }];
    await client.query('SELECT role_permissions_replace_atomic($1,$2,$3::jsonb)', [role.id, actor.id, JSON.stringify(first)]);
    assert.deepEqual((await client.query<{ permission_id: string }>('SELECT permission_id FROM role_permissions WHERE role_id=$1', [role.id])).rows.map(row => row.permission_id), [permissions[0].id]);
    const auditCount = Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND entity_name='role_rights'", [role.id])).rows[0].count);
    assert.equal(auditCount, 1);

    for (const [label, grants, userId] of [
      ['global', [{ permissionId: permissions[1].id, dataScopeId: globalScope.id }], actor.id],
      ['missing permission', [{ permissionId: randomUUID(), dataScopeId: localScope.id }], actor.id],
      ['foreign actor', second, outsider.id],
      ['duplicate', [first[0], first[0]], actor.id],
    ] as const) {
      await client.query(`SAVEPOINT ${label.replace(/\W/g, '_')}`);
      await assert.rejects(client.query('SELECT role_permissions_replace_atomic($1,$2,$3::jsonb)', [role.id, userId, JSON.stringify(grants)]));
      await client.query(`ROLLBACK TO SAVEPOINT ${label.replace(/\W/g, '_')}`);
      assert.deepEqual((await client.query<{ permission_id: string }>('SELECT permission_id FROM role_permissions WHERE role_id=$1', [role.id])).rows.map(row => row.permission_id), [permissions[0].id]);
    }

    await client.query(`CREATE FUNCTION mq_reject_role_audit_rpc() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.entity_name='role_rights' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await client.query(`CREATE TRIGGER mq_reject_role_audit_rpc BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_role_audit_rpc()`);
    await client.query('SAVEPOINT audit_failure');
    await assert.rejects(client.query('SELECT role_permissions_replace_atomic($1,$2,$3::jsonb)', [role.id, actor.id, JSON.stringify(second)]));
    await client.query('ROLLBACK TO SAVEPOINT audit_failure');
    assert.deepEqual((await client.query<{ permission_id: string }>('SELECT permission_id FROM role_permissions WHERE role_id=$1', [role.id])).rows.map(row => row.permission_id), [permissions[0].id]);
    assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND entity_name='role_rights'", [role.id])).rows[0].count), auditCount);
    console.log('Role grant RPC: replace, tenant/scope validation, and audit rollback passed');
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
