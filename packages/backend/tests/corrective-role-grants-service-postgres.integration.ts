import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { accessControlService } from '../src/services/access-control.service.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_054_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools LIMIT 1')).rows[0];
  const actor = (await pool.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 AND deleted_at IS NULL LIMIT 1', [school.id])).rows[0];
  const permission = (await pool.query<{ id: string }>("SELECT id FROM permissions WHERE code='users.view' LIMIT 1")).rows[0];
  const scope = (await pool.query<{ id: string }>("SELECT id FROM data_scopes WHERE code='ALL_LOCATIONS' LIMIT 1")).rows[0];
  assert.ok(school && actor && permission && scope);
  const role = (await pool.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
    [school.id, `MQ_SVC_${randomUUID().slice(0, 8)}`, 'Role Service Uji'])).rows[0];
  const context = { user_id: actor.id, school_id: school.id, is_super_admin: false, is_school_super_admin: true,
    permissions: [] } as any;
  try {
    const result = await accessControlService.setRolePermissionsBulk(role.id, [{ permissionId: permission.id, dataScopeId: scope.id }], context);
    assert.ok(result.permissions?.some(item => item.id === permission.id));
    assert.equal(Number((await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM role_permissions WHERE role_id=$1', [role.id])).rows[0].count), 1);
    await assert.rejects(accessControlService.setRolePermissionsBulk(role.id, [
      { permissionId: permission.id, dataScopeId: scope.id }, { permissionId: permission.id, dataScopeId: scope.id },
    ], context));
    assert.equal(Number((await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM role_permissions WHERE role_id=$1', [role.id])).rows[0].count), 1);
    assert.equal(Number((await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='UPDATE_ROLE_PERMISSIONS'", [role.id])).rows[0].count), 1);
    console.log('Role grant service: PG write/readback and duplicate failure preserve prior grant and audit');
  } finally {
    await pool.query("DELETE FROM audit_logs WHERE record_id=$1 AND action='UPDATE_ROLE_PERMISSIONS'", [role.id]);
    await pool.query('DELETE FROM roles WHERE id=$1', [role.id]);
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
