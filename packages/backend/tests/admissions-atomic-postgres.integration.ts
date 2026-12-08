import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { hashPassword } from '../src/utils/password.js';

const db = getDatabaseClient() as PostgresDatabaseClient;
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || !(db instanceof PostgresDatabaseClient)) throw new Error('Isolated PostgreSQL required');
after(async () => { await db.close(); });

test('PPDB conversion RPC commits identity, profile, enrollment and status together', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const foreign = (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!;
  const branch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const foreignBranch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 LIMIT 1', [foreign.id]))!;
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  assert.ok(await db.queryOne<any>("SELECT id FROM user_types WHERE code='STUDENT' AND (school_id=$1 OR school_id IS NULL) LIMIT 1", [school.id]));
  const session = randomUUID(), cls = randomUUID(), section = randomUUID();
  const apps = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const students: string[] = [];
  const run = (app: string, payload: object, schoolId = school.id) => db.queryOne<any>(
    'SELECT admissions_convert_atomic($1,$2,$3,$4::jsonb) AS result',
    [schoolId, app, actor.id, JSON.stringify(payload)]);
  await db.query('INSERT INTO academic_sessions(id,school_id,name,code,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6)',
    [session, school.id, 'Fixture', session, '2026-01-01', '2027-01-01']);
  await db.query('INSERT INTO classes(id,school_id,name,code,display_name) VALUES($1,$2,$3,$4,$5)', [cls, school.id, 'Fixture', cls, 'Fixture']);
  await db.query('INSERT INTO sections(id,school_id,name,code) VALUES($1,$2,$3,$4)', [section, school.id, 'A', section]);
  for (const app of apps) await db.query(`INSERT INTO admission_applications(id,school_id,academic_session_id,application_number,
    class_id,section_id,student_first_name,student_last_name,date_of_birth,gender,primary_contact_name,primary_contact_phone)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [app, school.id, session, app, cls, section,
      'Fixture', 'Student', '2015-01-01', 'OTHER', 'Fixture Contact', '0000000000']);
  try {
    await db.query('UPDATE admission_applications SET section_id=NULL WHERE id=$1', [apps[3]]);
    const pending = await run(apps[3], { location_id: branch.id, admission_number: `ADM-${randomUUID()}`,
      create_login_access: true, password_hash: hashPassword(randomBytes(32).toString('hex')) });
    students.push(pending.result.student.id);
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM student_academic_enrollments WHERE student_user_id=$1', [pending.result.student.id]))!.n, '0');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM user_credentials WHERE user_id=$1', [pending.result.student.id]))!.n, '1');
    await assert.rejects(run(apps[0], { location_id: branch.id }, foreign.id));
    await assert.rejects(run(apps[0], { location_id: foreignBranch.id }));
    const payload = { location_id: branch.id, section_id: section, admission_number: `ADM-${randomUUID()}`, create_login_access: false };
    const [first, retry] = await Promise.all([run(apps[0], payload), run(apps[0], payload)]);
    assert.equal(first.result.student.id, retry.result.student.id);
    students.push(first.result.student.id);
    assert.equal((await db.queryOne<any>('SELECT status FROM admission_applications WHERE id=$1', [apps[0]]))!.status, 'ADMITTED');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM student_academic_enrollments WHERE student_user_id=$1', [first.result.student.id]))!.n, '1');
    await assert.rejects(run(apps[1], payload));
    const loginPayload = { location_id: branch.id, section_id: section, admission_number: `ADM-${randomUUID()}`,
      create_login_access: true, password_hash: hashPassword(randomBytes(32).toString('hex')) };
    const login = await run(apps[1], loginPayload);
    students.push(login.result.student.id);
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM user_credentials WHERE user_id=$1', [login.result.student.id]))!.n, '1');
    await db.query(`CREATE FUNCTION admissions_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.id='${apps[2]}'::uuid THEN RAISE EXCEPTION 'injected application update failure'; END IF; RETURN NEW; END $$`);
    await db.query('CREATE TRIGGER admissions_test_fail BEFORE UPDATE ON admission_applications FOR EACH ROW EXECUTE FUNCTION admissions_test_failure()');
    const before = (await db.queryOne<any>('SELECT count(*) AS n FROM users WHERE school_id=$1', [school.id]))!.n;
    const credentialsBefore = (await db.queryOne<any>('SELECT count(*) AS n FROM user_credentials WHERE school_id=$1', [school.id]))!.n;
    await assert.rejects(run(apps[2], { ...loginPayload, admission_number: `ADM-${randomUUID()}` }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM users WHERE school_id=$1', [school.id]))!.n, before);
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM user_credentials WHERE school_id=$1', [school.id]))!.n, credentialsBefore);
    assert.equal((await db.queryOne<any>('SELECT status FROM admission_applications WHERE id=$1', [apps[2]]))!.status, 'SUBMITTED');
  } finally {
    await db.query('DROP TRIGGER IF EXISTS admissions_test_fail ON admission_applications');
    await db.query('DROP FUNCTION IF EXISTS admissions_test_failure()');
    await db.query('DELETE FROM audit_logs WHERE school_id=$1 AND module=$2 AND record_id=ANY($3::text[])', [school.id, 'ADMISSIONS', apps]);
    await db.query('DELETE FROM audit_logs WHERE school_id=$1 AND module=$2 AND record_id=ANY($3::text[])', [school.id, 'STUDENTS', students]);
    await db.query('UPDATE admission_applications SET converted_student_id=NULL WHERE id=ANY($1::uuid[])', [apps]);
    await db.query('DELETE FROM student_academic_enrollments WHERE student_user_id=ANY($1::uuid[])', [students]);
    await db.query('DELETE FROM student_profiles WHERE user_id=ANY($1::uuid[])', [students]);
    await db.query('DELETE FROM user_credentials WHERE user_id=ANY($1::uuid[])', [students]);
    await db.query('DELETE FROM user_roles WHERE user_id=ANY($1::uuid[])', [students]);
    await db.query('DELETE FROM admission_applications WHERE id=ANY($1::uuid[])', [apps]);
    await db.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [students]);
    await db.query('DELETE FROM academic_class_sections WHERE academic_session_id=$1', [session]);
    await db.query('DELETE FROM sections WHERE id=$1', [section]);
    await db.query('DELETE FROM classes WHERE id=$1', [cls]);
    await db.query('DELETE FROM academic_sessions WHERE id=$1', [session]);
  }
});
