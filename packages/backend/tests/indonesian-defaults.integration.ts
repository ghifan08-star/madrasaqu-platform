import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || 'postgres://invalid/');
if (process.env.MADRASAQU_UAT_PG_TEST !== '1' || url.hostname !== '127.0.0.1' || url.port !== '55435' || url.pathname !== '/madrasaqu_uat_handover_46') {
  throw new Error('Refusing non-isolated PostgreSQL target');
}

const client = new pg.Client({ connectionString: url.toString(), ssl: false });
after(async () => { await client.end(); });

test('migration 047 changes only defaults and preserves historical school rows', async () => {
  await client.connect();
  const migrations = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM _schema_migrations WHERE name = '047_indonesian_new_record_defaults.sql'");
  assert.equal(migrations.rows[0]?.count, '1');

  const old = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM schools WHERE country = 'India' AND timezone = 'Asia/Kolkata' AND currency = 'INR'");
  assert.ok(Number(old.rows[0]?.count) >= 2);

  const defaults = await client.query<{ table_name: string; column_name: string; column_default: string }>(`
    SELECT table_name, column_name, column_default FROM information_schema.columns
    WHERE (table_name = 'schools' AND column_name IN ('country', 'timezone', 'currency', 'currency_symbol', 'decimal_places', 'time_format', 'locale'))
       OR (table_name IN ('student_profiles', 'admission_applications') AND column_name = 'nationality')
  `);
  const values = new Map(defaults.rows.map(row => [`${row.table_name}.${row.column_name}`, row.column_default]));
  for (const [column, expected] of Object.entries({
    'schools.country': 'Indonesia', 'schools.timezone': 'Asia/Jakarta', 'schools.currency': 'IDR',
    'schools.currency_symbol': 'Rp ', 'schools.decimal_places': '0', 'schools.time_format': '24h',
    'schools.locale': 'id-ID', 'student_profiles.nationality': 'Indonesia',
    'admission_applications.nationality': 'Indonesia',
  })) assert.ok(values.get(column)?.includes(expected), `${column} default`);

  const granted = await client.query<{ count: string }>(`
    SELECT count(*)::text AS count FROM role_permissions rp
    JOIN permissions p ON p.id = rp.permission_id JOIN roles r ON r.id = rp.role_id
    WHERE r.school_id IS NULL AND (p.code = 'users.manage_login' OR p.code LIKE 'library.%')
  `);
  assert.equal(granted.rows[0]?.count, '0');
});

test('new schools use Indonesian defaults while foreign values remain possible', async () => {
  await client.query('BEGIN');
  try {
    const local = await client.query<{ country: string; timezone: string; currency: string; currency_symbol: string; decimal_places: number; locale: string }>(`
      INSERT INTO schools (school_code, school_name, email)
      VALUES ('UAT-LOCAL-047', 'Sekolah UAT Lokal', 'uat-local@example.invalid')
      RETURNING country, timezone, currency, currency_symbol, decimal_places, locale
    `);
    assert.deepEqual(local.rows[0], {
      country: 'Indonesia', timezone: 'Asia/Jakarta', currency: 'IDR',
      currency_symbol: 'Rp ', decimal_places: 0, locale: 'id-ID',
    });
    const foreign = await client.query<{ country: string; timezone: string; currency: string }>(`
      INSERT INTO schools (school_code, school_name, email, country, timezone, currency)
      VALUES ('UAT-FOREIGN-047', 'Foreign UAT School', 'uat-foreign@example.invalid', 'India', 'Asia/Kolkata', 'INR')
      RETURNING country, timezone, currency
    `);
    assert.deepEqual(foreign.rows[0], { country: 'India', timezone: 'Asia/Kolkata', currency: 'INR' });
  } finally {
    await client.query('ROLLBACK');
  }
});

test('student nationality defaults to Indonesia and accepts a foreign nationality', async () => {
  await client.query('BEGIN');
  try {
    const users = await client.query<{ id: string; school_id: string }>(`
      SELECT u.id, u.school_id FROM users u
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      WHERE u.school_id IS NOT NULL AND sp.id IS NULL ORDER BY u.id LIMIT 2
    `);
    assert.equal(users.rows.length, 2);
    const local = await client.query<{ nationality: string }>(`
      INSERT INTO student_profiles (user_id, school_id, admission_number)
      VALUES ($1, $2, 'UAT-NATIONALITY-LOCAL-047') RETURNING nationality
    `, [users.rows[0].id, users.rows[0].school_id]);
    assert.equal(local.rows[0]?.nationality, 'Indonesia');
    const foreign = await client.query<{ nationality: string }>(`
      INSERT INTO student_profiles (user_id, school_id, admission_number, nationality)
      VALUES ($1, $2, 'UAT-NATIONALITY-FOREIGN-047', 'Malaysia') RETURNING nationality
    `, [users.rows[1].id, users.rows[1].school_id]);
    assert.equal(foreign.rows[0]?.nationality, 'Malaysia');
  } finally {
    await client.query('ROLLBACK');
  }
});
