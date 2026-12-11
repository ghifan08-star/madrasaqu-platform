/** Reusable browser/API principals in the known disposable PostgreSQL database only. */
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../src/utils/password.js';

const fixturePath = '/private/tmp/mq-release-operational-fixture.json';
const passwordPath = '/private/tmp/mq-release-operational-password';
const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Only the known disposable PostgreSQL test database is permitted');
}

type Principal = { label: string; schoolCode: string; username: string; userId: string; roleId: string; credentialId: string };
type Manifest = { tag: string; principals: Principal[] };
const client = new pg.Client({ connectionString: url.toString(), ssl: false });

async function rows<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await client.query(sql, params)).rows as T[];
}

async function create() {
  if (existsSync(fixturePath)) throw new Error(`Fixture already exists: ${fixturePath}`);
  if (existsSync(passwordPath)) throw new Error(`Password file already exists: ${passwordPath}`);
  const password = randomBytes(24).toString('base64url');
  const tag = randomUUID().slice(0, 8);
  const manifest: Manifest = { tag, principals: [] };
  const schools = await rows<{ id: string; school_code: string }>("SELECT id,school_code FROM schools WHERE school_code IN ('DPA','GWI') AND deleted_at IS NULL");
  if (schools.length !== 2) throw new Error('Expected two fictional seed tenants');
  const scopeIds = new Map((await rows<{id:string;code:string}>('SELECT id,code FROM data_scopes')).map(x => [x.code, x.id]));
  const permissions = await rows<{id:string;code:string}>('SELECT id,code FROM permissions');
  const userTypes = new Map((await rows<{id:string;code:string}>('SELECT id,code FROM user_types WHERE school_id IS NULL')).map(x => [x.code, x.id]));
  const grants: Record<string, string[]> = {
    branch_admin: permissions.map(p => p.code),
    director: ['classes.view','users.view','fees.read','exams.read','academic_sessions.view','locations.view'],
    teacher: ['classes.view','subjects.view','users.view','exams.read','exams.marks.read','attendance.students.read'],
    finance: ['fees.read','academic_sessions.view','locations.view'],
    staff: ['classes.view'],
    student: [],
    parent: [],
  };
  const specs = [
    ['admin','DPA','ADMIN',true], ['branch_admin','DPA','ADMIN',false],
    ['director','DPA','DIRECTOR',false], ['teacher','DPA','TEACHER',false],
    ['finance','DPA','STAFF',false], ['staff','DPA','STAFF',false],
    ['student','DPA','STUDENT',false], ['parent','DPA','PARENT',false],
    ['foreign_admin','GWI','ADMIN',true],
  ] as const;
  await client.query('BEGIN');
  try {
    for (const [label, schoolCode, type, schoolSuperAdmin] of specs) {
      const school = schools.find(x => x.school_code === schoolCode)!;
      const location = (await rows<{id:string}>('SELECT id FROM locations WHERE school_id=$1 AND deleted_at IS NULL ORDER BY location_code LIMIT 1', [school.id]))[0];
      if (!location || !userTypes.get(type)) throw new Error(`Missing seed location/type for ${label}`);
      const userId = randomUUID(), roleId = randomUUID(), credentialId = randomUUID();
      const username = `releaseqa_${label}_${tag}`;
      await client.query("INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,'Release QA','ACTIVE')",
        [userId,school.id,userTypes.get(type),username,`${username}@example.invalid`]);
      await client.query('INSERT INTO roles(id,school_id,code,name,is_system,is_active) VALUES($1,$2,$3,$4,false,true)',
        [roleId,school.id,`REL_${label}_${tag}`.toUpperCase(),`Release QA ${label}`]);
      await client.query('INSERT INTO user_roles(user_id,role_id,school_id) VALUES($1,$2,$3)',[userId,roleId,school.id]);
      await client.query('INSERT INTO user_location_access(user_id,location_id,school_id,is_primary) VALUES($1,$2,$3,true)',[userId,location.id,school.id]);
      await client.query(`INSERT INTO user_credentials(id,user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin)
        VALUES($1,$2,$3,$4,$5,$6,$7,'ACTIVE',$8)`, [credentialId,userId,school.id,location.id,schoolCode,username,hashPassword(password),schoolSuperAdmin]);
      for (const code of grants[label] || []) {
        const permission = permissions.find(p => p.code === code);
        if (!permission) throw new Error(`Permission absent: ${code}`);
        await client.query('INSERT INTO role_permissions(role_id,permission_id,data_scope_id,school_id) VALUES($1,$2,$3,$4)',
          [roleId,permission.id,scopeIds.get(label === 'branch_admin' ? 'ONE_LOCATION' : 'ALL_LOCATIONS'),school.id]);
      }
      manifest.principals.push({label,schoolCode,username,userId,roleId,credentialId});
    }
    await client.query('COMMIT');
    writeFileSync(fixturePath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    writeFileSync(passwordPath, password, { mode: 0o600 });
    console.log(`Created ${manifest.principals.length} fictional principals in disposable PostgreSQL; fixture ${fixturePath}`);
    console.log(manifest.principals.map(p => `${p.label}: ${p.schoolCode}/${p.username}`).join('\n'));
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}

async function cleanup() {
  const manifest = JSON.parse(readFileSync(fixturePath,'utf8')) as Manifest;
  if (!/^[0-9a-f]{8}$/.test(manifest.tag) || manifest.principals.length !== 9) throw new Error('Invalid fixture manifest');
  const users = manifest.principals.map(p => p.userId), roles = manifest.principals.map(p => p.roleId);
  await client.query('BEGIN');
  try {
    for (const [table,column,ids] of [
      ['audit_logs','user_id',users], ['user_credentials','user_id',users],
      ['role_permissions','role_id',roles], ['user_roles','user_id',users],
      ['user_location_access','user_id',users], ['roles','id',roles], ['users','id',users],
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE ${column} = ANY($1::uuid[])`,[ids]);
    }
    await client.query('COMMIT');
    unlinkSync(fixturePath);
    unlinkSync(passwordPath);
    console.log('Removed only the nine release QA principals from disposable PostgreSQL');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}

async function main() {
  await client.connect();
  try {
    if (process.argv[2] === 'create') await create();
    else if (process.argv[2] === 'cleanup') await cleanup();
    else throw new Error('Use create or cleanup');
  } finally { await client.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
