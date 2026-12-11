import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { extendedRecordsRepository } from '../src/repositories/extended-records.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });

async function main() {
  const user = (await pool.query<{ id: string; school_id: string }>(
    "SELECT u.id,u.school_id FROM users u JOIN user_types ut ON ut.id=u.user_type_id WHERE ut.code='STAFF' LIMIT 1"
  )).rows[0];
  assert.ok(user);
  let qualificationId: string | undefined;
  let documentId: string | undefined;
  const bulkDocumentIds: string[] = [];
  const rollbackName = `Rollback ${randomUUID()}`;
  try {
    const qualification = await extendedRecordsRepository.insertQualification({ school_id: user.school_id, staff_user_id: user.id,
      qualification_name: 'Ijazah Uji', institution: 'Lembaga Fiktif' } as any);
    qualificationId = qualification.id;
    assert.ok((await extendedRecordsRepository.getQualificationsForStaff(user.id)).some(row => row.id === qualificationId));
    const document = await extendedRecordsRepository.insertDocument({ school_id: user.school_id, user_id: user.id,
      document_type: 'TEST', document_name: 'Dokumen Uji', file_url: 'https://example.invalid/fixture' } as any);
    documentId = document.id;
    assert.ok((await extendedRecordsRepository.getDocumentsForUser(user.id)).some(row => row.id === documentId));
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM user_documents WHERE id=$1', [documentId])).rows[0].count, 1);
    const bulk = await extendedRecordsRepository.insertDocuments([1, 2].map(index => ({ school_id: user.school_id, user_id: user.id,
      document_type: 'TEST', document_name: `Dokumen Bulk ${index}`, file_url: 'https://example.invalid/fixture' })) as any);
    assert.equal(bulk.length, 2);
    bulkDocumentIds.push(...bulk.map(row => row.id));
    await assert.rejects(extendedRecordsRepository.insertDocuments([
      { school_id: user.school_id, user_id: user.id, document_type: 'TEST', document_name: rollbackName, file_url: 'https://example.invalid/fixture' },
      { school_id: randomUUID(), user_id: user.id, document_type: 'TEST', document_name: 'Invalid FK', file_url: 'https://example.invalid/fixture' },
    ] as any));
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM user_documents WHERE document_name=$1', [rollbackName])).rows[0].count, 0);
    console.log('Extended records: staff qualification/document persisted; bulk insert and rollback verified in PostgreSQL');
  } finally {
    if (bulkDocumentIds.length) await pool.query('DELETE FROM user_documents WHERE id=ANY($1::uuid[])', [bulkDocumentIds]);
    if (documentId) await pool.query('DELETE FROM user_documents WHERE id=$1', [documentId]);
    if (qualificationId) await pool.query('DELETE FROM staff_qualifications WHERE id=$1', [qualificationId]);
    await pool.end(); await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
