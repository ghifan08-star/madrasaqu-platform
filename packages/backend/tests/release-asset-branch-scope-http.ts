/** Asset list/direct ID/mutation scope with one temporary other-branch asset. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url=new URL(process.env.DATABASE_URL||'');
if(process.env.NODE_ENV!=='test'||process.env.MADRASAQU_LOCAL_PG_TEST!=='1'||
  url.hostname!=='127.0.0.1'||url.port!=='55439'||url.pathname!=='/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PG only');
const pool=new pg.Pool({connectionString:url.toString(),ssl:false});
const fixture=JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {
  principals:Array<{label:string;schoolCode:string;username:string;userId:string}>;
};
const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();
const base='http://127.0.0.1:4000/api/v1';
async function call(path:string,token?:string,method='GET',body?:unknown){const r=await fetch(base+path,{method,
  headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  return {status:r.status,body:await r.json().catch(()=>({})) as any};}
async function login(label:string){const p=fixture.principals.find(x=>x.label===label);assert.ok(p);
  const r=await call('/auth/login',undefined,'POST',{schoolId:p.schoolCode,userId:p.username,password});
  assert.equal(r.status,200);return r.body.data.token as string;}
async function main(){
  const [admin,branch,student]=await Promise.all(['admin','branch_admin','student'].map(login));
  const me=(await call('/auth/me',branch)).body.data;
  const other=(await pool.query<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'",
    [me.school_id])).rows[0];
  const category=(await pool.query<{id:string}>('SELECT id FROM asset_categories WHERE school_id=$1 LIMIT 1',
    [me.school_id])).rows[0]; assert.ok(other&&category);
  const tag=randomUUID().slice(0,8).toUpperCase();
  const create=await call('/assets/assets',admin,'POST',{asset_name:`Scope Asset ${tag}`,
    category_id:category.id,purchase_price:1000,current_location_id:other.id});
  assert.equal(create.status,201,`asset create ${JSON.stringify(create.body.error||{})}`);
  const id=create.body.data.id as string;
  try {
    assert.equal((await call(`/assets/assets/${id}`,admin)).status,200);
    assert.equal((await call(`/assets/assets/${id}`,branch)).status,403,'direct asset ID');
    assert.equal((await call(`/assets/assets/${id}`,student)).status,403,'student asset ID');
    const list=await call('/assets/assets',branch);
    assert.equal(list.status,200);
    assert.ok(!list.body.data.some((row:any)=>row.id===id),'branch asset list');
    assert.equal((await call(`/assets/assets?location_id=${other.id}`,branch)).status,403);
    assert.equal((await call(`/assets/assets/${id}`,branch,'PUT',{asset_name:'Foreign edit'})).status,403);
    assert.equal((await call(`/assets/assets/${id}`,branch,'DELETE')).status,403);
    assert.equal((await call('/assets/assignments',branch,'POST',{
      asset_id:id,assigned_to_user_id:fixture.principals.find(p=>p.label==='staff')!.userId})).status,403);
    assert.equal((await call('/assets/maintenance',branch,'POST',{
      asset_id:id,maintenance_type:'ROUTINE',issue_description:'Tidak sah'})).status,403);
    assert.equal((await call('/assets/movements',branch,'POST',{
      asset_id:id,to_location_id:me.active_location_id,reason:'Tidak sah'})).status,403);
    const staff=fixture.principals.find(p=>p.label==='staff')!;
    const assign=await call('/assets/assignments',admin,'POST',{
      asset_id:id,assigned_to_user_id:staff.userId,condition_at_assignment:'GOOD'});
    assert.equal(assign.status,201,JSON.stringify(assign.body.error||{}));
    const assignmentId=assign.body.data.id;
    assert.equal((await call(`/assets/assignments/${assignmentId}/return`,branch,'POST',{
      condition_at_return:'GOOD'})).status,403);
    assert.equal((await call('/assets/assignments',branch)).body.data.some((row:any)=>row.id===assignmentId),false);
    assert.equal((await call(`/assets/assignments/${assignmentId}/return`,admin,'POST',{
      condition_at_return:'GOOD'})).status,200);
    const maintenance=await call('/assets/maintenance',admin,'POST',{
      asset_id:id,maintenance_type:'ROUTINE',issue_description:'Fixture cabang lain'});
    assert.equal(maintenance.status,201,JSON.stringify(maintenance.body.error||{}));
    const maintenanceId=maintenance.body.data.id;
    assert.equal((await call(`/assets/maintenance/${maintenanceId}/complete`,branch,'PUT',{
      work_performed:'Tidak sah'})).status,403);
    assert.equal((await call('/assets/maintenance',branch)).body.data.some((row:any)=>row.id===maintenanceId),false);
    assert.equal((await call(`/assets/maintenance/${maintenanceId}/complete`,admin,'PUT',{
      work_performed:'Selesai'})).status,200);
    const movement=await call('/assets/movements',admin,'POST',{
      asset_id:id,to_location_id:other.id,reason:'Mutasi lokal cabang lain'});
    assert.equal(movement.status,201,JSON.stringify(movement.body.error||{}));
    assert.equal((await call('/assets/movements',branch)).body.data.some((row:any)=>row.id===movement.body.data.id),false);
    assert.equal((await call(`/assets/movements?asset_id=${id}`,branch)).status,403);
    assert.equal((await call('/assets/dashboard',branch)).status,200);
    assert.equal((await call(`/assets/dashboard?location_id=${other.id}`,branch)).status,403);
    console.log(JSON.stringify({assetBranchList:true,directIdDenied:true,mutationDenied:true,
      lifecycleListAndMutationDenied:true}));
  } finally {
    await call(`/assets/assets/${id}`,admin,'DELETE');
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
