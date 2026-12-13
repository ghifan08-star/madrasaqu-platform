import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankExamResults } from '../src/modules/exams/exam-ranking.js';

test('exam rank follows scores rather than enrollment order and survives filtering', () => {
  const rows = [
    { student_user_id: 'first', percentage: 90, total_obtained_marks: 90 },
    { student_user_id: 'second', percentage: 70, total_obtained_marks: 70 },
    { student_user_id: 'third', percentage: 80, total_obtained_marks: 80 },
  ];
  const ranked = rankExamResults(rows);
  assert.deepEqual(ranked.map(row => [row.result.student_user_id, row.rank]),
    [['first', 1], ['third', 2], ['second', 3]]);
  assert.equal(ranked.filter(row => row.result.student_user_id === 'second')[0].rank, 3);
  assert.deepEqual(rows.map(row => row.student_user_id), ['first', 'second', 'third']);
});
