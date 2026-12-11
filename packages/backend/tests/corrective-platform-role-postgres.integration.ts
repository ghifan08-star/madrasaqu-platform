import assert from 'node:assert/strict';
import pg from 'pg';
import { accessControlRepository } from '../src/repositories/access-control.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_053_final') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

async function main() {
  const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
  const platformRole = (await pool.query<{ id: string }>("SELECT id FROM roles WHERE code='SUPER_ADMIN' AND school_id IS NULL LIMIT 1")).rows[0];
  const user = (await pool.query<{ id: string; school_id: string }>(
    `SELECT u.id,u.school_id FROM users u WHERE u.school_id IS NOT NULL AND u.deleted_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id AND ur.role_id=$1) LIMIT 1`, [platformRole.id]
  )).rows[0];
  assert.ok(platformRole && user);
  let historicalId: string | undefined;
  try {
    await assert.rejects(accessControlRepository.assignRoleToUser(user.id, platformRole.id, user.school_id, user.id), /Platform-wide role/);
    historicalId = (await pool.query<{ id: string }>(
      'INSERT INTO user_roles(user_id,role_id,school_id) VALUES($1,$2,$3) RETURNING id', [user.id, platformRole.id, user.school_id]
    )).rows[0].id;
    assert.ok(!(await accessControlRepository.getUserRoles(user.id)).some(role => role.id === platformRole.id));
    assert.ok(!(await accessControlRepository.getUserEffectivePermissions(user.id)).some(permission => permission.scope_code === 'ALL_SCHOOLS'));
    console.log('Platform role: school account assignment denied; historical grant ignored in PG readback');
  } finally {
    if (historicalId) await pool.query('DELETE FROM user_roles WHERE id=$1', [historicalId]);
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
