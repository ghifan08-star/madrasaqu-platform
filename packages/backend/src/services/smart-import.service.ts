import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { parseImportFile, IMPORT_MAX_ROWS, MAX_COLUMNS, MAX_CELL, type ImportRow } from './student-import.service.js';
import { academicRepository } from '../repositories/academic.repository.js';
import { locationRepository } from '../repositories/location.repository.js';
import { profileRepository } from '../repositories/profile.repository.js';
import { peopleService } from './people.service.js';
import { academicService } from './academic.service.js';
import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive } from '../db/client.js';
import type { UserContext } from '../types/index.js';

export type SmartKind = 'staff' | 'classes' | 'sections' | 'subjects';
type Field = { key: string; label: string; aliases: readonly string[]; required: boolean; max: number; hint?: string; example: string };
const field = (key: string, label: string, aliases: string[], required: boolean, max: number, example: string, hint?: string): Field => ({ key, label, aliases, required, max, example, hint });
export const smartImportKinds: Record<SmartKind, { label: string; permission: string; fields: Field[] }> = {
  staff: { label: 'Guru dan Pegawai', permission: 'users.create', fields: [
    field('employee_code','Kode Pegawai',['nip','kode guru','nomor pegawai'],true,50,'PG-001'),
    field('first_name','Nama Depan',['nama','nama guru','nama pegawai'],true,100,'Siti'),
    field('last_name','Nama Belakang',[],false,100,'Rahma'),
    field('location_id','Cabang',['lokasi','kampus','branch'],true,100,'CAB-01','Gunakan kode atau nama cabang aktif.'),
    field('user_type_code','Jenis Pegawai',['jenis','tipe pegawai'],true,20,'TEACHER','TEACHER atau STAFF.'),
    field('email','Email',['surel'],false,255,'siti@example.invalid'),
    field('phone','Telepon',['nomor hp','no hp'],false,50,'081234567890'),
    field('department','Departemen',['bagian'],false,100,'Akademik'),
    field('joining_date','Tanggal Bergabung',['tanggal masuk'],false,10,'2026-07-01','YYYY-MM-DD.'),
  ] },
  classes: { label: 'Kelas', permission: 'classes.manage', fields: [
    field('code','Kode Kelas',['kode'],true,50,'KLS-07'), field('name','Nama Kelas',['kelas','nama'],true,100,'Kelas 7'),
    field('display_name','Nama Tampilan',['tampilan'],false,100,'Kelas 7'), field('numeric_order','Urutan',['nomor urut'],false,8,'7','Bilangan bulat 0–9999.'),
  ] },
  sections: { label: 'Rombel', permission: 'sections.manage', fields: [
    field('code','Kode Rombel',['kode'],true,50,'ROM-A'), field('name','Nama Rombel',['rombel','nama'],true,100,'A'),
  ] },
  subjects: { label: 'Mata Pelajaran', permission: 'subjects.manage', fields: [
    field('code','Kode Mapel',['kode','kode mata pelajaran'],true,50,'MAP-MTK'), field('name','Nama Mapel',['mata pelajaran','nama'],true,100,'Matematika'),
    field('short_name','Nama Singkat',['singkatan'],false,50,'MTK'), field('description','Deskripsi',['keterangan'],false,1000,'Matematika dasar'),
  ] },
};
export function getSmartKind(kind: string) { const config = smartImportKinds[kind as SmartKind]; if (!config) throw new Error('Modul import tidak dikenal'); return config; }
const norm = (s: string) => s.trim().toLocaleLowerCase('id-ID');
const active = new Set<string>();
function scopeAllows(ctx: UserContext, permission: string, location: string): boolean {
  if (ctx.is_super_admin) return true;
  const scope = ctx.permissions.find(p => p.code === permission)?.scope_code;
  return scope !== 'OWN_RECORD' && (scope !== 'ONE_LOCATION' || ctx.active_location_id === location) && (scope !== 'SELECTED_LOCATIONS' || ctx.permitted_location_ids.includes(location));
}
export function assertSmartPermission(ctx: UserContext, kind: string): void {
  const code = getSmartKind(kind).permission;
  if (!ctx.school_id || (!ctx.is_super_admin && !ctx.permissions.some(p => p.code === code))) throw new Error(`Izin ${code} diperlukan`);
}
export async function parseSmartFile(kind: SmartKind, name: string, base64: string) {
  return parseImportFile(name, base64, getSmartKind(kind).fields);
}
export async function validateSmartRows(ctx: UserContext, kind: SmartKind, rows: ImportRow[], mapping: Record<string,string>) {
  assertSmartPermission(ctx, kind);
  const config = getSmartKind(kind);
  if (!rows.length || rows.length > IMPORT_MAX_ROWS) throw new Error(`Maksimal ${IMPORT_MAX_ROWS} baris`);
  const headers = Object.keys(rows[0]);
  if (headers.length > MAX_COLUMNS || rows.some(row => Object.keys(row).some(k => !headers.includes(k)) || Object.values(row).some(v => typeof v !== 'string' || v.length > MAX_CELL))) throw new Error('Data baris tidak valid');
  if (Object.keys(mapping).some(k => !config.fields.some(f => f.key === k)) || Object.values(mapping).some(h => h && !headers.includes(h)) || new Set(Object.values(mapping).filter(Boolean)).size !== Object.values(mapping).filter(Boolean).length) throw new Error('Pemetaan kolom tidak valid');
  const existing = kind === 'classes' ? await academicRepository.findClasses(ctx.school_id!) : kind === 'sections' ? await academicRepository.findSections(ctx.school_id!) : kind === 'subjects' ? await academicRepository.findSubjects(ctx.school_id!) : [];
  const locations = kind === 'staff' ? await locationRepository.findBySchoolId(ctx.school_id!) : [];
  const pgStaffCodes = kind === 'staff' && isPostgresDatabaseActive() ? new Set((await getDatabaseClient().query<{ employee_code: string }>('SELECT employee_code FROM staff_profiles WHERE school_id=$1', [ctx.school_id])).rows.map(row => norm(row.employee_code))) : null;
  const seen = new Set<string>();
  const seenEmails = new Set<string>();
  const checks = [];
  for (let offset = 0; offset < rows.length; offset += 50) {
    for (const [index, row] of rows.slice(offset, offset + 50).entries()) {
      const values = Object.fromEntries(config.fields.map(f => [f.key, mapping[f.key] ? (row[mapping[f.key]] || '').trim() : ''])) as Record<string,string>;
      const errors: string[] = [];
      for (const f of config.fields) { if (f.required && !values[f.key]) errors.push(`${f.label} wajib diisi`); if (values[f.key].length > f.max) errors.push(`${f.label} maksimal ${f.max} karakter`); }
      const identifier = kind === 'staff' ? values.employee_code : values.code;
      if (identifier) {
        if (seen.has(norm(identifier))) errors.push('Kode duplikat dalam file');
        seen.add(norm(identifier));
        if (kind === 'staff' ? (pgStaffCodes ? pgStaffCodes.has(norm(identifier)) : !!(await profileRepository.getStaffProfileByEmployeeCode(ctx.school_id!, identifier))) : existing.some(item => norm(item.code) === norm(identifier))) errors.push('Kode sudah terdaftar');
      }
      if (kind === 'staff') {
        const loc = locations.find(l => [l.id,l.location_code,l.location_name].some(v => v && norm(v) === norm(values.location_id)));
        if (values.location_id && (!loc || loc.status !== 'ACTIVE')) errors.push('Cabang tidak ditemukan atau tidak aktif');
        if (loc && !scopeAllows(ctx, config.permission, loc.id)) errors.push('Cabang di luar akses pengguna');
        if (loc) values.location_id = loc.id;
        if (values.user_type_code && !['TEACHER','STAFF'].includes(values.user_type_code.toUpperCase())) errors.push('Jenis Pegawai harus TEACHER atau STAFF');
        values.user_type_code = values.user_type_code.toUpperCase();
        if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.push('Email tidak valid');
        if (values.email) { if (seenEmails.has(norm(values.email))) errors.push('Email duplikat dalam file'); seenEmails.add(norm(values.email)); }
        if (values.joining_date && (!/^\d{4}-\d{2}-\d{2}$/.test(values.joining_date) || Number.isNaN(Date.parse(values.joining_date)) || new Date(values.joining_date).toISOString().slice(0,10) !== values.joining_date)) errors.push('Tanggal Bergabung tidak valid');
      }
      if (kind === 'classes' && values.numeric_order && (!/^\d{1,4}$/.test(values.numeric_order) || Number(values.numeric_order) > 9999)) errors.push('Urutan harus 0–9999');
      checks.push({ row: offset + index + 2, values, errors });
    }
  }
  return checks;
}
async function atomic(kind: SmartKind, ctx: UserContext, values: Record<string,string>) {
  if (isPostgresDatabaseActive()) return getDatabaseClient().queryOne('SELECT smart_master_import_atomic($1::uuid,$2::uuid,$3::text,$4::jsonb) AS id', [ctx.school_id, ctx.user_id, kind, JSON.stringify(values)]);
  if (isSupabaseDatabaseActive()) { const client = getSupabaseClient(); if (!client) throw new Error('Database tidak tersedia'); const { error } = await client.rpc('smart_master_import_atomic', { p_school: ctx.school_id, p_actor: ctx.user_id, p_kind: kind, p_data: values }); if (error) throw error; return; }
  return getMemoryDbClient().withTransaction(async () => {
    if (kind === 'staff') {
      const username = `imp.${createHash('sha256').update(`${ctx.school_id}:${values.employee_code}`).digest('hex').slice(0,24)}`;
      return peopleService.createStaff(ctx.school_id!, { ...values, first_name: values.first_name, employee_code: values.employee_code, username, email: values.email || `${username}@staff.sms.internal`, location_ids: [values.location_id], create_login_access: false, user_type_code: values.user_type_code as 'TEACHER' | 'STAFF' }, ctx.user_id);
    }
    if (kind === 'classes') return academicService.createClass(ctx.school_id!, { code: values.code, name: values.name, display_name: values.display_name || values.name, numeric_order: Number(values.numeric_order || 0) }, ctx);
    if (kind === 'sections') return academicService.createSection(ctx.school_id!, { code: values.code, name: values.name }, ctx);
    return academicService.createSubject(ctx.school_id!, { code: values.code, name: values.name, short_name: values.short_name, description: values.description }, ctx);
  });
}
export async function executeSmartRows(ctx: UserContext, kind: SmartKind, rows: ImportRow[], mapping: Record<string,string>) {
  const fingerprint = createHash('sha256').update(JSON.stringify([ctx.school_id,kind,rows,mapping])).digest('hex');
  if (active.has(fingerprint)) throw new Error('Import yang sama sedang diproses');
  active.add(fingerprint);
  try {
    const checks = await validateSmartRows(ctx, kind, rows, mapping);
    const result: { row: number; status: string; errors: string[] }[] = [];
    for (let offset = 0; offset < checks.length; offset += 50) {
      for (const check of checks.slice(offset, offset + 50)) {
        if (check.errors.length) { result.push({ row: check.row, status: 'failed', errors: check.errors }); continue; }
        try { await atomic(kind, ctx, check.values); result.push({ row: check.row, status: 'success', errors: [] }); }
        catch (error: any) { result.push({ row: check.row, status: 'failed', errors: [error.message || 'Gagal menyimpan'] }); }
      }
    }
    return { result, success: result.filter(r => r.status === 'success').length, failed: result.filter(r => r.status === 'failed').length };
  } finally { active.delete(fingerprint); }
}
const xml = (v: string) => v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const col = (n: number) => { let s=''; for (n++; n; n=Math.floor((n-1)/26)) s=String.fromCharCode(65+(n-1)%26)+s; return s; };
function sheet(rows: string[][]) { return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>`<c r="${col(j)}${i+1}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`; }
export function createSmartTemplate(kind: SmartKind, references: string[][] = []): Buffer {
  return createTemplate(getSmartKind(kind).fields, references);
}
export function createTemplate(fields: readonly Field[], references: string[][] = []): Buffer {
  const files: Record<string,Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/><sheet name="Petunjuk" sheetId="2" r:id="rId2"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(sheet([fields.map(f=>f.label)])),
    'xl/worksheets/sheet2.xml': strToU8(sheet([['Petunjuk Pengisian','Status','Contoh fiktif','Referensi'],...fields.map(f=>[f.label,f.required?'Wajib':'Opsional',f.example,f.hint||'']),['Contoh hanya di sheet Petunjuk. Isi data nyata di sheet Data.','','',''],...references])),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}
