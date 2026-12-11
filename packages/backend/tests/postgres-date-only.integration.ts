import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PostgresDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Disposable PostgreSQL test database only');
}
const db = new PostgresDatabaseClient(url.toString());
async function main() {
  try {
    const row = await db.queryOne<{ day: string; moment: Date }>("SELECT DATE '2026-07-01' AS day, TIMESTAMPTZ '2026-07-01 00:00:00+00' AS moment");
    assert.ok(row);
    assert.equal(row.day, '2026-07-01');
    assert.equal(typeof row.day, 'string');
    assert.ok(row.moment instanceof Date);
    const fixture = JSON.parse(readFileSync('/private/tmp/mq-release-academic-fixture.json','utf8')) as { created: { academic_sessions: string } };
    const actual = await db.queryOne<{ start_date: string; end_date: string }>('SELECT start_date,end_date FROM academic_sessions WHERE id=$1',[fixture.created.academic_sessions]);
    assert.equal(actual?.start_date, '2026-07-01');
    assert.equal(actual?.end_date, '2027-06-30');
    console.log('PASS PostgreSQL DATE remains YYYY-MM-DD; TIMESTAMPTZ remains an instant');
  } finally { await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
