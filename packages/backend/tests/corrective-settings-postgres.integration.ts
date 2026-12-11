import assert from 'node:assert/strict';
import pg from 'pg';
import { configRepository } from '../src/repositories/config.repository.js';
import { academicService } from '../src/services/academic.service.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}

const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const keys = ['academic_session_start_month', 'academic_session_end_month'];
async function main() {
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  assert.ok(school);
  const original = (await pool.query<{ setting_key: string; setting_value: string; category: string; data_type: string }>(
    'SELECT setting_key,setting_value,category,data_type FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])',
    [school.id, keys]
  )).rows;
  try {
    await configRepository.setAcademicSessionMonths(school.id, 7, 6);
    const config = await academicService.getAcademicSessionSettings(school.id);
    assert.equal(config.start_month, 7);
    assert.equal(config.end_month, 6);
    const readback = (await pool.query('SELECT setting_key,setting_value FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])', [school.id, keys])).rows;
    assert.deepEqual(readback.map(row => row.setting_value).sort(), ['6', '7']);

    await pool.query(`CREATE OR REPLACE FUNCTION mq_reject_end_month_test() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.setting_key='academic_session_end_month' THEN RAISE EXCEPTION 'fault injection'; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER mq_reject_end_month_test BEFORE INSERT OR UPDATE ON school_settings
      FOR EACH ROW EXECUTE FUNCTION mq_reject_end_month_test()`);
    await assert.rejects(configRepository.setAcademicSessionMonths(school.id, 8, 7));
    const afterFailure = await academicService.getAcademicSessionSettings(school.id);
    assert.equal(afterFailure.start_month, 7);
    assert.equal(afterFailure.end_month, 6);
    console.log('Academic session settings: PostgreSQL readback and rollback verified');
  } finally {
    await pool.query('DROP TRIGGER IF EXISTS mq_reject_end_month_test ON school_settings');
    await pool.query('DROP FUNCTION IF EXISTS mq_reject_end_month_test()');
    await pool.query('DELETE FROM school_settings WHERE school_id=$1 AND setting_key=ANY($2::text[])', [school.id, keys]);
    for (const setting of original) {
      await pool.query('INSERT INTO school_settings(school_id,setting_key,setting_value,category,data_type) VALUES($1,$2,$3,$4,$5)',
        [school.id, setting.setting_key, setting.setting_value, setting.category, setting.data_type]);
    }
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
