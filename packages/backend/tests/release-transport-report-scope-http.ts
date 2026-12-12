/** Dashboard and capacity report must honor branch scope without a selector. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl=new URL(process.env.DATABASE_URL||'');
if(process.env.NODE_ENV!=='test'||process.env.MADRASAQU_LOCAL_PG_TEST!=='1'||
  dbUrl.hostname!=='127.0.0.1'||dbUrl.port!=='55439'||
  dbUrl.pathname!=='/madrasaqu_corrective_057_clean') throw new Error('Disposable PG only');
const pool=new pg.Pool({connectionString:dbUrl.toString(),ssl:false});
const manifest=JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json','utf8')) as {
  principals:Array<{label:string;schoolCode:string;username:string}>;
};
const password=readFileSync('/private/tmp/mq-release-operational-password','utf8').trim();
const base='http://127.0.0.1:4000/api/v1';
async function call(path:string,token?:string){const r=await fetch(base+path,{headers:token?{Authorization:`Bearer ${token}`}:{},
  signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json().catch(()=>({})) as any};}
async function login(label:string){const p=manifest.principals.find(x=>x.label===label);assert.ok(p);
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({schoolId:p.schoolCode,userId:p.username,password}),signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200);return (await r.json()).data.token as string;}
async function main(){
  const [admin,branch,student]=await Promise.all(['admin','branch_admin','student'].map(login));
  const me=(await call('/auth/me',branch)).body.data;
  const other=(await pool.query<{id:string}>("SELECT id FROM locations WHERE school_id=$1 AND location_code='NOI-EXT'",
    [me.school_id])).rows[0];assert.ok(other);
  const allowed=new Set((await pool.query<{id:string}>(
    'SELECT id FROM vehicles WHERE school_id=$1 AND location_id=$2',[me.school_id,me.active_location_id]))
    .rows.map(row=>row.id));
  const schoolReport=await call('/transport/reports/capacity',admin);
  const branchReport=await call('/transport/reports/capacity',branch);
  assert.equal(schoolReport.status,200);assert.equal(branchReport.status,200);
  assert.ok(schoolReport.body.data.length>branchReport.body.data.length,
    'Fixture requires an out-of-scope school-level vehicle');
  assert.ok(branchReport.body.data.every((row:any)=>allowed.has(row.vehicle_id)),
    'Branch report must contain only assigned vehicles');
  assert.equal((await call(`/transport/reports/capacity?location_id=${other.id}`,branch)).status,403);
  const branchDashboard=await call('/transport/dashboard',branch);
  assert.equal(branchDashboard.status,200);
  assert.equal((await call(`/transport/dashboard?location_id=${other.id}`,branch)).status,403);
  assert.equal((await call('/transport/reports/capacity',student)).status,403);
  assert.equal((await call('/transport/reports/capacity')).status,401);
  console.log(JSON.stringify({schoolReportRows:schoolReport.body.data.length,
    branchReportRows:branchReport.body.data.length,outOfScopeRows:0,
    foreignBranchSelectorDenied:true,dashboardScoped:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
