// Generates disposable, fictional accounts only in the isolated Program 06 database.
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { hashPassword } from '../src/utils/password.js';

async function main() {
const url = new URL(process.env.DATABASE_URL || '');
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/madrasaqu_06_test') throw new Error('Refusing non-isolated database');
const db = getDatabaseClient();
if (!(db instanceof PostgresDatabaseClient)) throw new Error('PostgreSQL required');
const password = randomBytes(18).toString('base64url');
const school = await db.insert<{ id: string }>('schools', { school_code: `QA06${Date.now().toString(36).toUpperCase()}`, school_name: 'Sekolah Fiktif QA Program 06', email: 'qa06@example.invalid', country: 'Indonesia', timezone: 'Asia/Jakarta', currency: 'IDR' });
const location = await db.insert<{ id: string; school_id_code: string }>('locations', { school_id: school.id, location_code: 'PUSAT', location_name: 'Cabang Pusat Fiktif', school_id_code: 'QA06-LOCAL', status: 'ACTIVE' });
const identities: Array<[string, string, string, boolean]> = [
  ['platform', 'SUPER_ADMIN', 'SUPER_ADMIN', true],
  ['school_admin', 'ADMIN', 'SCHOOL_ADMIN', false],
  ['branch_admin', 'ADMIN', 'BRANCH_ADMIN', false],
  ['director', 'DIRECTOR', 'SCHOOL_DIRECTOR', false],
  ['teacher', 'TEACHER', 'TEACHER', false],
  ['staff', 'STAFF', 'STAFF', false],
  ['student', 'STUDENT', 'STUDENT', false],
  ['parent', 'PARENT', 'PARENT', false],
];
for (const [label, typeCode, roleCode, global] of identities) {
  const userType = await db.queryOne<{ id: string }>('SELECT id FROM user_types WHERE code = $1 AND school_id IS NULL LIMIT 1', [typeCode]);
  const role = await db.queryOne<{ id: string }>('SELECT id FROM roles WHERE code = $1 AND school_id IS NULL LIMIT 1', [roleCode]);
  if (!userType || !role) throw new Error(`Missing seed type or role for ${label}`);
  const username = `qa06.${label}`;
  const user = await db.insert<{ id: string }>('users', { school_id: global ? null : school.id, user_type_id: userType.id, username, email: `${label}@qa06.example.invalid`, first_name: 'QA', last_name: label, status: 'ACTIVE' });
  await db.insert('user_credentials', { user_id: user.id, school_id: school.id, location_id: location.id, school_id_code: 'QA06-LOCAL', username, password_hash: hashPassword(password), login_status: 'ACTIVE', is_super_admin: global });
  await db.insert('user_roles', { user_id: user.id, role_id: role.id, school_id: global ? null : school.id });
  if (!global) await db.insert('user_location_access', { user_id: user.id, school_id: school.id, location_id: location.id, is_primary: true });
}
writeFileSync('/private/tmp/madrasaqu-pg06/qa-password', password, { mode: 0o600 });
writeFileSync('/private/tmp/madrasaqu-pg06/qa-school-id', school.id, { mode: 0o600 });
await db.close();
process.stdout.write('Created eight fictional QA accounts in isolated PostgreSQL.\n');
}
main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
