import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeResults, subjectLabel } from '../src/modules/exams/resultPresentation.js';
import { printDocument } from '../src/utils/printDocument.js';
import type { ExamResult } from '../src/types/index.js';

test('F-31 excludes only incomplete candidates and distinguishes zero from blank', () => {
  const rows = ['FAIL', 'PASS', 'PASS', 'PASS', 'WITHHELD'].map(result_status => ({ result_status })) as ExamResult[];
  const summary = summarizeResults(rows);
  assert.equal(summary.rate, '75%');
  assert.equal(summary.pending, 1);
  assert.equal(summary.failed, 1);
  assert.equal(summarizeResults(rows.slice(4)).rate, '—');
  assert.equal(subjectLabel({ attendance_status: 'PRESENT', obtained_marks: null } as any), 'Belum diisi');
  assert.equal(subjectLabel({ attendance_status: 'PRESENT', obtained_marks: 0, is_pass: false } as any), 'Tidak lulus');
  assert.equal(subjectLabel({ attendance_status: 'ABSENT' } as any), 'Tidak hadir');
});

test('F-30 sanitizes the title and restores it on return or print failure', () => {
  const doc = { title: 'Madrasaqu' };
  Object.assign(globalThis, { document: doc, window: { print() {
    assert.equal(doc.title, 'Jadwal_ALF-PST_XII-Uji_2026-2027');
  } } });
  try {
    printDocument('Jadwal', 'ALF-PST', 'XII Uji', '2026/2027');
    assert.equal(doc.title, 'Madrasaqu');
    window.print = () => { throw new Error('print failed'); };
    assert.throws(() => printDocument('Rapor'), /print failed/);
    assert.equal(doc.title, 'Madrasaqu');
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'document');
  }
});
