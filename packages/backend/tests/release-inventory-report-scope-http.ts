/** Temporary other-branch stock reveals unscoped inventory list/report reads. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url=new URL(process.env.DATABASE_URL||'');
if(process.env.NODE_ENV!=='test'||process.env.MADRASAQU_LOCAL_PG_TEST!=='1'||
  url.hostname!=='127.0.0.1'||url.port!=='55439'||url.pathname!=='/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const pool=new pg.Pool({connectionString:url.toString(),ssl:false});
const fixture=JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {
  principals:Array<{label:string;schoolCode:string;username:string}>;
};
const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();
const base='http://127.0.0.1:4000/api/v1';
async function login(label:string){const p=fixture.principals.find(x=>x.label===label);assert.ok(p);
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({schoolId:p.schoolCode,userId:p.username,password}),signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200);return (await r.json()).data.token as string;}
async function get(path:string,token:string){const r=await fetch(base+path,{headers:{Authorization:`Bearer ${token}`},
  signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json().catch(()=>({})) as any};}
async function main(){
  const [admin,branch]=await Promise.all([login('admin'),login('branch_admin')]);
  const me=(await get('/auth/me',branch)).body.data;
  const other=(await pool.query<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'",
    [me.school_id])).rows[0]; assert.ok(other);
  const sku=(await pool.query<{id:string}>(`SELECT s.id FROM skus s JOIN inventory_stock st ON st.sku_id=s.id
    WHERE st.school_id=$1 AND st.location_id=$2 LIMIT 1`,[me.school_id,me.active_location_id])).rows[0];
  assert.ok(sku);
  const id=randomUUID();
  try {
    await pool.query(`INSERT INTO inventory_stock
      (id,school_id,location_id,sku_id,quantity,reserved_quantity,min_quantity,reorder_point,created_at,updated_at)
      VALUES ($1,$2,$3,$4,1,0,0,10,now(),now())`,[id,me.school_id,other.id,sku.id]);
    for(const path of ['/inventory/reports/valuation','/inventory/reports/low-stock','/inventory/stock']) {
      const own=await get(path,branch),all=await get(path,admin);
      assert.equal(own.status,200,`${path} branch`);assert.equal(all.status,200,`${path} admin`);
      const ownRows=Array.isArray(own.body.data)?own.body.data:own.body.data?.data;
      const allRows=Array.isArray(all.body.data)?all.body.data:all.body.data?.data;
      assert.ok(Array.isArray(ownRows)&&Array.isArray(allRows));
      assert.ok(!ownRows.some((row:any)=>row.location_id===other.id),`${path} other branch leak`);
      assert.ok(allRows.some((row:any)=>row.location_id===other.id),`${path} admin should see both branches`);
      assert.equal((await get(`${path}?location_id=${other.id}`,branch)).status,403,
        `${path} direct foreign branch`);
    }
    const ownDashboard=await get('/inventory/dashboard',branch);
    const schoolDashboard=await get('/inventory/dashboard',admin);
    assert.equal(ownDashboard.status,200);assert.equal(schoolDashboard.status,200);
    assert.ok(Number(schoolDashboard.body.data.total_stock_units)>Number(ownDashboard.body.data.total_stock_units),
      'School aggregate should include more units than branch aggregate');
    assert.equal((await get(`/inventory/dashboard?location_id=${other.id}`,branch)).status,403);
    for(const path of ['/inventory/purchase-orders','/inventory/sales-orders',
      '/inventory/stock-in','/inventory/stock-out','/inventory/adjustments']) {
      assert.equal((await get(path,branch)).status,200,`${path} own scope`);
      assert.equal((await get(path,admin)).status,200,`${path} school scope`);
      assert.equal((await get(`${path}?location_id=${other.id}`,branch)).status,403,
        `${path} foreign selector`);
    }
    console.log(JSON.stringify({reports:2,stockList:true,dashboard:true,
      otherLists:5,branchIsolation:true}));
  } finally {
    await pool.query('DELETE FROM inventory_stock WHERE id=$1',[id]);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
