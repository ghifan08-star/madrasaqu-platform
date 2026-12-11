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
  const school = (await pool.query<{ id: string }>(
    'SELECT school_id AS id FROM locations WHERE deleted_at IS NULL GROUP BY school_id HAVING count(*)>=2 LIMIT 1'
  )).rows[0];
  const actor = (await pool.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 AND deleted_at IS NULL LIMIT 1', [school.id])).rows[0];
  const type = (await pool.query<{ id: string }>("SELECT id FROM user_types WHERE code='STAFF' LIMIT 1")).rows[0];
  const locations = (await pool.query<{ id: string }>('SELECT id FROM locations WHERE school_id=$1 AND deleted_at IS NULL ORDER BY id LIMIT 2', [school.id])).rows;
  const foreign = (await pool.query<{ id: string }>('SELECT id FROM locations WHERE school_id<>$1 LIMIT 1', [school.id])).rows[0];
  assert.ok(school && actor && type && locations.length === 2 && foreign);
  const targetId = randomUUID();
  const suffix = targetId.slice(0, 8);
  try {
    await pool.query("INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,'Penguji','ACTIVE')",
      [targetId, school.id, type.id, `mq_loc_${suffix}`, `${suffix}@example.invalid`]);
    const context = { user_id: actor.id, school_id: school.id, is_super_admin: false, is_school_super_admin: true,
      permissions: [] } as any;
    const assigned = async () => (await pool.query<{ location_id: string; is_primary: boolean }>('SELECT location_id,is_primary FROM user_location_access WHERE user_id=$1 ORDER BY is_primary DESC', [targetId])).rows;
    await accessControlService.updateUserLocationAccess(targetId, [locations[0].id], school.id, context);
    assert.deepEqual(await assigned(), [{ location_id: locations[0].id, is_primary: true }]);
    await assert.rejects(accessControlService.updateUserLocationAccess(targetId, [locations[1].id, foreign.id], school.id, context));
    assert.deepEqual(await assigned(), [{ location_id: locations[0].id, is_primary: true }]);
    await accessControlService.updateUserLocationAccess(targetId, [locations[1].id, locations[0].id], school.id, context);
    assert.deepEqual((await assigned()).map(row => row.location_id), [locations[1].id, locations[0].id]);
    assert.equal((await assigned())[0].is_primary, true);
    assert.equal(Number((await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND action='UPDATE_LOCATION_ACCESS'", [targetId])).rows[0].count), 2);
    console.log('Location access service: PG write/readback, tenant rejection, and primary ordering passed');
  } finally {
    await pool.query("DELETE FROM audit_logs WHERE record_id=$1 AND action='UPDATE_LOCATION_ACCESS'", [targetId]);
    await pool.query('DELETE FROM users WHERE id=$1', [targetId]);
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
