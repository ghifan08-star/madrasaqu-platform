/** Four inventory masters: create, update, tenant denial, archive and PG readback. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' ||
  dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{label:string;schoolCode:string;username:string}>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const pool = new pg.Pool({ connectionString: dbUrl.toString(), ssl: false });
const base = 'http://127.0.0.1:4000/api/v1';
async function call(path:string, token:string|undefined, method='GET', body?:unknown) {
  const response = await fetch(base+path, { method, headers:{
    ...(token?{Authorization:`Bearer ${token}`}:{ }),
    ...(body?{'Content-Type':'application/json'}:{}) },
    body:body?JSON.stringify(body):undefined, signal:AbortSignal.timeout(15000) });
  return {status:response.status,body:await response.json().catch(() => ({})) as any};
}
async function login(label:string) {
  const p=manifest.principals.find(x=>x.label===label); assert.ok(p);
  const r=await call('/auth/login',undefined,'POST',{schoolId:p.schoolCode,userId:p.username,password});
  assert.equal(r.status,200,`${label} login`);return r.body.data.token as string;
}
async function main() {
  const [admin,foreign,student]=await Promise.all(['admin','foreign_admin','student'].map(login));
  const school='a0000000-0000-0000-0000-000000000001';
  const tag=randomUUID().slice(0,8).toUpperCase();
  const cases:[string,string,Record<string,unknown>][]=[
    ['categories','inventory_categories',{code:`LIFE-C-${tag}`,name:`Lifecycle Category ${tag}`}],
    ['subcategories','inventory_subcategories',{code:`LIFE-S-${tag}`,name:`Lifecycle Subcategory ${tag}`}],
    ['uoms','inventory_uoms',{code:`LIFE-U-${tag}`,name:`Lifecycle UOM ${tag}`,symbol:'pak',is_fractional:false}],
    ['brands','inventory_brands',{code:`LIFE-B-${tag}`,name:`Lifecycle Brand ${tag}`}],
  ];
  const created:Array<{path:string;table:string;id:string}>=[];
  try {
    for(const [path,table,payload] of cases) {
      if(path==='subcategories') payload.category_id=created[0].id;
      const create=await call(`/inventory/${path}`,admin,'POST',payload);
      assert.equal(create.status,201,`${path} create: ${JSON.stringify(create.body.error||{})}`);
      const id=create.body.data.id as string; created.push({path,table,id});
      const update=await call(`/inventory/${path}/${id}`,admin,'PUT',{name:`Updated ${tag}`,status:'INACTIVE'});
      assert.equal(update.status,200,`${path} update`);
      assert.equal((await call(`/inventory/${path}/${id}`,foreign,'PUT',{name:'Foreign overwrite'})).status,400,
        `${path} foreign tenant update`);
      assert.equal((await call(`/inventory/${path}/${id}`,student,'PUT',{name:'Student overwrite'})).status,403,
        `${path} student update`);
      const row=(await pool.query<{school_id:string;name:string;status:string;deleted_at:string|null}>(
        `SELECT school_id,name,status,deleted_at FROM ${table} WHERE id=$1`,[id])).rows[0];
      assert.equal(row.school_id,school); assert.equal(row.name,`Updated ${tag}`);
      assert.equal(row.status,'INACTIVE'); assert.equal(row.deleted_at,null);
      const ownList=await call(`/inventory/${path}`,admin);
      const foreignList=await call(`/inventory/${path}`,foreign);
      assert.equal(ownList.status,200); assert.equal(foreignList.status,200);
      assert.ok(ownList.body.data.some((x:any)=>x.id===id),`${path} own readback`);
      assert.ok(!foreignList.body.data.some((x:any)=>x.id===id),`${path} tenant isolation`);
    }
    for(const {path,table,id} of [...created].reverse()) {
      const archived=await call(`/inventory/${path}/${id}`,admin,'DELETE');
      assert.equal(archived.status,200,`${path} archive`);
      const row=(await pool.query<{deleted_at:string|null}>(`SELECT deleted_at FROM ${table} WHERE id=$1`,[id])).rows[0];
      assert.ok(row?.deleted_at,`${path} soft-deleted in PG`);
      const list=await call(`/inventory/${path}`,admin);
      assert.ok(!list.body.data.some((x:any)=>x.id===id),`${path} hidden after archive`);
    }
    console.log(JSON.stringify({masters:4,create:true,update:true,tenantDenied:true,
      studentDenied:true,archive:true,postgresReadback:true}));
  } finally {
    // Keep test rows as archived evidence. The disposable fixture is never production.
    await pool.end();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
