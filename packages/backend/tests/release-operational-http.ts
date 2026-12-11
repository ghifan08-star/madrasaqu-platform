/** Live HTTP + PostgreSQL smoke on the disposable 057 fixture, never production. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' || dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {
  principals: Array<{label:string;schoolCode:string;username:string;userId:string}>;
};
const base = 'http://127.0.0.1:4000';
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const who = (label:string) => { const p=manifest.principals.find(x=>x.label===label); assert.ok(p); return p; };
async function call(path:string, token?:string, method='GET', body?:unknown, headers:Record<string,string>={}) {
  const response = await fetch(base+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  return {status:response.status,body:await response.json().catch(()=>({})) as any};
}
async function login(label:string) {
  const p=who(label);
  const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();
  const r=await call('/api/v1/auth/login',undefined,'POST',{schoolId:p.schoolCode,userId:p.username,password});
  assert.equal(r.status,200,`${label} login: ${r.status}`);
  return r.body.data.token as string;
}
async function main() {
const health=await call('/health');
assert.equal(health.body.database.mode,'postgresql');
assert.equal(health.body.database.status,'connected');
const tokens:Record<string,string>={};
for(const p of manifest.principals) tokens[p.label]=await login(p.label);
const record=(await pool.query<{id:string;school_id:string}>('SELECT id,school_id FROM designations WHERE code=$1',['RELQA472D'])).rows[0];
assert.ok(record,'Browser-created designation must be in PostgreSQL');
const list=await call('/api/v1/people/designations',tokens.admin);
assert.equal(list.status,200);
assert.ok(list.body.data.some((x:any)=>x.id===record.id),'Admin API must read back PostgreSQL record');
const foreign=await call('/api/v1/people/designations',tokens.foreign_admin);
assert.equal(foreign.status,200);
assert.ok(!foreign.body.data.some((x:any)=>x.id===record.id),'Foreign tenant must not see record');
for(const label of ['finance','staff','student','parent']) {
  assert.equal((await call('/api/v1/people/designations',tokens[label])).status,403,`${label} designation access`);
}
assert.equal((await call('/api/v1/people/designations')).status,401);
assert.equal((await call(`/api/v1/users/${who('admin').userId}`,tokens.foreign_admin)).status,403,'Foreign direct user ID');
assert.equal((await call(`/api/v1/users/${who('foreign_admin').userId}`,tokens.admin)).status,403,'DPA direct foreign user ID');
const taxonomy = [
  ['user_categories','REL-CAT-1211','/api/v1/people/categories'],
  ['user_subcategories','REL-SUB-1211','/api/v1/people/subcategories'],
  ['user_tags','REL-TAG-1211','/api/v1/people/tags'],
  ['user_labels','REL-LABEL-1211','/api/v1/people/labels'],
] as const;
for (const [table,code,path] of taxonomy) {
  const activeClause=table==='user_categories'||table==='user_subcategories'?' AND deleted_at IS NULL':" AND status='ACTIVE'";
  const row=(await pool.query<{id:string;school_id:string}>(`SELECT id,school_id FROM ${table} WHERE code=$1${activeClause}`,[code])).rows[0];
  assert.ok(row,`${table} browser record persisted in PostgreSQL`);
  assert.equal(row.school_id,record.school_id);
  const own=await call(path,tokens.admin),other=await call(path,tokens.foreign_admin);
  assert.equal(own.status,200); assert.equal(other.status,200);
  assert.ok(own.body.data.some((x:any)=>x.id===row.id),`${table} API readback`);
  assert.ok(!other.body.data.some((x:any)=>x.id===row.id),`${table} foreign tenant isolation`);
}
const otherBranch=(await pool.query<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'",[record.school_id])).rows[0];
assert.ok(otherBranch);
assert.equal((await call('/api/v1/people/students',tokens.branch_admin,'GET',undefined,{'x-branch-id':otherBranch.id})).status,403,'Branch admin foreign branch header');
const academic = JSON.parse(readFileSync('/private/tmp/mq-release-academic-fixture.json','utf8')) as {created:{academic_sessions:string;classes:string;sections:string}};
const mainBranch=(await pool.query<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='DEL-MAIN'",[record.school_id])).rows[0];
assert.ok(mainBranch);
const domains=[
  '/api/v1/academics/sessions','/api/v1/fees/heads','/api/v1/exams',
  '/api/v1/library/books','/api/v1/inventory/categories','/api/v1/assets/categories',
  '/api/v1/transport/vehicles','/api/v1/communication','/api/v1/admissions/dashboard-metrics',
  `/api/v1/attendance/students?sessionId=${academic.created.academic_sessions}&locationId=${mainBranch.id}&classId=${academic.created.classes}&sectionId=${academic.created.sections}&date=2026-07-01`,
  `/api/v1/timetables/active?sessionId=${academic.created.academic_sessions}&locationId=${mainBranch.id}`,
];
const domainResults=[];
for(const path of domains){const r=await call(path,tokens.admin);assert.equal(r.status,200,`${path}: ${JSON.stringify(r.body?.error||{})}`);domainResults.push({path,status:r.status});}
const tag=randomUUID().slice(0,8).toUpperCase();
const code=`REL-CRUD-${tag}`;
const created=await call('/api/v1/people/designations',tokens.admin,'POST',{code,name:`Release CRUD ${tag}`,description:'Disposable QA'});
assert.equal(created.status,201);
const id=created.body.data.id as string;
assert.equal((await pool.query('SELECT count(*)::int AS n FROM designations WHERE id=$1',[id])).rows[0].n,1);
assert.equal((await call(`/api/v1/people/designations/${id}`,tokens.foreign_admin,'PUT',{name:'Foreign overwrite'})).status,400);
assert.equal((await pool.query('SELECT name FROM designations WHERE id=$1',[id])).rows[0].name,`Release CRUD ${tag}`);
const updated=await call(`/api/v1/people/designations/${id}`,tokens.admin,'PUT',{name:`Release CRUD Updated ${tag}`});
assert.equal(updated.status,200);
assert.equal((await pool.query('SELECT name FROM designations WHERE id=$1',[id])).rows[0].name,`Release CRUD Updated ${tag}`);
const deleted=await call(`/api/v1/people/designations/${id}`,tokens.admin,'DELETE');
assert.equal(deleted.status,200);
assert.equal(deleted.body.data.deleted,true);
assert.ok(!(await call('/api/v1/people/designations',tokens.admin)).body.data.some((x:any)=>x.id===id));
console.log(JSON.stringify({database:'postgresql',designation:{id:record.id,pg:true,api:true,foreignInvisible:true,crud:true},taxonomy:{browserCreated:taxonomy.length,pgReadback:true,apiReadback:true,foreignInvisible:true},security:{anonymous:401,finance:403,staff:403,student:403,parent:403,directTenant:403,branchHeader:403,foreignWrite:400},domains:domainResults},null,2));
await pool.end();
}
main().catch(async error => { console.error(error); await pool.end(); process.exitCode=1; });
