import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { accessControlService } from '../src/services/access-control.service.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_056_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const actor = (await pool.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL LIMIT 1')).rows[0];
  const permission = (await pool.query<{ id: string }>("SELECT id FROM permissions WHERE code='users.view' LIMIT 1")).rows[0];
  const scope = (await pool.query<{ id: string }>("SELECT id FROM data_scopes WHERE code='ALL_LOCATIONS' LIMIT 1")).rows[0];
  assert.ok(actor && permission && scope);
  const context = { user_id: actor.id, school_id: actor.school_id, is_super_admin: false, is_school_super_admin: true,
    permissions: [] } as any;
  const code = `MQ_CREATE_${randomUUID().slice(0, 8).toUpperCase()}`;
  const invalidCode = `MQ_FAIL_${randomUUID().slice(0, 8).toUpperCase()}`;
  let roleId: string | undefined;
  try {
    const created = await accessControlService.createRole({ code, name: 'Role Service Uji', permissions: [
      { permissionId: permission.id, dataScopeId: scope.id },
    ] }, context);
    roleId = created.id;
    assert.ok(created.permissions?.some(grant => grant.id === permission.id));
    assert.equal(Number((await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM role_permissions WHERE role_id=$1', [roleId])).rows[0].count), 1);
    assert.equal(Number((await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='CREATE' AND entity_name='role'", [roleId])).rows[0].count), 1);
    await assert.rejects(accessControlService.createRole({ code: invalidCode, name: 'Role Gagal', permissions: [
      { permissionId: permission.id, dataScopeId: scope.id }, { permissionId: permission.id, dataScopeId: scope.id },
    ] }, context));
    assert.equal(Number((await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM roles WHERE code=$1', [invalidCode])).rows[0].count), 0);
    console.log('Role create service: PG role/grant/audit readback and failed initial grants leave no role');
  } finally {
    if (roleId) {
      await pool.query("DELETE FROM audit_logs WHERE record_id=$1 AND entity_name='role'", [roleId]);
      await pool.query('DELETE FROM roles WHERE id=$1', [roleId]);
    }
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
