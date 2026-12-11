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
  const actor = (await pool.query<{ id: string; school_id: string }>('SELECT id,school_id FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL LIMIT 1')).rows[0];
  const type = (await pool.query<{ id: string }>("SELECT id FROM user_types WHERE code='STAFF' LIMIT 1")).rows[0];
  assert.ok(actor && type);
  const targetId = randomUUID();
  const roles: string[] = [];
  const suffix = targetId.slice(0, 8);
  try {
    await pool.query("INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,'Penguji','ACTIVE')",
      [targetId, actor.school_id, type.id, `mq_roles_${suffix}`, `${suffix}@example.invalid`]);
    for (const label of ['A', 'B']) {
      const role = (await pool.query<{ id: string }>('INSERT INTO roles(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
        [actor.school_id, `MQ_ROLE_${suffix}_${label}`, `Role ${label}`])).rows[0];
      roles.push(role.id);
    }
    const context = { user_id: actor.id, school_id: actor.school_id, is_super_admin: false, is_school_super_admin: true,
      permissions: [] } as any;
    const assigned = async () => (await pool.query<{ role_id: string }>('SELECT role_id FROM user_roles WHERE user_id=$1', [targetId])).rows.map(row => row.role_id);
    await accessControlService.updateUserRoles(targetId, [roles[0]], actor.school_id, context);
    assert.deepEqual(await assigned(), [roles[0]]);
    await assert.rejects(accessControlService.updateUserRoles(targetId, [roles[1], roles[1]], actor.school_id, context));
    assert.deepEqual(await assigned(), [roles[0]]);
    await accessControlService.updateUserRoles(targetId, [roles[1]], actor.school_id, context);
    assert.deepEqual(await assigned(), [roles[1]]);
    assert.equal(Number((await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='ASSIGN_USER_ROLES'", [targetId])).rows[0].count), 2);
    console.log('User role service: PG replacement/readback and failed duplicate preserve previous roles');
  } finally {
    await pool.query("DELETE FROM audit_logs WHERE record_id=$1 AND action='ASSIGN_USER_ROLES'", [targetId]);
    await pool.query('DELETE FROM users WHERE id=$1', [targetId]);
    if (roles.length) await pool.query('DELETE FROM roles WHERE id=ANY($1::uuid[])', [roles]);
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
