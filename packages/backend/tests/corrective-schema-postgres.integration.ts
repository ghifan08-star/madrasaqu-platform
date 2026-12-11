import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { feesRepository } from '../src/repositories/fees.repository.js';
import { examsRepository } from '../src/repositories/exams.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_audit') {
  throw new Error('Hanya database PostgreSQL audit disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
async function main() {
  try {
    const row = (await pool.query<{ school_id: string; id: string }>('SELECT school_id,id FROM users WHERE school_id IS NOT NULL LIMIT 1')).rows[0];
    assert.ok(row);
    await feesRepository.findDemands(row.school_id);
    await feesRepository.findDemandById(row.school_id, randomUUID());
    await feesRepository.findPayments(row.school_id);
    await feesRepository.findPaymentById(row.school_id, randomUUID());
    await feesRepository.findReceipts(row.school_id);
    await feesRepository.findReceiptById(row.school_id, randomUUID());
    const marks = await (examsRepository as any).enrichMarks(row.school_id, [{ student_user_id: row.id, subject_id: randomUUID(), class_id: randomUUID() }]);
    assert.equal(marks[0].student.id, row.id);
    const results = await (examsRepository as any).enrichResults(row.school_id, [{ id: randomUUID(), student_user_id: row.id }]);
    assert.equal(results[0].student.id, row.id);
    console.log('Fees six projections and exams mark/result student projection: PostgreSQL queries succeeded');
  } finally {
    await pool.end();
    await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
