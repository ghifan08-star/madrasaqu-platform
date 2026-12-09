import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { readFileSync } from 'node:fs';
import { authService } from '../src/services/auth.service.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { autoMap, parseImportFile, validateStudentRows, executeStudentImport, IMPORT_MAX_BYTES } from '../src/services/student-import.service.js';

let server: any, base: string, token: string, context: any, row: Record<string, string>;
const mapping = { admission_number: 'NIS', first_name: 'Nama Siswa', location_id: 'Cabang', academic_session: 'Tahun Ajaran', class_name: 'Kelas', section_name: 'Rombel' };
before(async () => {
  const app = createApp();
  const login = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
  token = login.token; context = login.context;
  const mem = getMemoryDbClient();
  const offering = mem.findAll('academic_class_sections', item => item.school_id === context.school_id && item.status === 'ACTIVE')[0];
  const location = mem.findAll('locations', item => item.school_id === context.school_id && item.status === 'ACTIVE')[0];
  const session = mem.findById('academic_sessions', offering.academic_session_id);
  const cls = mem.findById('classes', offering.class_id);
  const section = mem.findById('sections', offering.section_id);
  row = { NIS: 'IMP-04A-001', 'Nama Siswa': 'Siswa Fiktif', Cabang: location.location_name, 'Tahun Ajaran': session.name, Kelas: cls.name, Rombel: section.name };
  server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/v1/people/students/import`;
});
after(async () => { if (server) await new Promise<void>(resolve => server.close(resolve)); });
const post = (path: string, body: unknown, auth = token) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` }, body: JSON.stringify(body) });

test('CSV fiktif dan alias header terbaca', async () => {
  const csv = `NIS,Nama Siswa,Cabang,Tahun Ajaran,Kelas,Rombel\n${Object.values(row).join(',')}\n`;
  const parsed = await parseImportFile('siswa.csv', Buffer.from(csv).toString('base64'));
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.mapping.admission_number, 'NIS');
  assert.equal(autoMap(['Nama Depan']).first_name, 'Nama Depan');
});

test('XLSX fiktif terbaca dengan header yang sama', async () => {
  const bytes = readFileSync(new URL('./fixtures/student-import.xlsx', import.meta.url));
  const parsed = await parseImportFile('siswa.xlsx', bytes.toString('base64'));
  assert.equal(parsed.rows[0].NIS, 'FIX-04A-001');
});

test('preview menangkap wajib, duplikat, relasi, dan lintas tenant', async () => {
  const checks = await validateStudentRows(context, [row, { ...row }, { ...row, NIS: 'IMP-04A-002', Cabang: 'Cabang Tidak Ada' }, { ...row, NIS: 'IMP-04A-003', 'Nama Siswa': '' }], mapping);
  assert.equal(checks[0].errors.length, 0);
  assert.ok(checks[1].errors.some(error => error.includes('duplikat')));
  assert.ok(checks[2].errors.some(error => error.includes('Cabang')));
  assert.ok(checks[3].errors.some(error => error.includes('wajib')));
  const other = getMemoryDbClient().findAll('locations', item => item.school_id !== context.school_id)[0];
  const outside = await validateStudentRows(context, [{ ...row, Cabang: other.location_name }], mapping);
  assert.ok(outside[0].errors.some(error => error.includes('Cabang')));
  const sameSchoolOther = getMemoryDbClient().findAll('locations', item => item.school_id === context.school_id && item.id !== context.active_location_id)[0];
  if (sameSchoolOther) {
    const limited = { ...context, permissions: [{ code: 'users.create', scope_code: 'ONE_LOCATION' }], is_super_admin: false };
    const blocked = await validateStudentRows(limited, [{ ...row, Cabang: sameSchoolOther.location_name, NIS: 'IMP-04A-SCOPE' }], mapping);
    assert.ok(blocked[0].errors.some(error => error.includes('akses')));
  }
  const dateCheck = await validateStudentRows(context, [{ ...row, NIS: 'IMP-04A-DATE', 'Tanggal Masuk': '2026-02-30' }], { ...mapping, admission_date: 'Tanggal Masuk' });
  assert.ok(dateCheck[0].errors.some(error => error.includes('Tanggal Masuk')));
});

test('import valid, retry aman, dan tanpa akun atau kelas baru', async () => {
  const beforeEnrollment = getMemoryDbClient().findAll('student_academic_enrollments', item => item.school_id === context.school_id).length;
  const first = await executeStudentImport(context, [row], mapping);
  assert.equal(first.success, 1);
  const retry = await executeStudentImport(context, [row], mapping);
  assert.equal(retry.success, 0);
  const mem = getMemoryDbClient();
  const profile = mem.findAll('student_profiles', item => item.school_id === context.school_id && item.admission_number === row.NIS);
  assert.equal(profile.length, 1);
  assert.equal(mem.findAll('student_academic_enrollments', item => item.school_id === context.school_id).length, beforeEnrollment + 1);
  assert.equal(mem.findAll('user_credentials', item => item.user_id === profile[0].user_id).length, 0);
});

test('endpoint menolak tanpa permission dan file berlebih', async () => {
  const unauth = await post('/preview', { rows: [row], mapping }, 'invalid');
  assert.equal(unauth.status, 401);
  const teacher = await authService.login('DPA-DEL-001', 'vikram.verma', 'password123');
  const denied = await post('/preview', { rows: [row], mapping }, teacher.token);
  assert.equal(denied.status, 403);
  await assert.rejects(() => parseImportFile('big.csv', Buffer.alloc(IMPORT_MAX_BYTES + 1).toString('base64')));
});
test('template siswa XLSX memisahkan data kosong dan contoh pada petunjuk', async () => {
  const response = await fetch(`${base}/template.xlsx`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  const bytes = Buffer.from(await response.arrayBuffer());
  const parsed = await (await import('read-excel-file/universal-single-thread')).default(bytes);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].data.length, 1);
  assert.ok(parsed[1].data.length > 2);
});
