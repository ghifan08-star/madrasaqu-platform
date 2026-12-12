/** Full table-content, FK and quarantine ACL comparison on two named local clones. */
import assert from 'node:assert/strict';
import pg from 'pg';

const source = new URL(process.env.DATABASE_URL || '');
const restored = new URL(process.env.MADRASAQU_RESTORE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  source.hostname !== '127.0.0.1' || source.port !== '55439' ||
  source.pathname !== '/madrasaqu_release_repair_secure_sim_057' ||
  restored.hostname !== '127.0.0.1' || restored.port !== '55439' ||
  restored.pathname !== '/madrasaqu_release_repair_secure_restore_057') {
  throw new Error('Only the two named disposable local clones are permitted');
}
const left = new pg.Client({connectionString:source.toString(),ssl:false});
const right = new pg.Client({connectionString:restored.toString(),ssl:false});
const tableList = `SELECT table_schema,table_name FROM information_schema.tables
  WHERE table_schema IN ('public','maintenance') AND table_type='BASE TABLE'
  ORDER BY table_schema,table_name`;
const quote = (value:string) => `"${value.replaceAll('"','""')}"`;
async function main() {
  await Promise.all([left.connect(),right.connect()]);
  try {
    const tables=(await left.query<{table_schema:string;table_name:string}>(tableList)).rows;
    assert.deepEqual((await right.query(tableList)).rows,tables);
    let records=0;
    for(const {table_schema,table_name} of tables) {
      const full=`${quote(table_schema)}.${quote(table_name)}`;
      const sql=`SELECT count(*)::int AS n,
        md5(coalesce(string_agg(md5(row_to_json(t)::text),'' ORDER BY row_to_json(t)::text),'')) AS hash
        FROM ${full} t`;
      const original=(await left.query<{n:number;hash:string}>(sql)).rows[0];
      const copy=(await right.query<{n:number;hash:string}>(sql)).rows[0];
      assert.deepEqual(copy,original,`Restore mismatch: ${full}`);
      records+=original.n;
    }
    for(const db of [left,right]) {
      assert.equal((await db.query(`SELECT count(*)::int AS n FROM _schema_migrations`)).rows[0].n,57);
      assert.equal((await db.query(`SELECT count(*)::int AS n FROM maintenance.release_orphan_quarantine`)).rows[0].n,9);
      assert.equal((await db.query(`SELECT count(*)::int AS n FROM pg_constraint WHERE contype='f' AND NOT convalidated`)).rows[0].n,0);
      const acl=(await db.query(`SELECT c.relrowsecurity AS rls,
        has_schema_privilege('public','maintenance','USAGE') AS public_schema_usage,
        has_table_privilege('public','maintenance.release_orphan_quarantine','SELECT') AS public_table_select
        FROM pg_class c WHERE c.oid='maintenance.release_orphan_quarantine'::regclass`)).rows[0];
      assert.deepEqual(acl,{rls:true,public_schema_usage:false,public_table_select:false});
    }
    console.log(JSON.stringify({result:'PASS',tables:tables.length,records,migrations:57,
      quarantineRows:9,invalidForeignKeys:0,allTableHashesEqual:true,privateQuarantine:true}));
  } finally { await Promise.all([left.end(),right.end()]); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
