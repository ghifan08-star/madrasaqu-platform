import type { ExamResult, ExamResultDetail } from '../../types/index.js';

export function resultLabel(status: ExamResult['result_status']) {
  return { PASS: 'Lulus', FAIL: 'Tidak lulus', ABSENT: 'Tidak hadir', WITHHELD: 'Belum lengkap' }[status] || '—';
}

export function subjectLabel(detail: ExamResultDetail) {
  if (detail.attendance_status === 'ABSENT') return 'Tidak hadir';
  if (detail.attendance_status === 'EXEMPT') return 'Dikecualikan';
  if (detail.obtained_marks == null) return 'Belum diisi';
  return detail.is_pass ? 'Lulus' : 'Tidak lulus';
}

export function summarizeResults(rows: ExamResult[]) {
  const complete = rows.filter(row => row.result_status !== 'WITHHELD');
  const passed = complete.filter(row => row.result_status === 'PASS').length;
  const failed = complete.filter(row => row.result_status === 'FAIL').length;
  const pending = rows.length - complete.length;
  const rate = complete.length ? (100 * passed / complete.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%' : '—';
  return { complete, passed, failed, pending, rate };
}
