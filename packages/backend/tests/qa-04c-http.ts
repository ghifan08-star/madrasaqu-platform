/** Isolated non-Demo HTTP/PostgreSQL smoke. Never point this at a hosted database. */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const databaseUrl = process.env.MADRASAQU_04C_DB_URL || '';
const target = new URL(databaseUrl);
if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' || target.port !== '55432' || target.pathname !== '/madrasaqu_04b_test') throw new Error('Local QA database only');
const base = 'http://127.0.0.1:4000/api/v1';
const password = readFileSync('/private/tmp/madrasaqu-04c-qa-password', 'utf8').trim();
let token = '';
let branch = '';
const stamp = Date.now().toString(36);
async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}`, 'x-branch-id': branch } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (path.endsWith('/template') || path.endsWith('/template.xlsx')) return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
  const result = await response.json() as any;
  return { status: response.status, data: result.data, error: result.error };
}
function ok(result: any, label: string) { if (result.status < 200 || result.status >= 300) throw new Error(`${label}: ${result.status} ${result.error?.message || ''}`); return result.data; }
async function importCsv(kind: string, csv: string, expectedValid = 1) {
  const parsed = ok(await request(`/smart-import/${kind}/parse`, 'POST', { name: `${kind}.csv`, base64: Buffer.from(csv).toString('base64') }), `${kind} parse`);
  const preview = ok(await request(`/smart-import/${kind}/preview`, 'POST', { rows: parsed.rows, mapping: parsed.mapping }), `${kind} preview`);
  if (preview.valid !== expectedValid) throw new Error(`${kind} preview valid=${preview.valid}, expected=${expectedValid}`);
  const executed = ok(await request(`/smart-import/${kind}/execute`, 'POST', { rows: parsed.rows, mapping: parsed.mapping }), `${kind} execute`);
  if (executed.success !== expectedValid) throw new Error(`${kind} success=${executed.success}`);
  const retry = ok(await request(`/smart-import/${kind}/execute`, 'POST', { rows: parsed.rows, mapping: parsed.mapping }), `${kind} retry`);
  if (retry.success !== 0) throw new Error(`${kind} retry duplicated data`);
  return { parsed, preview, executed, retry };
}
async function main() {
  const login = ok(await request('/auth/login', 'POST', { schoolId: 'QA-04C-LOCAL', userId: 'rajesh.sharma', password }), 'login');
  token = login.token; branch = login.context.active_location_id;
  const school = login.context.school_id;
  const client = new pg.Client({ connectionString: databaseUrl }); await client.connect();
  try {
    for (const kind of ['students', 'staff', 'classes', 'sections', 'subjects']) {
      const route = kind === 'students' ? '/people/students/import/template.xlsx' : `/smart-import/${kind}/template`;
      const template = await request(route);
      if (template.status !== 200 || template.bytes?.subarray(0, 2).toString() !== 'PK') throw new Error(`${kind} XLSX template`);
    }
    const sessionName = `QA ${stamp}`;
    const session = ok(await request('/academics/sessions', 'POST', { name: sessionName, code: `QA-${stamp}`, start_date: '2026-07-01', end_date: '2027-06-30', status: 'ACTIVE', is_current: false }), 'session');
    const cls = await importCsv('classes', `Kode Kelas,Nama Kelas\nQA-K-${stamp},QA Kelas ${stamp}\n,Belum Lengkap`);
    const section = await importCsv('sections', `Kode Rombel,Nama Rombel\nQA-R-${stamp},QA Rombel ${stamp}\n,Belum Lengkap`);
    await importCsv('subjects', `Kode Mapel,Nama Mapel\nQA-M-${stamp},QA Mapel ${stamp}\n,Belum Lengkap`);
    const classId = (await client.query('SELECT id FROM classes WHERE school_id=$1 AND code=$2', [school, `QA-K-${stamp}`])).rows[0]?.id;
    const sectionId = (await client.query('SELECT id FROM sections WHERE school_id=$1 AND code=$2', [school, `QA-R-${stamp}`])).rows[0]?.id;
    if (!classId || !sectionId) throw new Error('Academic import not persisted');
    ok(await request('/academics/class-sections', 'POST', { academic_session_id: session.id, class_id: classId, section_id: sectionId, capacity: 40 }), 'class-section');
    const locations = ok(await request('/locations')) as any[];
    const location = locations.find(item => item.id === branch);
    if (!location) throw new Error('Active branch not found');
    const staffCode = `QA-P-${stamp}`;
    await importCsv('staff', `NIP,Nama,Cabang,Jenis Pegawai\n${staffCode},Guru QA ${stamp},${location.location_code},TEACHER\n,Belum Lengkap,${location.location_code},TEACHER`);
    const studentId = `QA-S-${stamp}`;
    const studentRows = [{ NIS: studentId, Nama: `Siswa QA ${stamp}`, Cabang: location.location_code, 'Tahun Ajaran': sessionName, Kelas: `QA Kelas ${stamp}`, Rombel: `QA Rombel ${stamp}` }];
    const mapping = { admission_number: 'NIS', first_name: 'Nama', location_id: 'Cabang', academic_session: 'Tahun Ajaran', class_name: 'Kelas', section_name: 'Rombel' };
    const studentPreview = ok(await request('/people/students/import/preview', 'POST', { rows: studentRows, mapping }), 'student preview');
    if (studentPreview.valid !== 1) throw new Error('Student preview invalid');
    const studentExecute = ok(await request('/people/students/import/execute', 'POST', { rows: studentRows, mapping }), 'student execute');
    if (studentExecute.success !== 1) throw new Error(`Student persistence failed: ${JSON.stringify(studentExecute.result)}`);
    const studentRetry = ok(await request('/people/students/import/execute', 'POST', { rows: studentRows, mapping }), 'student retry');
    if (studentRetry.success !== 0) throw new Error('Student retry duplicated data');
    for (const [kind, identifier] of [['staff',staffCode],['students',studentId]] as const) {
      const change = { identifier, first_name: `Diperbarui ${stamp}` };
      const checks = ok(await request(`/smart-import/people/${kind}/bulk/preview`, 'POST', { rows: [change] }), `${kind} bulk preview`).checks;
      if (checks[0].errors.length) throw new Error(`${kind} bulk preview errors: ${checks[0].errors.join('; ')}`);
      const row = { ...change, expected_updated_at: checks[0].expected_updated_at };
      const saved = ok(await request(`/smart-import/people/${kind}/bulk/execute`, 'POST', { rows: [row] }), `${kind} bulk save`);
      if (saved.success !== 1) throw new Error(`${kind} bulk update failed`);
      const conflict = ok(await request(`/smart-import/people/${kind}/bulk/execute`, 'POST', { rows: [row] }), `${kind} stale retry`);
      if (conflict.success !== 0) throw new Error(`${kind} stale update accepted`);
    }
    const persisted = await client.query('SELECT (SELECT count(*) FROM classes WHERE school_id=$1 AND code=$2) classes, (SELECT count(*) FROM sections WHERE school_id=$1 AND code=$3) sections, (SELECT count(*) FROM subjects WHERE school_id=$1 AND code=$4) subjects, (SELECT count(*) FROM staff_profiles WHERE school_id=$1 AND employee_code=$5) staff, (SELECT count(*) FROM student_profiles WHERE school_id=$1 AND admission_number=$6) students', [school, `QA-K-${stamp}`, `QA-R-${stamp}`, `QA-M-${stamp}`, staffCode, studentId]);
    const counts = persisted.rows[0];
    if (Object.values(counts).some(value => value !== '1')) throw new Error(`Persistence count mismatch ${JSON.stringify(counts)}`);
    const listedStudent = ok(await request(`/people/students?search=${studentId}`), 'student list');
    const listedStaff = ok(await request(`/people/staff?search=${staffCode}`), 'staff list');
    if (!listedStudent.some((item: any) => item.student_profile?.admission_number === studentId) || !listedStaff.some((item: any) => item.staff_profile?.employee_code === staffCode)) throw new Error('Persisted people missing from module API');
    const teacher = ok(await request('/auth/login', 'POST', { schoolId: 'QA-04C-LOCAL', userId: 'vikram.verma', password: readFileSync('/private/tmp/madrasaqu-04c-teacher-password', 'utf8').trim() }), 'teacher login');
    token = teacher.token; branch = teacher.context.active_location_id;
    if ((await request('/smart-import/classes/template')).status !== 403) throw new Error('Teacher import permission not denied');
    const other = ok(await request('/auth/login', 'POST', { schoolId: 'QA-04C-TENANT-B', userId: 'anita.desai', password: readFileSync('/private/tmp/madrasaqu-04c-tenant-b-password', 'utf8').trim() }), 'other tenant login');
    token = other.token; branch = other.context.active_location_id;
    const isolated = ok(await request(`/people/students?search=${studentId}`), 'other tenant student list');
    if (isolated.length !== 0) throw new Error('Cross-tenant student exposed');
    if ((await request(`/people/students?school_id=${school}`)).status !== 403) throw new Error('Cross-tenant school selector accepted');
    const otherBranch = branch; branch = login.context.active_location_id;
    const branchAttempt = await request('/people/students');
    branch = otherBranch;
    if (branchAttempt.status < 400) throw new Error('Cross-tenant branch header accepted');
    console.log(JSON.stringify({ result: 'PASS', templates: 5, imports: 5, retry: 5, bulk_updates: 2, stale_conflicts: 2, permission_denied: true, tenant_isolated: true, branch_denied: true, postgres: counts, module_lists: 'students/staff', session: 'created without activating', fixture: stamp }));
  } finally { await client.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
