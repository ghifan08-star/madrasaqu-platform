import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { locationRepository } from '../src/repositories/location.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });

async function main() {
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  assert.ok(school);
  const code = `QA${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  let id: string | undefined;
  try {
    const created = await locationRepository.create({ school_id: school.id, location_code: code, location_name: 'Cabang Uji Korektif', status: 'ACTIVE' } as any);
    id = created.id;
    assert.equal((await locationRepository.findById(id, school.id))?.location_code, code);
    assert.equal(await locationRepository.findById(id, randomUUID()), null);
    assert.equal((await locationRepository.findByCode(school.id, code))?.id, id);
    assert.ok((await locationRepository.findBySchoolId(school.id)).some(row => row.id === id));
    assert.equal((await locationRepository.update(id, { location_name: 'Cabang Uji Diperbarui' }))?.location_name, 'Cabang Uji Diperbarui');
    assert.equal((await pool.query<{ location_name: string }>('SELECT location_name FROM locations WHERE id=$1', [id])).rows[0]?.location_name, 'Cabang Uji Diperbarui');
    assert.equal(await locationRepository.softDelete(id), true);
    assert.equal(await locationRepository.findById(id, school.id), null);
    assert.equal(await locationRepository.softDelete(randomUUID()), false);
    console.log('Location repository: create/read/scope/update/archive persisted in local PostgreSQL');
  } finally {
    if (id) await pool.query('DELETE FROM locations WHERE id=$1', [id]);
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
