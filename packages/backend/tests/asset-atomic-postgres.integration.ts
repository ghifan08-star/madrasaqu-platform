import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';

const db = getDatabaseClient() as PostgresDatabaseClient;
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || !(db instanceof PostgresDatabaseClient)) throw new Error('Isolated PostgreSQL required');
after(async () => { await db.close(); });

test('asset lifecycle RPC keeps history and master together with tenant/branch and concurrent guards', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const foreign = (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!;
  const locationRows = (await db.queryOne<any>('SELECT array_agg(id) AS ids FROM (SELECT id FROM locations WHERE school_id=$1 LIMIT 2) available', [school.id]))!;
  const locations = (locationRows.ids as string[]).map(id => ({ id }));
  const foreignLocation = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [foreign.id]))!;
  assert.equal(locations.length, 2);
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const category = randomUUID(), asset = randomUUID();
  const run = (action: string, id: string, payload: unknown, schoolId = school.id) => db.queryOne<any>(
    'SELECT asset_lifecycle_atomic($1,$2,$3,$4::jsonb) AS result', [action, schoolId, id, JSON.stringify(payload)]);
  const assertUpdateRollback = async (operation: () => Promise<unknown>) => {
    await db.query(`CREATE FUNCTION asset_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected asset update failure'; END $$`);
    await db.query('CREATE TRIGGER asset_test_fail BEFORE UPDATE ON assets FOR EACH ROW EXECUTE FUNCTION asset_test_failure()');
    try { await assert.rejects(operation()); }
    finally {
      await db.query('DROP TRIGGER asset_test_fail ON assets');
      await db.query('DROP FUNCTION asset_test_failure()');
    }
  };
  await db.query('INSERT INTO asset_categories(id,school_id,code,name) VALUES($1,$2,$3,$4)', [category, school.id, category, 'Fixture']);
  const fixture = { id: asset, school_id: school.id, asset_code: asset, asset_name: 'Fixture',
    category_id: category, current_location_id: locations[0].id, purchase_price: 0,
    condition: 'NEW', status: 'AVAILABLE', created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  await assert.rejects(db.queryOne<any>('SELECT asset_create_atomic($1,$2::jsonb)', [foreign.id, JSON.stringify(fixture)]));
  await db.queryOne<any>('SELECT asset_create_atomic($1,$2::jsonb)', [school.id, JSON.stringify(fixture)]);
  try {
    await assert.rejects(run('TRANSFER', asset, { to_location_id: locations[1].id }, foreign.id));
    await assert.rejects(run('TRANSFER', asset, { to_location_id: foreignLocation.id }));
    await assertUpdateRollback(() => run('TRANSFER', asset, { to_location_id: locations[1].id, moved_by: actor.id, reason: 'Fixture' }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM asset_movements WHERE asset_id=$1', [asset]))!.n, '0');
    const moved = await run('TRANSFER', asset, { to_location_id: locations[1].id, moved_by: actor.id, reason: 'Fixture' });
    assert.equal(moved.result.to_location_id, locations[1].id);
    const edited = await run('EDIT', asset, { current_location_id: locations[0].id, asset_name: 'Edited fixture', updated_by: actor.id });
    assert.equal(edited.result.asset_name, 'Edited fixture');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM asset_movements WHERE asset_id=$1', [asset]))!.n, '2');
    await assertUpdateRollback(() => run('ASSIGN', asset, { assigned_to_user_id: actor.id, assigned_by: actor.id }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM asset_assignments WHERE asset_id=$1', [asset]))!.n, '0');
    const assignment = await run('ASSIGN', asset, { assigned_to_user_id: actor.id, assigned_by: actor.id });
    const race = await Promise.allSettled([
      run('ASSIGN', asset, { assigned_to_user_id: actor.id, assigned_by: actor.id }),
      run('ASSIGN', asset, { assigned_to_user_id: actor.id, assigned_by: actor.id }),
    ]);
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 0);
    await assertUpdateRollback(() => run('RETURN', assignment.result.id, { condition_at_return: 'GOOD', returned_by: actor.id }));
    assert.equal((await db.queryOne<any>('SELECT is_active FROM asset_assignments WHERE id=$1', [assignment.result.id]))!.is_active, true);
    await run('RETURN', assignment.result.id, { condition_at_return: 'GOOD', returned_by: actor.id });
    assert.equal((await db.queryOne<any>('SELECT status FROM assets WHERE id=$1', [asset]))!.status, 'AVAILABLE');
    await assertUpdateRollback(() => run('MAINTAIN_START', asset, { maintenance_type: 'REPAIR', issue_description: 'Fixture', created_by: actor.id }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM asset_maintenance WHERE asset_id=$1', [asset]))!.n, '0');
    const maintenance = await run('MAINTAIN_START', asset, { maintenance_type: 'REPAIR', issue_description: 'Fixture', created_by: actor.id });
    assert.equal((await db.queryOne<any>('SELECT status FROM assets WHERE id=$1', [asset]))!.status, 'UNDER_MAINTENANCE');
    await assertUpdateRollback(() => run('MAINTAIN_COMPLETE', maintenance.result.id, { work_performed: 'Done', updated_by: actor.id }));
    assert.equal((await db.queryOne<any>('SELECT status FROM asset_maintenance WHERE id=$1', [maintenance.result.id]))!.status, 'IN_PROGRESS');
    await run('MAINTAIN_COMPLETE', maintenance.result.id, { work_performed: 'Done', updated_by: actor.id });
    assert.equal((await db.queryOne<any>('SELECT status FROM assets WHERE id=$1', [asset]))!.status, 'AVAILABLE');
    await assertUpdateRollback(() => run('DISPOSE', asset, { disposal_reason: 'Fixture', disposal_method: 'OTHER', created_by: actor.id }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM asset_disposals WHERE asset_id=$1', [asset]))!.n, '0');
    await run('DISPOSE', asset, { disposal_reason: 'Fixture', disposal_method: 'OTHER', created_by: actor.id });
    assert.equal((await db.queryOne<any>('SELECT status FROM assets WHERE id=$1', [asset]))!.status, 'DISPOSED');
    await assert.rejects(run('DISPOSE', asset, { disposal_reason: 'Fixture', disposal_method: 'OTHER' }));
    await run('DELETE', asset, { deleted_by: actor.id });
    assert.ok((await db.queryOne<any>('SELECT deleted_at FROM assets WHERE id=$1', [asset]))!.deleted_at);
  } finally {
    await db.query('DROP TRIGGER IF EXISTS asset_test_fail ON assets');
    await db.query('DROP FUNCTION IF EXISTS asset_test_failure()');
    await db.query('DELETE FROM asset_disposals WHERE asset_id=$1', [asset]);
    await db.query('DELETE FROM asset_maintenance WHERE asset_id=$1', [asset]);
    await db.query('DELETE FROM asset_movements WHERE asset_id=$1', [asset]);
    await db.query('DELETE FROM asset_assignments WHERE asset_id=$1', [asset]);
    await db.query('DELETE FROM assets WHERE id=$1', [asset]);
    await db.query('DELETE FROM asset_categories WHERE id=$1', [category]);
  }
});
