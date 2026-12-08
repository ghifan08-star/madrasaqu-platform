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
 base=`http://127.0.0.1:${server.address().port}/api/v1/fees`;
});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));});
async function request(path:string,method='GET',body?:any,headers:any={}) {
 return fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
function grant(code:string,scopeId=scope){if(code.startsWith('fees.heads.'))scopeId=mem.findAll('data_scopes',s=>s.code==='ALL_LOCATIONS')[0].id;const p=mem.findAll('permissions',p=>p.code===code)[0];assert.ok(p,code);return mem.insert('role_permissions',{role_id:role,permission_id:p.id,data_scope_id:scopeId});}
test('all Fees routes reject absent permission',async()=>{
 const routes=[['GET','/heads'],['GET','/heads/id'],['POST','/heads'],['PUT','/heads/id'],['DELETE','/heads/id'],['GET','/structures'],['GET','/structures/id'],['POST','/structures'],['PUT','/structures/id'],['DELETE','/structures/id'],['GET','/demands'],['POST','/demands/generate'],['GET','/demands/id'],['POST','/demands/id/cancel'],['POST','/demands/id/adjustments'],['GET','/payments'],['POST','/payments'],['GET','/payments/id'],['GET','/receipts'],['GET','/receipts/id'],['GET','/refunds'],['POST','/refunds'],['GET','/ledger/id'],['GET','/dashboard'],['GET','/reports/collection']];
 for(const [method,path]of routes)assert.equal((await request(path,method,method==='GET'?undefined:{})).status,403,method+path);
});
test('read grants, branch aliases, tenant, header and revocation',async()=>{
 const assignment=grant('fees.read');
 for(const path of ['/heads','/structures','/demands','/payments','/receipts','/refunds','/dashboard','/ledger/'+user.id]){const r=await request(path);assert.equal(r.status,200,path+' '+await r.text());}
 for(const q of [`locationId=${other}`,`location_id=${other}`,`locationId=${branch}&location_id=${other}`,`school_id=${randomUUID()}`,`locationId=${branch}&locationId=${other}`])assert.equal((await request('/demands?'+q)).status,403,q);
 assert.equal((await request('/heads','GET',undefined,{'x-branch-id':other})).status,403);
 mem.delete('role_permissions',assignment.id);assert.equal((await request('/heads')).status,403);grant('fees.read');
});
test('object IDs and lists never expose foreign branches or tenants',async()=>{
 for(const [table,path]of [['fee_structures','structures'],['student_fee_demands','demands'],['fee_payments','payments'],['fee_receipts','receipts']])for(const school of [user.school_id,randomUUID()]){
 const id=randomUUID();mem.insert(table,{id,school_id:school,location_id:other,status:'ACTIVE'});
 assert.equal((await request(`/${path}/${id}`)).status,403,path);
 const list=await(await request('/'+path)).json()as any;assert.ok(!list.data.some((r:any)=>r.id===id),path);
 }
});
test('head creation, update and deletion require distinct capabilities',async()=>{
 grant('fees.heads.create');const r=await request('/heads','POST',{name:'Test',code:'TEST-'+randomUUID().slice(0,8),category:'TUITION'});assert.equal(r.status,201);const head=(await r.json()as any).data;
 assert.equal((await request('/heads/'+head.id,'PUT',{name:'Updated'})).status,403);grant('fees.heads.update');assert.equal((await request('/heads/'+head.id,'PUT',{name:'Updated'})).status,200);
 assert.equal((await request('/heads/'+head.id,'DELETE',{})).status,403);grant('fees.heads.delete');assert.equal((await request('/heads/'+head.id,'DELETE',{})).status,200);
});
test('payment/refund separate grants, branch scope and revocation',async()=>{
 const d=mem.findById('student_fee_demands','f3000000-0000-0000-0000-000000000003');assert.ok(d);assert.equal(d.location_id,branch);
 const payload={student_user_id:d.student_user_id,academic_session_id:d.academic_session_id,location_id:branch,payment_date:'2026-12-08',payment_mode:'CASH',allocations:[{demand_id:d.id,amount:100}]};
 assert.equal((await request('/payments','POST',payload)).status,403);const assignment=grant('fees.payments.create');
 assert.equal((await request('/payments','POST',{...payload,location_id:other})).status,403);
 const r=await request('/payments','POST',payload);const b=await r.json()as any;assert.equal(r.status,201,JSON.stringify(b));
 const refund={payment_id:b.data.payment.id,refund_amount:50,refund_mode:'CASH',reason:'Authorized test'};
 assert.equal((await request('/refunds','POST',refund)).status,403);const rf=grant('fees.refunds.create');const result=await request('/refunds','POST',refund);assert.equal(result.status,201,await result.text());
 mem.delete('role_permissions',rf.id);assert.equal((await request('/refunds','POST',refund)).status,403);mem.delete('role_permissions',assignment.id);assert.equal((await request('/payments','POST',payload)).status,403);
});
test('school and platform administrators retain established authority',async()=>{
 for(const username of ['superadmin','ghifan.superadmin']){
 const admin=mem.findAll('users',u=>u.username===username&&(username!=='superadmin'||u.school_id===user.school_id))[0];
 assert.equal((await request('/heads','GET',undefined,{Authorization:`Bearer ${authService.generateToken({userId:admin.id,schoolId:admin.school_id})}`})).status,200,username);
 }
});

test('structures, demand adjustment/cancellation and export honor individual grants',async()=>{
 const source=mem.findAll('fee_structures',s=>s.school_id===user.school_id && s.location_id===branch)[0];assert.ok(source);
 grant('fees.structures.create');
 const created=await request('/structures','POST',{...source,id:undefined,amount:123});const body=await created.json()as any;assert.equal(created.status,201,JSON.stringify(body));
 const id=body.data.id;
 assert.equal((await request('/structures/'+id)).status,200);
 assert.equal((await request('/structures/'+id,'PUT',{amount:124})).status,403);
 grant('fees.structures.update');assert.equal((await request('/structures/'+id,'PUT',{amount:124})).status,200);
 grant('fees.structures.delete');assert.equal((await request('/structures/'+id,'DELETE',{})).status,200);
 const demand=mem.findById('student_fee_demands','f3000000-0000-0000-0000-000000000003');
 const fresh=randomUUID();mem.insert('student_fee_demands',{...demand,id:fresh,paid_amount:0,discount_amount:0,waiver_amount:0,net_amount:1000,balance_amount:1000,original_amount:1000,status:'UNPAID'});
 grant('fees.adjustments.create');const adjusted=await request('/demands/'+fresh+'/adjustments','POST',{adjustment_type:'WAIVER',amount:10,reason:'Test'});assert.equal(adjusted.status,200,await adjusted.text());
 grant('fees.demands.cancel');const canceled=await request('/demands/'+fresh+'/cancel','POST',{reason:'Test'});assert.equal(canceled.status,200,await canceled.text());
 assert.equal((await request('/reports/daily_collection')).status,403);grant('fees.reports.export');assert.equal((await request('/reports/daily_collection')).status,200);
});
test('all-branch permission reaches valid branches but cannot cross the tenant',async()=>{
 const permission=mem.findAll('permissions',p=>p.code==='fees.read')[0];
 for(const r of mem.findAll('role_permissions',r=>r.role_id===role&&r.permission_id===permission.id))mem.delete('role_permissions',r.id);
 grant('fees.read',mem.findAll('data_scopes',s=>s.code==='ALL_LOCATIONS')[0].id);
 assert.equal((await request('/demands?locationId='+other)).status,200);
 const foreign=mem.findAll('locations',l=>l.school_id!==user.school_id)[0];
 assert.equal((await request('/demands?locationId='+foreign.id)).status,403);
});

test('demand generation and own direct payment/receipt access remain available',async()=>{
 grant('fees.demands.create');
 const e=mem.findAll('student_academic_enrollments',e=>e.school_id===user.school_id&&e.location_id===branch&&e.enrollment_status==='ENROLLED')[0];
 const generated=await request('/demands/generate','POST',{academic_session_id:e.academic_session_id,location_id:branch,class_id:e.class_id,section_id:e.section_id,student_user_ids:[e.student_user_id],billing_period:'TEST-'+randomUUID(),issue_date:'2026-12-08',due_date:'2026-12-31'});
 assert.equal(generated.status,200,await generated.text());
 for(const [table,path]of [['fee_payments','payments'],['fee_receipts','receipts']]){
  const own=mem.findAll(table,r=>r.school_id===user.school_id&&r.location_id===branch)[0];assert.ok(own);
  assert.equal((await request('/'+path+'/'+own.id)).status,200);
 }
});

test('client idempotency header retries payment safely and distinguishes a new action',async()=>{
 grant('fees.payments.create');
 const demand=mem.findById('student_fee_demands','f3000000-0000-0000-0000-000000000003');
 const payload={student_user_id:demand.student_user_id,academic_session_id:demand.academic_session_id,
  location_id:branch,payment_date:'2026-12-08',payment_mode:'CASH',allocations:[{demand_id:demand.id,amount:5}]};
 const key=randomUUID();
 const first=await request('/payments','POST',payload,{'Idempotency-Key':key});assert.equal(first.status,201);
 const firstId=(await first.json()as any).data.payment.id;
 const retried=await request('/payments','POST',payload,{'Idempotency-Key':key});assert.equal(retried.status,201);
 assert.equal((await retried.json()as any).data.payment.id,firstId);
 const changed=await request('/payments','POST',{...payload,remarks:'changed'},{'Idempotency-Key':key});assert.equal(changed.status,400);
 const second=await request('/payments','POST',payload,{'Idempotency-Key':randomUUID()});assert.equal(second.status,201);
 assert.notEqual((await second.json()as any).data.payment.id,firstId);
});
