import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { TimetableRepository } from '../src/repositories/timetable.repository.js';
import type { TimetableMaster, TimetableDetail } from '../src/types/index.js';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Disposable PostgreSQL only');
}
const db = getDatabaseClient() as PostgresDatabaseClient;
const repo = new TimetableRepository();
async function main() {
  const school = (await db.queryOne<{id:string}>("SELECT id FROM schools WHERE school_code='DPA'"))!;
  const branch = (await db.queryOne<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'",[school.id]))!;
  const actor = (await db.queryOne<{id:string}>("SELECT id FROM users WHERE school_id=$1 AND username LIKE 'releaseqa_admin_%' LIMIT 1",[school.id]))!;
  const cls = (await db.queryOne<{id:string}>('SELECT id FROM classes WHERE school_id=$1 LIMIT 1',[school.id]))!;
  const section = (await db.queryOne<{id:string}>('SELECT id FROM sections WHERE school_id=$1 LIMIT 1',[school.id]))!;
  const subject = (await db.queryOne<{id:string}>('SELECT id FROM subjects WHERE school_id=$1 LIMIT 1',[school.id]))!;
  const teacher = (await db.queryOne<{id:string}>("SELECT id FROM users WHERE school_id=$1 AND username LIKE 'releaseqa_teacher_%' LIMIT 1",[school.id]))!;
  const session = randomUUID(), tag=randomUUID().slice(0,8), masterIds:string[]=[];
  const master = (version:number):TimetableMaster => ({id:randomUUID(),timetable_id:`REL-ATOMIC-${tag}-V${version}`,
    school_id:school.id,academic_session_id:session,location_id:branch.id,version_no:version,
    working_days:['Monday'],first_period_start_time:'08:00',last_period_end_time:'09:00',
    period_duration_minutes:60,lunch_start_time:'09:00',lunch_end_time:'09:15',status:'ACTIVE',
    created_by:actor.id,updated_by:actor.id,created_at:new Date().toISOString(),updated_at:new Date().toISOString()});
  const detail = (m:TimetableMaster,teacherId=teacher.id):TimetableDetail => ({id:randomUUID(),timetable_detail_id:`REL-D-${randomUUID().slice(0,8)}`,
    timetable_master_id:m.id,timetable_id:m.timetable_id,school_id:school.id,academic_session_id:session,
    location_id:branch.id,day_of_week:'Monday',period_no:1,start_time:'08:00',end_time:'09:00',
    class_id:cls.id,section_id:section.id,subject_id:subject.id,teacher_id:teacherId,
    is_free_period:false,is_lunch:false,created_by:actor.id,updated_by:actor.id,
    created_at:new Date().toISOString(),updated_at:new Date().toISOString()});
  await db.query('INSERT INTO academic_sessions(id,school_id,name,code,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6)',
    [session,school.id,`Atomic QA ${tag}`,`AT-${tag}`,'2026-07-01','2027-06-30']);
  try {
    const v1=master(1); masterIds.push(v1.id);
    await repo.saveVersion(v1,[]);
    const bad=master(2); masterIds.push(bad.id);
    await assert.rejects(repo.saveVersion(bad,[detail(bad,randomUUID())]));
    assert.equal((await db.queryOne<{n:number}>("SELECT count(*)::int AS n FROM timetable_master WHERE id=$1",[bad.id]))!.n,0);
    assert.equal((await db.queryOne<{status:string}>('SELECT status FROM timetable_master WHERE id=$1',[v1.id]))!.status,'ACTIVE');
    const v2=master(2); masterIds.push(v2.id);
    await repo.saveVersion(v2,[detail(v2)]);
    assert.equal((await db.queryOne<{n:number}>('SELECT count(*)::int AS n FROM timetable_details WHERE timetable_master_id=$1',[v2.id]))!.n,1);
    const left=master(3),right=master(3); masterIds.push(left.id,right.id);
    const race=await Promise.allSettled([repo.saveVersion(left,[detail(left)]),repo.saveVersion(right,[detail(right)])]);
    assert.equal(race.filter(result=>result.status==='fulfilled').length,1);
    assert.equal((await db.queryOne<{n:number}>("SELECT count(*)::int AS n FROM timetable_master WHERE academic_session_id=$1 AND status='ACTIVE'",[session]))!.n,1);
    assert.equal((await db.queryOne<{n:number}>('SELECT count(*)::int AS n FROM timetable_details WHERE academic_session_id=$1',[session]))!.n,2);
    await repo.activateVersion(v1.id,school.id,actor.id);
    assert.equal((await db.queryOne<{status:string}>('SELECT status FROM timetable_master WHERE id=$1',[v1.id]))!.status,'ACTIVE');
    assert.equal((await db.queryOne<{n:number}>("SELECT count(*)::int AS n FROM timetable_master WHERE academic_session_id=$1 AND status='ACTIVE'",[session]))!.n,1);
    const foreign=(await db.queryOne<{id:string}>("SELECT id FROM schools WHERE school_code='GWI'"))!;
    await assert.rejects(repo.activateVersion(v2.id,foreign.id,actor.id));
    assert.equal((await db.queryOne<{status:string}>('SELECT status FROM timetable_master WHERE id=$1',[v1.id]))!.status,'ACTIVE');
    console.log(JSON.stringify({result:'PASS',rollback:true,versionReadback:true,concurrentOneWinner:true,activateAndTenant:true}));
  } finally {
    await db.query('DELETE FROM timetable_master WHERE academic_session_id=$1',[session]);
    await db.query('DELETE FROM academic_sessions WHERE id=$1',[session]);
    await db.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
