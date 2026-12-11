import assert from 'node:assert/strict';
import pg from 'pg';
import { configRepository } from '../src/repositories/config.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
async function main() {
  const school = (await pool.query<{ id: string; currency: string; locale: string }>('SELECT id,currency,locale FROM schools ORDER BY id LIMIT 1')).rows[0];
  assert.ok(school);
  const user = (await pool.query<{ id: string }>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id])).rows[0];
  assert.ok(user);
  const keys = ['currency_code', 'locale'];
  const original = (await pool.query<{ setting_key: string; setting_value: string; category: string; data_type: string }>(
    'SELECT setting_key,setting_value,category,data_type FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])', [school.id, keys])).rows;
  try {
    await configRepository.updateLocalizationAtomic(school.id, { currency: 'USD', locale: 'en-US' });
    const saved = (await pool.query<{ currency: string; locale: string }>('SELECT currency,locale FROM schools WHERE id=$1', [school.id])).rows[0];
    assert.equal(saved.currency, 'USD'); assert.equal(saved.locale, 'en-US');
    const structured = (await pool.query<{ setting_key: string; setting_value: string }>(
      'SELECT setting_key,setting_value FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])', [school.id, keys])).rows;
    assert.equal(structured.find(row => row.setting_key === 'currency_code')?.setting_value, 'USD');
    assert.equal(structured.find(row => row.setting_key === 'locale')?.setting_value, 'en-US');

    await pool.query(`CREATE OR REPLACE FUNCTION mq_reject_locale_test() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.setting_key='locale' THEN RAISE EXCEPTION 'fault injection'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER mq_reject_locale_test BEFORE INSERT OR UPDATE ON school_settings
      FOR EACH ROW EXECUTE FUNCTION mq_reject_locale_test()`);
    await assert.rejects(configRepository.updateLocalizationAtomic(school.id, { currency: 'IDR', locale: 'id-ID' }));
    const rolledBack = (await pool.query<{ currency: string; locale: string }>('SELECT currency,locale FROM schools WHERE id=$1', [school.id])).rows[0];
    assert.equal(rolledBack.currency, 'USD'); assert.equal(rolledBack.locale, 'en-US');
    await pool.query('DROP TRIGGER mq_reject_locale_test ON school_settings');
    await pool.query('DROP FUNCTION mq_reject_locale_test()');
    await pool.query(`CREATE OR REPLACE FUNCTION mq_reject_audit_test() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action='UPDATE_LOCALIZATION' THEN RAISE EXCEPTION 'audit fault injection'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER mq_reject_audit_test BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION mq_reject_audit_test()`);
    await assert.rejects(configRepository.updateLocalizationAtomic(school.id, { currency: 'IDR' }, { userId: user.id, oldValues: { currency: 'USD' } }));
    const auditRolledBack = (await pool.query<{ currency: string }>('SELECT currency FROM schools WHERE id=$1', [school.id])).rows[0];
    assert.equal(auditRolledBack.currency, 'USD');
    console.log('Localization: school and structured settings persist together; failure rolls both back');
  } finally {
    await pool.query('DROP TRIGGER IF EXISTS mq_reject_locale_test ON school_settings');
    await pool.query('DROP FUNCTION IF EXISTS mq_reject_locale_test()');
    await pool.query('DROP TRIGGER IF EXISTS mq_reject_audit_test ON audit_logs');
    await pool.query('DROP FUNCTION IF EXISTS mq_reject_audit_test()');
    await pool.query('UPDATE schools SET currency=$1,locale=$2 WHERE id=$3', [school.currency, school.locale, school.id]);
    await pool.query('DELETE FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])', [school.id, keys]);
    for (const setting of original) await pool.query(
      'INSERT INTO school_settings(school_id,setting_key,setting_value,category,data_type) VALUES($1,$2,$3,$4,$5)',
      [school.id, setting.setting_key, setting.setting_value, setting.category, setting.data_type]);
    await pool.end(); await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
