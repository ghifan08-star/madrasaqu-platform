import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';

const db = getDatabaseClient() as PostgresDatabaseClient;
if (process.env.MADRASAQU_LOCAL_PG_TEST !== '1' || !(db instanceof PostgresDatabaseClient)) throw new Error('Isolated PostgreSQL required');
after(async () => db.close());

test('student master import is atomic, tenant bound and idempotent by admission number', async () => {
  const school = (await db.queryOne<any>('SELECT id FROM schools LIMIT 1'))!;
  const actor = (await db.queryOne<any>('SELECT id FROM users WHERE school_id=$1 LIMIT 1', [school.id]))!;
  const branch = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id=$1 AND status=$2 LIMIT 1', [school.id, 'ACTIVE']))!;
  const other = (await db.queryOne<any>('SELECT id FROM locations WHERE school_id<>$1 LIMIT 1', [school.id]))!;
  const suffix = randomUUID();
  const session = randomUUID(), cls = randomUUID(), section = randomUUID();
  const name = `Import ${suffix}`;
  const userIds: string[] = [];
  const payload = { username: `imp.${suffix}`, first_name: 'Siswa Fiktif', admission_number: `IMP-${suffix}`, location_id: branch.id,
    academic_session: name, class_name: name, section_name: name };
  const run = (data: object, schoolId = school.id) => db.queryOne<any>(
    'SELECT student_master_import_atomic($1::uuid,$2::uuid,$3::jsonb) AS id', [schoolId, actor.id, JSON.stringify(data)]);
  try {
    await db.query('INSERT INTO academic_sessions(id,school_id,name,code,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6)', [session, school.id, name, suffix, '2026-07-01', '2027-06-30']);
    await db.query('INSERT INTO classes(id,school_id,name,code,display_name) VALUES($1,$2,$3,$4,$5)', [cls, school.id, name, suffix, name]);
    await db.query('INSERT INTO sections(id,school_id,name,code) VALUES($1,$2,$3,$4)', [section, school.id, name, suffix]);
    await db.query('INSERT INTO academic_class_sections(school_id,academic_session_id,class_id,section_id,status) VALUES($1,$2,$3,$4,$5)', [school.id, session, cls, section, 'ACTIVE']);
    await assert.rejects(run({ ...payload, location_id: other.id }));
    await assert.rejects(run(payload, (await db.queryOne<any>('SELECT id FROM schools WHERE id<>$1 LIMIT 1', [school.id]))!.id));
    const created = (await run(payload))!.id as string;
    userIds.push(created);
    assert.ok(await db.queryOne('SELECT id FROM student_profiles WHERE user_id=$1 AND school_id=$2', [created, school.id]));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM user_credentials WHERE user_id=$1', [created]))!.n, '0');
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM student_academic_enrollments WHERE student_user_id=$1', [created]))!.n, '1');
    await assert.rejects(run({ ...payload, username: `imp.${randomUUID()}` }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM student_profiles WHERE school_id=$1 AND admission_number=$2', [school.id, payload.admission_number]))!.n, '1');
    const badUser = `imp.${randomUUID()}`;
    await assert.rejects(run({ ...payload, username: badUser, admission_number: `BAD-${suffix}`, admission_date: 'not-a-date' }));
    assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM users WHERE username=$1', [badUser]))!.n, '0');
  } finally {
    for (const id of userIds) await db.query('DELETE FROM users WHERE id=$1', [id]);
    await db.query('DELETE FROM academic_class_sections WHERE academic_session_id=$1', [session]);
    await db.query('DELETE FROM sections WHERE id=$1', [section]);
    await db.query('DELETE FROM classes WHERE id=$1', [cls]);
    await db.query('DELETE FROM academic_sessions WHERE id=$1', [session]);
  }
});
