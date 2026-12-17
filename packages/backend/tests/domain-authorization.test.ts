import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { authService } from '../src/services/auth.service.js';
const mem = getMemoryDbClient();
let server:any, base:string, user:any, token:string, branch:string, other:string, role:string, scope:string;
before(async () => {
 const app=createApp(); user=mem.findAll('users',u=>u.username==='vikram.verma')[0];
 const credential=mem.findAll('user_credentials',c=>c.user_id===user.id)[0]; branch=credential.location_id;
 other=mem.findAll('locations',l=>l.school_id===user.school_id && l.id!==branch)[0].id;
 for(const table of ['user_roles','user_location_access']) for(const row of mem.findAll(table,r=>r.user_id===user.id)) mem.delete(table,row.id);
 mem.insert('user_location_access',{user_id:user.id,school_id:user.school_id,location_id:branch,is_primary:true});
 role=randomUUID();scope=mem.findAll('data_scopes',s=>s.code==='ONE_LOCATION')[0].id;
 mem.insert('roles',{id:role,school_id:user.school_id,code:'FEES_TEST',name:'Test',is_active:true});
 mem.insert('user_roles',{user_id:user.id,role_id:role,school_id:user.school_id});
 token=authService.generateToken({userId:user.id,schoolId:user.school_id,credentialId:credential.id});
 server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
 base=`http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));});
async function request(path:string,method='GET',body?:any,headers:any={}) {
 return fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
function grant(code:string,scopeId=scope){const p=mem.findAll('permissions',p=>p.code===code)[0];assert.ok(p,code);return mem.insert('role_permissions',{role_id:role,permission_id:p.id,data_scope_id:scopeId});}

import attendance from '../src/routes/attendance.routes.js';
import exams from '../src/routes/exams.routes.js';
import communication from '../src/routes/communication.routes.js';
import timetable from '../src/routes/timetable.routes.js';
import { readFileSync } from 'node:fs';

test('every catalog-guarded route denies users without its capability',async()=>{
 for(const [domain,router]of Object.entries({attendance,exams,communication,timetable})) {
  const source=readFileSync(new URL('../src/routes/'+domain+'.routes.ts',import.meta.url),'utf8');
  const routes=[...source.matchAll(/router\.(get|post|put|delete)\('([^']+)', authorizeDomain\(/g)];
  assert.ok(routes.length>0);
  for(const [,method,path]of routes){
   const concrete=path.replace(/:id\([^)]*\)/g,randomUUID()).replace(/:[a-zA-Z]+/g,randomUUID());
   const response=await request('/'+(domain==='timetable'?'timetables':domain)+(concrete==='/'?'':concrete),method.toUpperCase(),method==='get'?undefined:{});
   assert.equal(response.status,403,domain+' '+method+' '+path);
  }
 }
});
test('explicit read permissions allow existing lists and revoke on the next request',async()=>{
 for(const [code,path] of [['attendance.read','/attendance/statuses'],['exams.read','/exams'],['communication.read','/communication']]){
  const assignment=grant(code);const result=await request(path);assert.equal(result.status,200,path+' '+await result.text());
  assert.equal((await request(path+'?location_id='+other)).status,403,path);
  assert.equal((await request(path+'?school_id='+randomUUID())).status,403,path);
  mem.delete('role_permissions',assignment.id);assert.equal((await request(path)).status,403,path);
 }
});
test('timetable object writes cannot be authorized by a forged branch selector',async()=>{
 grant('timetable.update');
 const id=randomUUID();mem.insert('timetable_master',{id,school_id:user.school_id,location_id:other});
 assert.equal((await request('/timetables/'+id+'/assign','POST',{location_id:branch})).status,403);
});
test('class-scoped attendance only permits persisted assigned classes and sections',async()=>{
 const classScope=mem.findAll('data_scopes',s=>s.code==='SELECTED_CLASSES')[0].id;
 grant('attendance.students.read',classScope);
 const enrollment=mem.findAll('student_academic_enrollments',e=>e.school_id===user.school_id&&e.location_id===branch)[0];assert.ok(enrollment);
 const url=`/attendance/students?sessionId=${enrollment.academic_session_id}&locationId=${branch}&classId=${enrollment.class_id}&sectionId=${enrollment.section_id}&date=2026-12-08`;
 assert.equal((await request(url)).status,403);
 mem.insert('user_class_access',{user_id:user.id,school_id:user.school_id,class_id:enrollment.class_id});
 mem.insert('user_section_access',{user_id:user.id,school_id:user.school_id,section_id:enrollment.section_id});
 const result=await request(url);assert.equal(result.status,200,await result.text());
 assert.equal((await request(url.replace(enrollment.class_id,randomUUID()))).status,403);
});
test('communication nested audience cannot widen a branch-scoped publication',async()=>{
 const permission=grant('communication.publish');
 for(const payload of [{audience_type:'ALL'},{audience_type:'SPECIFIC_USERS',audience_filters:{user_ids:[user.id]}},{audience_type:'STUDENTS',audience_filters:{location_id:other}}]) {
  assert.equal((await request('/communication/publish','POST',{...payload,location_id:branch,title:'Test',message:'Test'})).status,403);
 }
 mem.delete('role_permissions',permission.id);
});

test('attendance save validates each enrollment, including a foreign user in a batch',async()=>{
 grant('attendance.students.update');
 const e=mem.findAll('student_academic_enrollments',e=>e.school_id===user.school_id&&e.location_id===branch&&e.enrollment_status==='ENROLLED')[0];
 const payload={academic_session_id:e.academic_session_id,location_id:branch,class_id:e.class_id,section_id:e.section_id,attendance_date:'2026-12-08',records:[{user_id:e.student_user_id,student_enrollment_id:e.id,status:'PRESENT'}]};
 const result=await request('/attendance/students','POST',payload);assert.equal(result.status,200,await result.text());
 assert.equal((await request('/attendance/students','POST',{...payload,records:[{...payload.records[0],user_id:randomUUID()}]})).status,400);
});
test('communication create is separate from update through the legacy draft payload',async()=>{
 grant('communication.create');
 const payload={title:'Branch notice',message:'Fixture',communication_type:'NOTICE',audience_type:'STUDENTS',location_id:branch};
 const result=await request('/communication/draft','POST',payload);const body=await result.json()as any;assert.equal(result.status,201,JSON.stringify(body));
 assert.equal((await request('/communication/draft','POST',{...payload,id:body.data.id})).status,403);
 grant('communication.update');const updated=await request('/communication/draft','POST',{...payload,id:body.data.id,title:'Updated'});assert.equal(updated.status,201,await updated.text());
});
test('bulk marks accept enrolled students and reject foreign student IDs before saving',async()=>{
 grant('exams.marks.bulk');
 const e=mem.findAll('student_academic_enrollments',e=>e.school_id===user.school_id&&e.location_id===branch&&e.enrollment_status==='ENROLLED')[0];
 const subject=mem.findAll('subjects',s=>s.school_id===user.school_id)[0];
 const exam=randomUUID();mem.insert('exam_master',{id:exam,school_id:user.school_id,academic_session_id:e.academic_session_id,status:'ACTIVE'});
 const payload={exam_id:exam,academic_session_id:e.academic_session_id,location_id:branch,class_id:e.class_id,section_id:e.section_id,subject_id:subject.id,marks:[{student_user_id:e.student_user_id,attendance_status:'PRESENT',obtained_marks:75}]};
 const saved=await request('/exams/marks/bulk','POST',payload);assert.equal(saved.status,200,await saved.text());
 const count=mem.findAll('exam_marks').length;
 assert.equal((await request('/exams/marks/bulk','POST',{...payload,marks:[{...payload.marks[0],student_user_id:randomUUID()}]})).status,400);
 assert.equal(mem.findAll('exam_marks').length,count);
});
test('timetable configuration remains available with explicit branch capability',async()=>{
 grant('timetable.configure');
 const session=mem.findAll('academic_sessions',s=>s.school_id===user.school_id)[0];
 const payload={academic_session_id:session.id,location_id:branch,working_days:['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY'],first_period_start_time:'08:00',last_period_end_time:'14:00',period_duration_minutes:30,lunch_start_time:'11:00',lunch_end_time:'11:30'};
 const result=await request('/timetables/config','POST',payload);assert.equal(result.status,201,await result.text());
 assert.equal((await request('/timetables/config','POST',{...payload,location_id:other})).status,403);
});

test('exam exports and report cards retain the server branch filter through service queries',async()=>{
 grant('exams.reports.export');grant('exams.results.read');
 const own=mem.findAll('exam_marks',m=>m.school_id===user.school_id&&m.location_id===branch)[0];assert.ok(own);
 mem.insert('exam_marks',{...own,id:randomUUID(),location_id:other,obtained_marks:10});
 const q=`?examId=${own.exam_id}&classId=${own.class_id}&sectionId=${own.section_id}&academicSessionId=${own.academic_session_id}`;
 const report=await request('/exams/reports/subject-performance'+q);assert.equal(report.status,200);
 const body=await report.json()as any;assert.equal(body.data.length,1);assert.equal(body.data[0].average_score,75);
 assert.equal(body.data[0].total_students,1);
 const student=randomUUID();
 mem.insert('exam_results',{id:randomUUID(),school_id:user.school_id,location_id:other,exam_id:own.exam_id,student_user_id:student,status:'PUBLISHED'});
 assert.equal((await request(`/exams/report-card/${student}?examId=${own.exam_id}`)).status,400);
});

test('Demo role templates preserve read access without sensitive financial or publication grants',async()=>{
 const roles=mem.findAll('roles');
 const grants=mem.findAll('role_permissions');
 const permissions=mem.findAll('permissions');
 for(const roleCode of ['SCHOOL_DIRECTOR','SCHOOL_ADMIN','BRANCH_ADMIN']){
  const roleRow=roles.find(r=>r.code===roleCode);
  const codes=new Set(grants.filter(g=>g.role_id===roleRow.id).map(g=>permissions.find(p=>p.id===g.permission_id)?.code));
  for(const code of ['fees.read','attendance.read','exams.read','communication.read','timetable.read'])assert.ok(codes.has(code),roleCode+' '+code);
  for(const code of ['fees.refunds.create','exams.results.publish','communication.gateways.configure'])assert.ok(!codes.has(code),roleCode+' '+code);
 }
});

test('staff attendance read/write follows branch permission and revocation',async()=>{
 const read=grant('attendance.staff.read');
 const roster=await request(`/attendance/staff?locationId=${branch}&date=2026-12-08`);
 assert.equal(roster.status,200,await roster.text());
 const staff=(await(await request(`/attendance/staff?locationId=${branch}&date=2026-12-08`)).json()as any).data.staff;
 assert.ok(staff.length>0);
 const payload={location_id:branch,attendance_date:'2026-12-08',records:[{user_id:staff[0].user_id,status:'PRESENT'}]};
 assert.equal((await request('/attendance/staff','POST',payload)).status,403);
 const write=grant('attendance.staff.update');
 const saved=await request('/attendance/staff','POST',payload);assert.equal(saved.status,200,await saved.text());
 assert.equal((await request('/attendance/staff','POST',{...payload,location_id:other})).status,403);
 mem.delete('role_permissions',write.id);mem.delete('role_permissions',read.id);
 assert.equal((await request('/attendance/staff','POST',payload)).status,403);
});

test('communication publication needs its own grant and stays in the authorized branch',async()=>{
 const payload={title:'Fixture notice',message:'Fixture',communication_type:'NOTICE',audience_type:'STUDENTS',location_id:branch,audience_filters:{location_id:branch}};
 const forbidden=await request('/communication/publish','POST',payload);assert.equal(forbidden.status,403);
 const permission=grant('communication.publish');
 const published=await request('/communication/publish','POST',payload);assert.equal(published.status,200,await published.text());
 assert.equal((await request('/communication/publish','POST',{...payload,location_id:other,audience_filters:{location_id:other}})).status,403);
 mem.delete('role_permissions',permission.id);assert.equal((await request('/communication/publish','POST',payload)).status,403);
});

test('timetable activation is separate from configuration and checks version branch',async()=>{
 const version=mem.findAll('timetable_master',t=>t.school_id===user.school_id&&t.location_id===branch&&t.academic_session_id)[0];
 assert.ok(version);
 assert.equal((await request(`/timetables/${version.id}/activate`,'POST',{})).status,403);
 const permission=grant('timetable.publish');
 const active=await request(`/timetables/${version.id}/activate`,'POST',{});assert.equal(active.status,200,await active.text());
 const foreignVersion=randomUUID();mem.insert('timetable_master',{...version,id:foreignVersion,location_id:other,status:'DRAFT'});
 assert.equal((await request(`/timetables/${foreignVersion}/activate`,'POST',{})).status,403);
 mem.delete('role_permissions',permission.id);assert.equal((await request(`/timetables/${version.id}/activate`,'POST',{})).status,403);
});

test('exam result publication requires publish grant and cannot target another branch',async()=>{
 const mark=mem.findAll('exam_marks',m=>m.school_id===user.school_id&&m.location_id===branch)[0];assert.ok(mark);
 const payload={examId:mark.exam_id,academicSessionId:mark.academic_session_id,locationId:branch,classId:mark.class_id,sectionId:mark.section_id};
 assert.equal((await request('/exams/results/publish','POST',payload)).status,403);
 const permission=grant('exams.results.publish');
 // The existing fixture has one mark for several enrollments. Publishing must fail closed.
 const incomplete = await request('/exams/results/publish', 'POST', payload);
 assert.equal(incomplete.status, 400);
 assert.match(await incomplete.text(), /Nilai belum lengkap/);
 const students = mem.findAll('student_academic_enrollments', e => e.school_id === user.school_id &&
   e.location_id === branch && e.academic_session_id === mark.academic_session_id &&
   e.class_id === mark.class_id && e.section_id === mark.section_id && e.enrollment_status === 'ENROLLED');
 const save = (score: number | null) => request('/exams/marks/bulk', 'POST', {
   exam_id: mark.exam_id, academic_session_id: mark.academic_session_id, location_id: branch,
   class_id: mark.class_id, section_id: mark.section_id, subject_id: mark.subject_id,
   marks: students.map((student, index) => ({ student_user_id: student.student_user_id,
     attendance_status: 'PRESENT', obtained_marks: index ? 75 : score })),
 });
 assert.equal((await save(null)).status, 200);
 const ledger = async () => (await (await request('/exams/results?' + new URLSearchParams(payload))).json() as any).data;
 const draft = await ledger();
 assert.equal(draft.pendingMarksCount, 1);
 assert.equal(draft.failCount, 0);
 assert.equal(draft.results.find((r: any) => r.result_status === 'WITHHELD').details[0].obtained_marks, null);
 assert.equal((await request('/exams/results/publish','POST',payload)).status, 400);
 assert.equal(mem.findAll('exam_results', r => r.exam_id === mark.exam_id && r.location_id === branch).length, 0);
 assert.equal((await save(0)).status, 200);
 assert.equal((await ledger()).failCount, 1);
 const published=await request('/exams/results/publish','POST',payload);assert.equal(published.status,200,await published.text());
 assert.equal((await request('/exams/results/publish','POST',{...payload,locationId:other})).status,403);
 mem.delete('role_permissions',permission.id);assert.equal((await request('/exams/results/publish','POST',payload)).status,403);
});
