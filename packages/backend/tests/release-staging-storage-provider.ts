// Isolated, explicitly guarded provider test. Never run against the operational project.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { BUCKET_NAME, StorageService } from '../src/services/storage.service.js';

const ref = process.env.MQ_STAGING_REF || '';
const dsn = process.env.DATABASE_URL || '';
const key = process.env.MQ_STAGING_SERVICE_ROLE_KEY || '';
const parsed = new URL(dsn);
const username = decodeURIComponent(parsed.username);
const direct = parsed.hostname === `db.${ref}.supabase.co`;
const pooler = parsed.hostname.endsWith('.pooler.supabase.com') && username.endsWith(`.${ref}`);
let keyClaims: { role?: string; ref?: string } = {};
try { keyClaims = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString('utf8')); }
catch { /* The guard below rejects non-JWT keys. */ }
if (process.env.MQ_STAGING_STORAGE_TEST !== '1' || !/^[a-z]{20}$/.test(ref) ||
    (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') ||
    parsed.pathname !== '/postgres' || (!direct && !pooler) ||
    keyClaims.role !== 'service_role' || keyClaims.ref !== ref) {
  throw new Error('Isolated staging guard failed');
}

const cloud = createClient(`https://${ref}.supabase.co`, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const storage = new StorageService(cloud);
const client = new pg.Client({ connectionString: dsn, ssl: { rejectUnauthorized: false } });
const suffix = randomUUID().slice(0, 8);
const schoolA = randomUUID();
const schoolB = randomUUID();
const typeA = randomUUID();
const typeB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();
const paths: string[] = [];

async function main() {
  await client.connect();
  try {
    const ledger = await client.query<{ count: string }>('SELECT count(*)::text AS count FROM _schema_migrations');
    assert.equal(Number(ledger.rows[0].count), 57, 'staging migration ledger must reach 057');

    await client.query(`INSERT INTO schools(id, school_code, school_name, email)
      VALUES ($1,$2,$3,$4),($5,$6,$7,$8)`,
      [schoolA, `MQ-STG-A-${suffix}`, 'Fixture Staging A', `staging-a-${suffix}@example.invalid`,
       schoolB, `MQ-STG-B-${suffix}`, 'Fixture Staging B', `staging-b-${suffix}@example.invalid`]);
    await client.query(`INSERT INTO user_types(id,school_id,code,name)
      VALUES ($1,$2,'TEST_OWNER','Fixture Owner'),($3,$4,'TEST_OWNER','Fixture Owner')`,
      [typeA, schoolA, typeB, schoolB]);
    await client.query(`INSERT INTO users(id,school_id,user_type_id,username,email,first_name)
      VALUES ($1,$2,$3,$4,$5,'Staging'),($6,$7,$8,$9,$10,'Staging')`,
      [userA, schoolA, typeA, `mq-stg-a-${suffix}`, `a-${suffix}@example.invalid`,
       userB, schoolB, typeB, `mq-stg-b-${suffix}`, `b-${suffix}@example.invalid`]);

    const body = Buffer.from(`madrasaqu-storage-fixture-${suffix}`);
    const uploaded = await storage.uploadFile({ schoolId: schoolA, uploadedBy: userA,
      category: 'documents', fileName: 'fixture.txt', mimeType: 'text/plain', fileBuffer: body });
    paths.push(uploaded.storage_path);
    assert.ok(uploaded.storage_path.startsWith(`schools/${schoolA}/documents/`));

    const buckets = await cloud.storage.listBuckets();
    assert.ifError(buckets.error);
    assert.equal(buckets.data?.find(x => x.name === BUCKET_NAME)?.public, false);
    const owner = await client.query('SELECT school_id, uploaded_by FROM school_storage_objects WHERE storage_path=$1', [uploaded.storage_path]);
    assert.deepEqual(owner.rows[0], { school_id: schoolA, uploaded_by: userA });

    const signed = await storage.getSignedUrl(schoolA, userA, uploaded.storage_path, 60);
    const downloaded = await fetch(signed);
    assert.equal(downloaded.status, 200);
    assert.equal(await downloaded.text(), body.toString());
    const unsigned = await fetch(`https://${ref}.supabase.co/storage/v1/object/${BUCKET_NAME}/${uploaded.storage_path}`);
    assert.ok(unsigned.status >= 400, 'private object must reject unsigned download');
    await assert.rejects(storage.getSignedUrl(schoolA, userB, uploaded.storage_path), /Akses berkas ditolak/);
    await assert.rejects(storage.getSignedUrl(schoolB, userA, uploaded.storage_path), /cross-tenant/);

    const legacyPath = `schools/${schoolA}/documents/2026/${randomUUID()}-legacy.txt`;
    const legacy = await cloud.storage.from(BUCKET_NAME).upload(legacyPath, Buffer.from('legacy-fixture'),
      { contentType: 'text/plain', upsert: false });
    assert.ifError(legacy.error);
    paths.push(legacyPath);
    await assert.rejects(storage.getSignedUrl(schoolA, userA, legacyPath), /Akses berkas ditolak/);

    assert.equal(await storage.deleteFile(schoolA, uploaded.storage_path), true);
    const metadataAfterDelete = await client.query('SELECT count(*)::int AS count FROM school_storage_objects WHERE storage_path=$1', [uploaded.storage_path]);
    assert.equal(metadataAfterDelete.rows[0].count, 0, 'delete must clear stale ownership metadata');

    console.log('STAGING_STORAGE_PASS migration_057 private_bucket upload metadata signed_download unsigned_denial tenant_denial owner_denial legacy_denial delete_cleanup');
  } finally {
    if (paths.length) await cloud.storage.from(BUCKET_NAME).remove(paths);
    await client.query('DELETE FROM school_storage_objects WHERE school_id=$1', [schoolA]);
    await client.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[userA,userB]]);
    await client.query('DELETE FROM user_types WHERE id=ANY($1::uuid[])', [[typeA,typeB]]);
    await client.query('DELETE FROM schools WHERE id=ANY($1::uuid[])', [[schoolA,schoolB]]);
    await client.end();
  }
}

main().catch(error => {
  const message = String(error instanceof Error ? error.message : error)
    .replaceAll(dsn, '[redacted]').replaceAll(key, '[redacted]')
    .replaceAll(decodeURIComponent(parsed.password), '[redacted]');
  console.error(`STAGING_STORAGE_FAIL ${message}`);
  process.exitCode = 1;
});
