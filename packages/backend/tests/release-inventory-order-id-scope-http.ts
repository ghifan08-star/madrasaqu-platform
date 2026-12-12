/** Direct PO/SO IDs must obey branch scope on disposable PostgreSQL. */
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
  principals:Array<{label:string;schoolCode:string;username:string}>;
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
    [me.school_id])).rows[0];assert.ok(other);
  const sku=(await pool.query<{id:string}>('SELECT id FROM skus WHERE school_id=$1 LIMIT 1',[me.school_id])).rows[0];
  assert.ok(sku);
  const tag=randomUUID().slice(0,8).toUpperCase();
  const vendor=await call('/inventory/vendors',admin,'POST',{code:`ID-SCOPE-V-${tag}`,name:`Vendor Scope ${tag}`});
  assert.equal(vendor.status,201,`vendor create ${JSON.stringify(vendor.body.error||{})}`);
  const vendorId=vendor.body.data.id as string;
  const orders:Array<{path:string;id:string}>=[];
  try {
    const po=await call('/inventory/purchase-orders',admin,'POST',{location_id:other.id,vendor_id:vendorId,
      notes:`Scope fixture ${tag}`,items:[{sku_id:sku.id,quantity_ordered:1,unit_price:1000}]});
    assert.equal(po.status,201,`PO create ${JSON.stringify(po.body.error||{})}`);
    orders.push({path:'purchase-orders',id:po.body.data.id});
    const so=await call('/inventory/sales-orders',admin,'POST',{location_id:other.id,
      customer_type:'EXTERNAL',customer_name:`Scope Fixture ${tag}`,payment_status:'PENDING',
      items:[{sku_id:sku.id,quantity_ordered:1,unit_price:1000}]});
    assert.equal(so.status,201,`SO create ${JSON.stringify(so.body.error||{})}`);
    orders.push({path:'sales-orders',id:so.body.data.id});
    for(const {path,id} of orders){
      assert.equal((await call(`/inventory/${path}/${id}`,admin)).status,200,`${path} owner read`);
      assert.equal((await call(`/inventory/${path}/${id}`,branch)).status,403,`${path} branch direct ID`);
      assert.equal((await call(`/inventory/${path}/${id}`,student)).status,403,`${path} student direct ID`);
      const list=await call(`/inventory/${path}`,branch);
      assert.equal(list.status,200);
      assert.ok(!list.body.data.some((row:any)=>row.id===id),`${path} branch list`);
      assert.equal((await call(`/inventory/${path}/${id}/cancel`,branch,'POST')).status,403,
        `${path} branch direct cancellation`);
      const operation=path==='purchase-orders'?'receive':'fulfill';
      assert.equal((await call(`/inventory/${path}/${id}/${operation}`,branch,'POST',{})).status,403,
        `${path} branch direct ${operation}`);
    }
    console.log(JSON.stringify({orders:2,branchDirectIdDenied:true,branchListDenied:true,
      branchMutationDenied:true,studentDenied:true}));
  } finally {
    for(const {path,id} of orders.reverse()) await call(`/inventory/${path}/${id}/cancel`,admin,'POST');
    await call(`/inventory/vendors/${vendorId}`,admin,'DELETE');
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
