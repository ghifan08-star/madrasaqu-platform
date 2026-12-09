import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { writeFileSync, chmodSync } from 'node:fs';
import { hashPassword } from '../src/utils/password.js';
const url = process.env.MADRASAQU_04C_DB_URL || '';
const target = new URL(url);
if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' || target.port !== '55432' || target.pathname !== '/madrasaqu_04b_test') throw new Error('Only isolated local QA database allowed');
const client = new pg.Client({ connectionString: url });
async function main(){
await client.connect();
try {
  const actor = await client.query("SELECT u.id,u.school_id,l.id AS location_id FROM users u JOIN locations l ON l.school_id=u.school_id WHERE u.id='a2000000-0000-0000-0000-000000000001' ORDER BY coalesce(l.school_id_code='QA-04C-LOCAL',false) DESC,l.id LIMIT 1");
  if (!actor.rows.length) throw new Error('Local fixture missing');
  const { id, school_id, location_id } = actor.rows[0];
  const password = randomBytes(24).toString('base64url');
  await client.query('BEGIN');
  await client.query("UPDATE locations SET school_id_code='QA-04C-LOCAL' WHERE id=$1", [location_id]);
  await client.query("INSERT INTO user_credentials(user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin) VALUES($1,$2,$3,'QA-04C-LOCAL','rajesh.sharma',$4,'ACTIVE',false) ON CONFLICT(school_id_code,username) DO UPDATE SET password_hash=excluded.password_hash,failed_login_attempts=0,locked_until=NULL", [id,school_id,location_id,hashPassword(password)]);
  const teacherPassword = randomBytes(24).toString('base64url');
  await client.query("INSERT INTO user_credentials(user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin) VALUES('a2000000-0000-0000-0000-000000000003',$1,$2,'QA-04C-LOCAL','vikram.verma',$3,'ACTIVE',false) ON CONFLICT(school_id_code,username) DO UPDATE SET password_hash=excluded.password_hash,failed_login_attempts=0,locked_until=NULL", [school_id,location_id,hashPassword(teacherPassword)]);
  const other = await client.query("SELECT u.id,u.school_id,l.id AS location_id FROM users u JOIN locations l ON l.school_id=u.school_id WHERE u.id='b2000000-0000-0000-0000-000000000001' ORDER BY coalesce(l.school_id_code='QA-04C-TENANT-B',false) DESC,l.id LIMIT 1");
  if (!other.rows.length) throw new Error('Second local tenant fixture missing');
  const otherPassword = randomBytes(24).toString('base64url');
  await client.query("UPDATE locations SET school_id_code='QA-04C-TENANT-B' WHERE id=$1", [other.rows[0].location_id]);
  await client.query("INSERT INTO user_credentials(user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin) VALUES($1,$2,$3,'QA-04C-TENANT-B','anita.desai',$4,'ACTIVE',false) ON CONFLICT(school_id_code,username) DO UPDATE SET password_hash=excluded.password_hash,failed_login_attempts=0,locked_until=NULL", [other.rows[0].id,other.rows[0].school_id,other.rows[0].location_id,hashPassword(otherPassword)]);
  await client.query('COMMIT');
  writeFileSync('/private/tmp/madrasaqu-04c-qa-password',password,{mode:0o600});chmodSync('/private/tmp/madrasaqu-04c-qa-password',0o600);
  writeFileSync('/private/tmp/madrasaqu-04c-teacher-password',teacherPassword,{mode:0o600});chmodSync('/private/tmp/madrasaqu-04c-teacher-password',0o600);
  writeFileSync('/private/tmp/madrasaqu-04c-tenant-b-password',otherPassword,{mode:0o600});chmodSync('/private/tmp/madrasaqu-04c-tenant-b-password',0o600);
  console.log('Local operational QA credential prepared without displaying password.');
} catch(error){await client.query('ROLLBACK');throw error;} finally {await client.end();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
