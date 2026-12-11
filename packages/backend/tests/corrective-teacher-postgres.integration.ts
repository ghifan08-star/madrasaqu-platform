import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/password.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_audit') {
  throw new Error('Hanya database PostgreSQL audit disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const created: Record<string, string[]> = { teacher_subject_assignments: [], student_academic_enrollments: [],
  subjects: [], sections: [], classes: [], academic_sessions: [], student_profiles: [], user_credentials: [], roles: [], users: [] };
const q = async <T=any>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const one = async <T=any>(sql: string, params: unknown[] = []) => { const row = (await q<T>(sql, params))[0]; assert.ok(row); return row; };
const insert = async (table: string, sql: string, params: unknown[] = []) => {
  const row = await one<{ id: string }>(sql, params); created[table].push(row.id); return row.id;
};

async function main() {
  let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
  let teacherIdForCleanup = '';
  let roleIdForCleanup = '';
  try {
    const schools = await q<{ id: string; school_code: string }>('SELECT id,school_code FROM schools ORDER BY id LIMIT 2');
    assert.equal(schools.length, 2);
    const branches = await q<{ id: string; school_id: string }>('SELECT id,school_id FROM locations ORDER BY id');
    const school = schools.find(row => branches.filter(branch => branch.school_id === row.id).length >= 2)!;
    assert.ok(school);
    const [branchA, branchB] = branches.filter(branch => branch.school_id === school.id);
    const teacherId = randomUUID();
    teacherIdForCleanup = teacherId;
    const username = `corrective_teacher_${randomUUID().slice(0, 8)}`;
    const password = randomBytes(24).toString('base64url');
    const teacherType = await one<{ id: string }>("SELECT id FROM user_types WHERE school_id IS NULL AND code='TEACHER'");
    const studentType = await one<{ id: string }>("SELECT id FROM user_types WHERE school_id IS NULL AND code='STUDENT'");
    await insert('users', 'INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,$6,\'ACTIVE\') RETURNING id',
      [teacherId, school.id, teacherType.id, username, `${username}@example.invalid`, 'Teacher']);
    await q('INSERT INTO user_location_access(user_id,location_id,school_id,is_primary) VALUES($1,$2,$3,true)', [teacherId, branchA.id, school.id]);
    const role = await insert('roles', 'INSERT INTO roles(school_id,code,name,is_system,is_active) VALUES($1,$2,$3,false,true) RETURNING id',
      [school.id, `CORRECTIVE_${randomUUID().slice(0, 8)}`, 'Corrective Teacher']);
    roleIdForCleanup = role;
    await q('INSERT INTO user_roles(user_id,role_id,school_id) VALUES($1,$2,$3)', [teacherId, role, school.id]);
    const permission = await one<{ id: string }>("SELECT id FROM permissions WHERE code='users.view'");
    const scope = await one<{ id: string }>("SELECT id FROM data_scopes WHERE code='ALL_LOCATIONS'");
    await q('INSERT INTO role_permissions(role_id,permission_id,data_scope_id,school_id) VALUES($1,$2,$3,$4)', [role, permission.id, scope.id, school.id]);
    await insert('user_credentials', `INSERT INTO user_credentials(user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin)
      VALUES($1,$2,$3,$4,$5,$6,'ACTIVE',false) RETURNING id`, [teacherId, school.id, branchA.id, school.school_code, username, hashPassword(password)]);
    const session = await insert('academic_sessions', `INSERT INTO academic_sessions(school_id,name,code,start_date,end_date,status,is_current)
      VALUES($1,'Corrective Session',$2,'2026-07-01','2027-06-30','ACTIVE',true) RETURNING id`, [school.id, `COR-${randomUUID().slice(0, 8)}`]);
    const cls = await insert('classes', `INSERT INTO classes(school_id,name,code,display_name,numeric_order,status)
      VALUES($1,'Corrective Class',$2,'Corrective Class',10,'ACTIVE') RETURNING id`, [school.id, `COR-${randomUUID().slice(0, 8)}`]);
    const section = await insert('sections', `INSERT INTO sections(school_id,name,code,status) VALUES($1,'A',$2,'ACTIVE') RETURNING id`,
      [school.id, `COR-${randomUUID().slice(0, 8)}`]);
    const subject = await insert('subjects', `INSERT INTO subjects(school_id,name,code,status) VALUES($1,'Corrective Subject',$2,'ACTIVE') RETURNING id`,
      [school.id, `COR-${randomUUID().slice(0, 8)}`]);
    const studentIds: string[] = [];
    for (const label of ['assigned', 'other_branch']) {
      const id = randomUUID(); studentIds.push(id);
      await insert('users', `INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status)
        VALUES($1,$2,$3,$4,$5,$6,'ACTIVE') RETURNING id`, [id, school.id, studentType.id, `cor_${label}_${id}`, `${id}@example.invalid`, `Corrective${label}`]);
      const admission = `COR-${label}-${id.slice(0, 8)}`;
      await insert('student_profiles', 'INSERT INTO student_profiles(user_id,school_id,admission_number) VALUES($1,$2,$3) RETURNING id', [id, school.id, admission]);
      await insert('student_academic_enrollments', `INSERT INTO student_academic_enrollments(school_id,student_user_id,academic_session_id,location_id,class_id,section_id,admission_number,enrollment_status,start_date)
        VALUES($1,$2,$3,$4,$5,$6,$7,'ENROLLED','2026-07-01') RETURNING id`, [school.id, id, session, label === 'assigned' ? branchA.id : branchB.id, cls, section, admission]);
    }
    const login = await authService.login(school.school_code, username, password);
    server = createApp().listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server!.once('listening', resolve));
    const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
    const call = async (path: string) => {
      const response = await fetch(base + path, { headers: { Authorization: `Bearer ${login.token}` } });
      return { status: response.status, body: await response.json() as any };
    };
    const before = await call('/people/students');
    assert.equal(before.status, 200);
    assert.ok(!before.body.data.some((row: any) => studentIds.includes(row.id)));
    const assignment = await insert('teacher_subject_assignments', `INSERT INTO teacher_subject_assignments(school_id,teacher_user_id,academic_session_id,location_id,class_id,section_id,subject_id,status,effective_date)
      VALUES($1,$2,$3,$4,$5,$6,$7,'ACTIVE','2026-07-01') RETURNING id`, [school.id, teacherId, session, branchA.id, cls, section, subject]);
    const allowed = await call('/people/students');
    assert.ok(allowed.body.data.some((row: any) => row.id === studentIds[0]));
    assert.ok(!allowed.body.data.some((row: any) => row.id === studentIds[1]));
    assert.equal((await call(`/users/${studentIds[0]}`)).status, 200);
    assert.equal((await call(`/users/${studentIds[1]}`)).status, 403);
    assert.equal((await call(`/people/users/${studentIds[1]}/profile`)).status, 403);
    const search = await call('/people/search?q=Correctiveother_branch&kind=students');
    assert.equal(search.status, 200);
    assert.deepEqual(search.body.data, []);
    await q("UPDATE teacher_subject_assignments SET status='INACTIVE' WHERE id=$1", [assignment]);
    const revoked = await call('/people/students');
    assert.ok(!revoked.body.data.some((row: any) => studentIds.includes(row.id)));
    console.log('Teacher PostgreSQL HTTP: unassigned, active, cross-branch, direct ID, search and revoked verified');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (roleIdForCleanup) {
      await q('DELETE FROM role_permissions WHERE role_id=$1', [roleIdForCleanup]);
      await q('DELETE FROM user_roles WHERE role_id=$1', [roleIdForCleanup]);
    }
    if (teacherIdForCleanup) await q('DELETE FROM user_location_access WHERE user_id=$1', [teacherIdForCleanup]);
    for (const table of Object.keys(created)) {
      for (const id of created[table]) await q(`DELETE FROM ${table} WHERE id=$1`, [id]);
    }
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
