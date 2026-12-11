/** Fictional academic create -> API/PG readback -> tenant denial on disposable PG. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const target=new URL(process.env.DATABASE_URL || '');
if(process.env.NODE_ENV!=='test'||process.env.MADRASAQU_LOCAL_PG_TEST!=='1'||target.hostname!=='127.0.0.1'||target.port!=='55439'||target.pathname!=='/madrasaqu_corrective_057_clean') throw new Error('Disposable PostgreSQL only');
const fixture=JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {principals:Array<{label:string;schoolCode:string;username:string}>};
const path='/private/tmp/mq-release-academic-fixture.json';
const db=new pg.Client({connectionString:target.toString(),ssl:false});
const api='http://127.0.0.1:4000/api/v1';
async function request(route:string,token?:string,method='GET',body?:unknown){const r=await fetch(api+route,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json() as any};}
async function login(label:string){const p=fixture.principals.find(x=>x.label===label)!;const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();const r=await request('/auth/login',undefined,'POST',{schoolId:p.schoolCode,userId:p.username,password});assert.equal(r.status,200);return r.data.data.token as string;}
async function main(){await db.connect();try{
  const admin=await login('admin'),foreign=await login('foreign_admin'),tag=randomUUID().slice(0,8).toUpperCase();
  const created:Record<string,string>={};
  const add=async(table:string,route:string,body:unknown)=>{const r=await request(route,admin,'POST',body);assert.equal(r.status,201,`${table}: ${JSON.stringify(r.data?.error||r.data)}`);const id=r.data.data.id as string;created[table]=id;assert.equal((await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE id=$1`,[id])).rows[0].n,1);return id;};
  const session=await add('academic_sessions','/academics/sessions',{name:`Release QA ${tag}`,code:`REL-${tag}`,start_date:'2026-07-01',end_date:'2027-06-30',status:'ACTIVE',is_current:false});
  const cls=await add('classes','/academics/classes',{name:`Release Class ${tag}`,code:`RC-${tag}`,display_name:`Release Class ${tag}`,numeric_order:10,status:'ACTIVE'});
  const section=await add('sections','/academics/sections',{name:`Release Section ${tag}`,code:`RS-${tag}`,status:'ACTIVE'});
  const subject=await add('subjects','/academics/subjects',{name:`Release Subject ${tag}`,code:`RM-${tag}`,status:'ACTIVE'});
  await add('academic_class_sections','/academics/class-sections',{academic_session_id:session,class_id:cls,section_id:section,capacity:40});
  await add('academic_class_subjects','/academics/class-subjects',{academic_session_id:session,class_id:cls,section_id:section,subject_id:subject,weekly_periods:4,status:'ACTIVE'});
  for(const [route,id] of [['/academics/sessions',session],['/academics/classes',cls],['/academics/sections',section],['/academics/subjects',subject]] as const){const a=await request(route,admin),f=await request(route,foreign);assert.equal(a.status,200);assert.equal(f.status,200);assert.ok(a.data.data.some((x:any)=>x.id===id));assert.ok(!f.data.data.some((x:any)=>x.id===id));}
  writeFileSync(path,JSON.stringify({tag,created},null,2),{mode:0o600});
  console.log(JSON.stringify({result:'PASS',tables:Object.keys(created),tenantIsolation:true,fixture:tag}));
}finally{await db.end();}}
main().catch(e=>{console.error(e);process.exitCode=1});
