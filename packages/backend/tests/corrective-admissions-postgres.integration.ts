import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { admissionsRepository } from '../src/repositories/admissions.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });

async function main() {
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  assert.ok(school);
  const tag = randomUUID().slice(0, 8).toUpperCase();
  let sourceId: string | undefined;
  let enquiryId: string | undefined;
  try {
    const source = await admissionsRepository.createSource({ school_id: school.id, code: `QA${tag}`, name: 'Sumber Uji Korektif' });
    sourceId = source.id;
    assert.ok((await admissionsRepository.getSources(school.id)).some(row => row.id === sourceId));
    const enquiry = await admissionsRepository.createEnquiry({ school_id: school.id, source_id: source.id,
      student_first_name: 'Siswa Uji', parent_name: 'Wali Uji', primary_phone: '080000000000' });
    enquiryId = enquiry.id;
    assert.equal((await admissionsRepository.getEnquiryById(school.id, enquiry.id))?.id, enquiry.id);
    assert.equal(await admissionsRepository.getEnquiryById(randomUUID(), enquiry.id), null);
    assert.ok((await admissionsRepository.getEnquiries(school.id)).some(row => row.id === enquiry.id));
    assert.equal((await admissionsRepository.updateEnquiry(school.id, enquiry.id, { notes: 'Diperbarui' }))?.notes, 'Diperbarui');
    const followup = await admissionsRepository.createFollowup({ school_id: school.id, enquiry_id: enquiry.id, response_notes: 'Kontak uji' });
    assert.ok((await admissionsRepository.getFollowups(school.id, enquiry.id)).some(row => row.id === followup.id));
    const db = (await pool.query<{ notes: string }>('SELECT notes FROM admission_enquiries WHERE id=$1', [enquiry.id])).rows[0];
    assert.equal(db.notes, 'Diperbarui');
    console.log('Admissions repository: source, enquiry, update, follow-up and tenant rejection persisted in PostgreSQL');
  } finally {
    if (enquiryId) await pool.query('DELETE FROM admission_followups WHERE enquiry_id=$1', [enquiryId]);
    if (enquiryId) await pool.query('DELETE FROM admission_enquiries WHERE id=$1', [enquiryId]);
    if (sourceId) await pool.query('DELETE FROM admission_sources WHERE id=$1', [sourceId]);
    await pool.end(); await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
