import assert from 'node:assert/strict';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
async function main() {
const client = await pool.connect();
try {
  const school = (await client.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  const actor = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id])).rows[0];
  const outsider = (await client.query<{ id: string }>('SELECT id FROM users WHERE school_id IS NOT NULL AND school_id<>$1 LIMIT 1', [school.id])).rows[0];
  assert.ok(school && actor && outsider);
  await client.query('BEGIN');
  const auditBefore = Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND action='UPDATE_LOCALIZATION'", [school.id])).rows[0].count);
  await client.query('SELECT school_update_localization_atomic($1,$2,$3::jsonb)', [school.id, actor.id, JSON.stringify({ currency: 'USD', locale: 'en-US' })]);
  const schoolAfter = (await client.query<{ currency: string; locale: string }>('SELECT currency,locale FROM schools WHERE id=$1', [school.id])).rows[0];
  assert.equal(schoolAfter.currency, 'USD'); assert.equal(schoolAfter.locale, 'en-US');
  const settings = (await client.query<{ setting_key: string; setting_value: string }>(
    "SELECT setting_key,setting_value FROM school_settings WHERE school_id=$1 AND setting_key IN ('currency_code','locale')", [school.id])).rows;
  assert.equal(settings.find(row => row.setting_key === 'currency_code')?.setting_value, 'USD');
  assert.equal(settings.find(row => row.setting_key === 'locale')?.setting_value, 'en-US');
  assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND action='UPDATE_LOCALIZATION'", [school.id])).rows[0].count), auditBefore + 1);

  await client.query('SAVEPOINT before_negative');
  await assert.rejects(client.query('SELECT school_update_localization_atomic($1,$2,$3::jsonb)', [school.id, outsider.id, '{"currency":"IDR"}']));
  await client.query('ROLLBACK TO SAVEPOINT before_negative');
  assert.equal((await client.query<{ currency: string }>('SELECT currency FROM schools WHERE id=$1', [school.id])).rows[0].currency, 'USD');
  await client.query('SAVEPOINT before_invalid');
  await assert.rejects(client.query('SELECT school_update_localization_atomic($1,$2,$3::jsonb)', [school.id, actor.id, '{"unsupported":"x"}']));
  await client.query('ROLLBACK TO SAVEPOINT before_invalid');
  assert.equal((await client.query<{ currency: string }>('SELECT currency FROM schools WHERE id=$1', [school.id])).rows[0].currency, 'USD');
  await client.query(`CREATE FUNCTION mq_reject_localization_audit_rpc() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action='UPDATE_LOCALIZATION' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
  await client.query(`CREATE TRIGGER mq_reject_localization_audit_rpc BEFORE INSERT ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION mq_reject_localization_audit_rpc()`);
  await client.query('SAVEPOINT before_audit_fault');
  await assert.rejects(client.query('SELECT school_update_localization_atomic($1,$2,$3::jsonb)', [school.id, actor.id, '{"currency":"IDR"}']));
  await client.query('ROLLBACK TO SAVEPOINT before_audit_fault');
  assert.equal((await client.query<{ currency: string }>('SELECT currency FROM schools WHERE id=$1', [school.id])).rows[0].currency, 'USD');
  assert.equal((await client.query<{ setting_value: string }>("SELECT setting_value FROM school_settings WHERE school_id=$1 AND setting_key='currency_code'", [school.id])).rows[0].setting_value, 'USD');
  assert.equal(Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE school_id=$1 AND action='UPDATE_LOCALIZATION'", [school.id])).rows[0].count), auditBefore + 1);
  console.log('Localization RPC: school/settings/audit atomic and rollback; outsider and unsupported field rejected');
} finally {
  await client.query('ROLLBACK');
  client.release(); await pool.end();
}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
