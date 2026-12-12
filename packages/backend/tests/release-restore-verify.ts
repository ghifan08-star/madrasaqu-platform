/** Compare a local pg_dump/pg_restore clone without exposing fictional credentials. */
import assert from 'node:assert/strict';
import pg from 'pg';

const source = new URL(process.env.DATABASE_URL || '');
const restored = new URL(process.env.MADRASAQU_RESTORE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  source.hostname !== '127.0.0.1' || source.port !== '55439' || source.pathname !== '/madrasaqu_corrective_057_clean' ||
  restored.hostname !== '127.0.0.1' || restored.port !== '55439' ||
  !['/madrasaqu_release_restore_052','/madrasaqu_release_upgrade_052','/madrasaqu_release_rollback_053'].includes(restored.pathname)) {
  throw new Error('Only the named disposable PostgreSQL databases are permitted');
}

const left = new pg.Client({ connectionString: source.toString(), ssl: false });
const right = new pg.Client({ connectionString: restored.toString(), ssl: false });
async function main() {
  await Promise.all([left.connect(), right.connect()]);
  try {
    const names = (await left.query<{table_name:string}>(`SELECT table_name FROM information_schema.tables
      WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).rows.map(row => row.table_name);
    const restoredNames = (await right.query<{table_name:string}>(`SELECT table_name FROM information_schema.tables
      WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).rows.map(row => row.table_name);
    assert.deepEqual(restoredNames,names);
    let records = 0;
    for (const table of names) {
      const safe = `"${table.replaceAll('"','""')}"`;
      const sql = `SELECT count(*)::int AS n, md5(coalesce(string_agg(md5(row_to_json(t)::text), '' ORDER BY row_to_json(t)::text),'')) AS checksum FROM ${safe} AS t`;
      const a=(await left.query<{n:number;checksum:string}>(sql)).rows[0];
      const b=(await right.query<{n:number;checksum:string}>(sql)).rows[0];
      if (!(restored.pathname.endsWith('_upgrade_052') && table === '_schema_migrations')) {
        assert.deepEqual(b,a,`Dump/restore mismatch in ${table}`);
      } else {
        assert.equal(b.n,a.n);
        const migrationSql='SELECT name FROM _schema_migrations ORDER BY name';
        assert.deepEqual((await right.query(migrationSql)).rows,(await left.query(migrationSql)).rows);
      }
      records += a.n;
    }
    const integritySql = `SELECT count(*)::int AS invalid_fk FROM pg_constraint WHERE contype='f' AND NOT convalidated`;
    assert.equal((await right.query<{invalid_fk:number}>(integritySql)).rows[0].invalid_fk,0);
    const migrationCount=(await right.query<{n:number}>('SELECT count(*)::int AS n FROM _schema_migrations')).rows[0].n;
    assert.equal(migrationCount,57);
    console.log(JSON.stringify({result:'PASS',target:restored.pathname,tables:names.length,records,migrations:migrationCount,
      credentials:(await right.query<{n:number}>('SELECT count(*)::int AS n FROM user_credentials')).rows[0].n,
      permissions:(await right.query<{n:number}>('SELECT count(*)::int AS n FROM permissions')).rows[0].n,
      allBusinessTableContentChecksumsEqual:true,invalidForeignKeys:0}));
  } finally { await Promise.all([left.end(),right.end()]); }
}
main().catch(error => { console.error(error); process.exitCode=1; });
