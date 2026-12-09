import readXlsxFile from 'read-excel-file/universal-single-thread';
import { createHash } from 'node:crypto';
import { academicRepository } from '../repositories/academic.repository.js';
import { locationRepository } from '../repositories/location.repository.js';
import { profileRepository } from '../repositories/profile.repository.js';
import { peopleService } from './people.service.js';
import type { UserContext } from '../types/index.js';
import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive } from '../db/client.js';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 2000;
export const MAX_COLUMNS = 60;
export const MAX_CELL = 2000;
export const studentFields = [
  { key: 'admission_number', label: 'Nomor Induk', aliases: ['nis', 'nisn', 'nomor induk', 'no induk'], required: true },
  { key: 'first_name', label: 'Nama Depan', aliases: ['nama', 'nama siswa', 'nama depan'], required: true },
  { key: 'last_name', label: 'Nama Belakang', aliases: ['nama belakang'], required: false },
  { key: 'location_id', label: 'Cabang', aliases: ['lokasi', 'cabang', 'kampus', 'branch'], required: true },
  { key: 'academic_session', label: 'Tahun Ajaran', aliases: ['tahun ajaran', 'tahun akademik', 'sesi akademik'], required: true },
  { key: 'class_name', label: 'Kelas', aliases: ['kelas', 'class'], required: true },
  { key: 'section_name', label: 'Rombel', aliases: ['rombel', 'rombongan belajar', 'section'], required: true },
  { key: 'email', label: 'Email', aliases: ['email', 'surel'], required: false },
  { key: 'phone', label: 'Telepon', aliases: ['telepon', 'no hp', 'nomor hp'], required: false },
  { key: 'admission_date', label: 'Tanggal Masuk', aliases: ['tanggal masuk', 'tanggal pendaftaran'], required: false },
] as const;
type Field = typeof studentFields[number]['key'];
export type ImportRow = Record<string, string>;
export type ColumnMapping = Partial<Record<Field, string>>;
export interface RowCheck { row: number; values: Partial<Record<Field, string>>; errors: string[] }
const norm = (value: string) => value.trim().toLocaleLowerCase('id-ID').replace(/[\s_\-]+/g, ' ');
const studentMaxLengths: Partial<Record<Field, number>> = { last_name: 100, email: 255, phone: 50, location_id: 100, academic_session: 50, class_name: 50, section_name: 50 };

export function autoMap(headers: string[], fields: readonly { key: string; label: string; aliases: readonly string[] }[] = studentFields): ColumnMapping {
  const mapping: ColumnMapping = {};
  for (const field of fields) {
    const match = headers.find(header => [field.key, field.label, ...field.aliases].some(alias => norm(alias) === norm(header)));
    if (match) (mapping as Record<string, string>)[field.key] = match;
  }
  return mapping;
}

function parseCsv(source: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else if (!quoted && cell.length) throw new Error('Format CSV tidak valid');
      else quoted = !quoted;
    } else if (c === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && source[i + 1] === '\n') i++;
      row.push(cell); result.push(row); row = []; cell = '';
      if (result.length > IMPORT_MAX_ROWS + 1) throw new Error(`Maksimal ${IMPORT_MAX_ROWS} baris`);
    } else cell += c;
    if (cell.length > MAX_CELL) throw new Error('Isi sel terlalu panjang');
  }
  if (quoted) throw new Error('Tanda kutip CSV tidak tertutup');
  if (cell || row.length) { row.push(cell); result.push(row); }
  return result;
}

function checkXlsxArchive(bytes: Buffer): void {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > bytes.length) throw new Error('Arsip XLSX tidak valid');
  const entries = bytes.readUInt16LE(end + 10);
  const directorySize = bytes.readUInt32LE(end + 12);
  let offset = bytes.readUInt32LE(end + 16);
  if (!entries || entries > 150 || directorySize > bytes.length || offset + directorySize > bytes.length) throw new Error('Arsip XLSX terlalu kompleks');
  let total = 0;
  for (let index = 0; index < entries; index++) {
    if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error('Arsip XLSX tidak valid');
    const flags = bytes.readUInt16LE(offset + 8);
    const method = bytes.readUInt16LE(offset + 10);
    const packed = bytes.readUInt32LE(offset + 20);
    const unpacked = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    if ((flags & 1) || ![0, 8].includes(method) || packed === 0xffffffff || unpacked === 0xffffffff || nameLength > 200 || !name || name.startsWith('/') || name.includes('..') || name.includes('\\')) throw new Error('Arsip XLSX tidak aman');
    if (unpacked > 1024 * 1024 && packed < unpacked / 300) throw new Error('Kompresi XLSX tidak wajar');
    total += unpacked;
    if (unpacked > 10 * 1024 * 1024 || total > 16 * 1024 * 1024) throw new Error('Isi XLSX melebihi batas 16 MB');
    offset += 46 + bytes.readUInt16LE(offset + 28) + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  if (offset !== bytes.readUInt32LE(end + 16) + directorySize) throw new Error('Arsip XLSX tidak valid');
}

let parseInFlight = false;
export async function parseImportFile(name: string, base64: string, fields: readonly { key: string; label: string; aliases: readonly string[] }[] = studentFields): Promise<{ headers: string[]; rows: ImportRow[]; mapping: ColumnMapping }> {
  if (parseInFlight) throw new Error('Parser sedang digunakan; coba lagi sesaat');
  parseInFlight = true;
  try {
    if (!/\.(csv|xlsx)$/i.test(name) || name.includes('/') || name.includes('\\')) throw new Error('Gunakan file CSV atau XLSX');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length > Math.ceil(IMPORT_MAX_BYTES * 4 / 3) + 4) throw new Error('File tidak valid atau melebihi batas');
    const bytes = Buffer.from(base64, 'base64');
    if (!bytes.length || bytes.length > IMPORT_MAX_BYTES) throw new Error('File kosong atau melebihi batas 5 MB');
    let matrix: string[][];
    if (/\.csv$/i.test(name)) {
      const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(source)) throw new Error('CSV mengandung karakter kontrol');
      matrix = parseCsv(source);
    } else {
      if (bytes.subarray(0, 4).toString('hex') !== '504b0304') throw new Error('Format XLSX tidak valid');
      checkXlsxArchive(bytes);
      const sheets = await readXlsxFile(bytes);
      if (!sheets.length || sheets.length > 4) throw new Error('XLSX harus berisi 1–4 sheet');
      matrix = sheets[0].data.map(row => row.map(cell => String(cell ?? '')));
      if (matrix.length > IMPORT_MAX_ROWS + 1 || matrix.some(row => row.length > MAX_COLUMNS)) throw new Error('File melebihi batas baris atau kolom');
    }
    if (matrix.length < 2 || matrix.length > IMPORT_MAX_ROWS + 1) throw new Error(`File harus berisi 1–${IMPORT_MAX_ROWS} baris data`);
    const headers = matrix[0].map(value => value.trim());
    if (headers.length > MAX_COLUMNS || headers.some(h => !h || h.length > 80) || new Set(headers.map(norm)).size !== headers.length) throw new Error('Header kosong, ganda, atau terlalu panjang');
    const rows = matrix.slice(1).map(cells => Object.fromEntries(headers.map((header, index) => [header, (cells[index] || '').trim()])));
    if (rows.some(row => Object.values(row).some(value => value.length > MAX_CELL))) throw new Error('Isi sel terlalu panjang');
    return { headers, rows, mapping: autoMap(headers, fields) };
  } finally { parseInFlight = false; }
}

export async function validateStudentRows(context: UserContext, rows: ImportRow[], mapping: ColumnMapping): Promise<RowCheck[]> {
  if (!context.school_id) throw new Error('Konteks sekolah diperlukan');
  if (!rows.length || rows.length > IMPORT_MAX_ROWS) throw new Error(`Maksimal ${IMPORT_MAX_ROWS} baris`);
  const headers = Object.keys(rows[0]);
  if (headers.length > MAX_COLUMNS || rows.some(row => Object.keys(row).some(key => !headers.includes(key)) || Object.values(row).some(value => typeof value !== 'string' || value.length > MAX_CELL))) throw new Error('Data baris tidak valid');
  if (Object.values(mapping).some(header => !headers.includes(header)) || new Set(Object.values(mapping)).size !== Object.values(mapping).length) throw new Error('Pemetaan kolom tidak valid');
  const [locations, sessions, classes, sections] = await Promise.all([
    locationRepository.findBySchoolId(context.school_id), academicRepository.findSessions(context.school_id),
    academicRepository.findClasses(context.school_id), academicRepository.findSections(context.school_id),
  ]);
  const seen = new Set<string>();
  const checks: RowCheck[] = [];
  for (const [index, row] of rows.entries()) {
    const values = Object.fromEntries(studentFields.map(field => [field.key, mapping[field.key] ? row[mapping[field.key]!] || '' : ''])) as Partial<Record<Field, string>>;
    const errors: string[] = [];
    for (const field of studentFields) if (field.required && !values[field.key]?.trim()) errors.push(`${field.label} wajib diisi`);
    for (const [key, max] of Object.entries(studentMaxLengths)) if ((values[key as Field] || '').length > max) errors.push(`${studentFields.find(field => field.key === key)?.label} maksimal ${max} karakter`);
    const admission = values.admission_number?.trim() || '';
    if (admission.length > 50) errors.push('Nomor Induk maksimal 50 karakter');
    if (admission) {
      const key = norm(admission);
      if (seen.has(key)) errors.push('Nomor Induk duplikat dalam file');
      seen.add(key);
      if (await profileRepository.getStudentProfileByAdmissionNo(context.school_id, admission)) errors.push('Nomor Induk sudah terdaftar');
    }
    if ((values.first_name || '').length > 100) errors.push('Nama Depan maksimal 100 karakter');
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.push('Format email tidak valid');
    if (values.admission_date && (!/^\d{4}-\d{2}-\d{2}$/.test(values.admission_date) || Number.isNaN(Date.parse(values.admission_date)) || new Date(values.admission_date).toISOString().slice(0, 10) !== values.admission_date)) errors.push('Tanggal Masuk harus tanggal YYYY-MM-DD yang valid');
    const location = locations.find(item => [item.id, item.location_code, item.location_name].some(v => v && norm(v) === norm(values.location_id || '')));
    if (values.location_id && (!location || location.status !== 'ACTIVE')) errors.push('Cabang tidak ditemukan atau tidak aktif');
    const scope = context.permissions.find(permission => permission.code === 'users.create')?.scope_code;
    if (location && !context.is_super_admin && ((scope === 'ONE_LOCATION' && location.id !== context.active_location_id) || (scope === 'SELECTED_LOCATIONS' && !context.permitted_location_ids.includes(location.id)) || scope === 'OWN_RECORD')) errors.push('Cabang di luar akses pengguna');
    const session = sessions.find(item => [item.id, item.code, item.name].some(v => v && norm(v) === norm(values.academic_session || '')));
    if (values.academic_session && !session) errors.push('Tahun Ajaran tidak ditemukan');
    const cls = classes.find(item => [item.id, item.code, item.name, item.display_name].some(v => v && norm(v) === norm(values.class_name || '')));
    if (values.class_name && !cls) errors.push('Kelas tidak ditemukan');
    const section = sections.find(item => [item.id, item.code, item.name].some(v => v && norm(v) === norm(values.section_name || '')));
    if (values.section_name && !section) errors.push('Rombel tidak ditemukan');
    if (session && cls && section && (await academicRepository.findClassSectionExact(context.school_id, session.id, cls.id, section.id))?.status !== 'ACTIVE') errors.push('Kombinasi Tahun Ajaran, Kelas, dan Rombel tidak aktif');
    checks.push({ row: index + 2, values: { ...values, location_id: location?.id || values.location_id, academic_session: session?.name || values.academic_session, class_name: cls?.name || values.class_name, section_name: section?.name || values.section_name }, errors });
  }
  return checks;
}

const activeImports = new Set<string>();
export async function executeStudentImport(context: UserContext, rows: ImportRow[], mapping: ColumnMapping) {
  if (!context.school_id) throw new Error('Konteks sekolah diperlukan');
  const fingerprint = createHash('sha256').update(JSON.stringify({ school: context.school_id, rows, mapping })).digest('hex');
  if (activeImports.has(fingerprint)) throw new Error('Import yang sama sedang diproses');
  activeImports.add(fingerprint);
  try {
    const checks = await validateStudentRows(context, rows, mapping);
    const result = [];
    for (const check of checks) {
      if (check.errors.length) { result.push({ row: check.row, status: 'failed', errors: check.errors }); continue; }
      const value = check.values;
      try {
        const admission = value.admission_number!;
        const username = `imp.${createHash('sha256').update(`${context.school_id}:${admission}`).digest('hex').slice(0, 24)}`;
        const input = {
          username, email: value.email || `${username}@student.sms.internal`, first_name: value.first_name!, last_name: value.last_name,
          location_id: value.location_id!, admission_number: admission, academic_session: value.academic_session,
          class_name: value.class_name, section_name: value.section_name, phone: value.phone, admission_date: value.admission_date,
          create_login_access: false,
        };
        if (isPostgresDatabaseActive()) {
          await getDatabaseClient().queryOne('SELECT student_master_import_atomic($1::uuid,$2::uuid,$3::jsonb) AS id', [context.school_id, context.user_id, JSON.stringify(input)]);
        } else if (isSupabaseDatabaseActive()) {
          const client = getSupabaseClient();
          if (!client) throw new Error('Database tidak tersedia');
          const { error } = await client.rpc('student_master_import_atomic', { p_school: context.school_id, p_actor: context.user_id, p_data: input });
          if (error) throw error;
        } else {
          await getMemoryDbClient().withTransaction(async () => {
            const student = await peopleService.createStudent(context.school_id!, input, context.user_id, { skipAcademicEnrollment: true });
            const [sessions, classes, sections] = await Promise.all([
              academicRepository.findSessions(context.school_id!), academicRepository.findClasses(context.school_id!), academicRepository.findSections(context.school_id!),
            ]);
            const session = sessions.find(item => item.name === value.academic_session);
            const cls = classes.find(item => item.name === value.class_name);
            const section = sections.find(item => item.name === value.section_name);
            if (!session || !cls || !section) throw new Error('Relasi akademik berubah sebelum penyimpanan');
            const offering = await academicRepository.findClassSectionExact(context.school_id!, session.id, cls.id, section.id);
            if (!offering || offering.status !== 'ACTIVE') throw new Error('Rombel tidak tersedia');
            await academicRepository.createEnrollment({
              school_id: context.school_id!, student_user_id: student.id, academic_session_id: session.id,
              location_id: value.location_id!, class_id: cls.id, section_id: section.id,
              academic_class_section_id: offering.id, admission_number: admission, enrollment_status: 'ENROLLED',
              start_date: value.admission_date || new Date().toISOString().slice(0, 10), created_by: context.user_id,
            });
          });
        }
        result.push({ row: check.row, status: 'success', errors: [] });
      } catch (error: any) {
        result.push({ row: check.row, status: 'failed', errors: [error.message || 'Gagal menyimpan siswa'] });
      }
    }
    return { result, success: result.filter(item => item.status === 'success').length, failed: result.filter(item => item.status === 'failed').length };
  } finally { activeImports.delete(fingerprint); }
}
