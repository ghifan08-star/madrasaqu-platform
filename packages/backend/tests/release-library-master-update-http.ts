/** Author/publisher lifecycle and tenant denial on the disposable PG fixture. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' ||
  dbUrl.pathname !== '/madrasaqu_corrective_057_clean') throw new Error('Disposable PG only');
const pool = new pg.Pool({connectionString:dbUrl.toString(),ssl:false});
const manifest=JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {
  principals:Array<{label:string;schoolCode:string;username:string}>;
};
const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();
const base='http://127.0.0.1:4000/api/v1';
async function call(path:string,token?:string,method='GET',body?:unknown){
  const response=await fetch(base+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),
    ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(15000)});
  return {status:response.status,body:await response.json().catch(()=>({})) as any};
}
async function login(label:string){const p=manifest.principals.find(x=>x.label===label);assert.ok(p);
  const r=await call('/auth/login',undefined,'POST',{schoolId:p.schoolCode,userId:p.username,password});
  assert.equal(r.status,200);return r.body.data.token as string;}
async function main(){
  const [admin,foreign,student]=await Promise.all(['admin','foreign_admin','student'].map(login));
  const tag=randomUUID().slice(0,8).toUpperCase();
  for(const [path,table] of [['authors','library_authors'],['publishers','library_publishers']] as const){
    const create=await call(`/library/${path}`,admin,'POST',{name:`Lifecycle ${path} ${tag}`});
    assert.equal(create.status,201,`${path} create`);
    const id=create.body.data.id as string;
    const update=await call(`/library/${path}/${id}`,admin,'PUT',{name:`Updated ${path} ${tag}`,status:'INACTIVE'});
    assert.equal(update.status,200,`${path} update`);
    assert.equal((await call(`/library/${path}/${id}`,foreign,'PUT',{name:'Foreign overwrite'})).status,400,
      `${path} tenant denial`);
    assert.equal((await call(`/library/${path}/${id}`,student,'PUT',{name:'Student overwrite'})).status,403,
      `${path} permission denial`);
    const row=(await pool.query<{school_id:string;name:string;status:string}>(
      `SELECT school_id,name,status FROM ${table} WHERE id=$1`,[id])).rows[0];
    assert.equal(row.school_id,'a0000000-0000-0000-0000-000000000001');
    assert.equal(row.name,`Updated ${path} ${tag}`);assert.equal(row.status,'INACTIVE');
    const own=await call(`/library/${path}`,admin),other=await call(`/library/${path}`,foreign);
    assert.equal(own.status,200);assert.equal(other.status,200);
    assert.ok(own.body.data.some((x:any)=>x.id===id),`${path} own readback`);
    assert.ok(!other.body.data.some((x:any)=>x.id===id),`${path} tenant list isolation`);
  }
  console.log(JSON.stringify({masters:2,create:true,update:true,inactive:true,
    tenantDenied:true,studentDenied:true,postgresReadback:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
