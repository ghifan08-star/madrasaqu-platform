import React, { useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { isDemoModeActive, getDemoData, DEMO_BRANCHES } from '../../demo/demoSandbox.js';
import { Modal } from '../../components/common/Modal.js';
import { Button } from '../../components/common/Button.js';
import { demoTemplate } from '../import/demoTemplate.js';
import { previewImport, executeImport } from '../import/chunkedImport.js';

type Mapping = Record<string, string>;
type Row = Record<string, string>;
type Check = { row: number; values: Record<string, string>; errors: string[] };
const fields = [
  ['admission_number', 'Nomor Induk', 'nis', 'nisn', 'no induk'],
  ['first_name', 'Nama Depan', 'nama', 'nama siswa'],
  ['last_name', 'Nama Belakang'],
  ['location_id', 'Cabang', 'lokasi', 'kampus'],
  ['academic_session', 'Tahun Ajaran', 'tahun akademik'],
  ['class_name', 'Kelas', 'class'],
  ['section_name', 'Rombel', 'rombongan belajar'],
  ['email', 'Email', 'surel'],
  ['phone', 'Telepon', 'no hp'],
  ['admission_date', 'Tanggal Masuk'],
];
const required = new Set(['admission_number', 'first_name', 'location_id', 'academic_session', 'class_name', 'section_name']);
const normalize = (text: string) => text.trim().toLocaleLowerCase('id-ID').replace(/[\s_-]+/g, ' ');
const steps = ['Upload', 'Pemetaan', 'Validasi & Preview', 'Konfirmasi', 'Hasil'];

function checkDemoArchive(bytes: ArrayBuffer) {
  const view = new DataView(bytes);
  let end = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('Arsip XLSX tidak valid');
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true), total = 0;
  if (!count || count > 150 || offset + view.getUint32(end + 12, true) > bytes.byteLength) throw new Error('XLSX terlalu kompleks');
  for (let i = 0; i < count; i++) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) throw new Error('Arsip XLSX tidak valid');
    const flags = view.getUint16(offset + 8, true), method = view.getUint16(offset + 10, true);
    const packed = view.getUint32(offset + 20, true), size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    if ((flags & 1) || ![0, 8].includes(method) || packed === 0xffffffff || size === 0xffffffff || nameLength > 200 || name.startsWith('/') || name.includes('..') || name.includes('\\')) throw new Error('Arsip XLSX tidak aman');
    if (size > 1024 * 1024 && packed < size / 300) throw new Error('Kompresi XLSX tidak wajar');
    total += size;
    if (size > 10 * 1024 * 1024 || total > 16 * 1024 * 1024) throw new Error('Isi XLSX melebihi batas 16 MB');
    offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
}

export async function demoParse(file: File, fieldOptions: string[][] = fields): Promise<{ headers: string[]; rows: Row[]; mapping: Mapping }> {
  let matrix: string[][] = [];
  if (file.name.toLowerCase().endsWith('.xlsx')) {
    checkDemoArchive(await file.arrayBuffer());
    const readXlsxFile = (await import('read-excel-file/universal-single-thread')).default;
    const sheets = await readXlsxFile(file);
    if (!sheets.length || sheets.length > 4) throw new Error('XLSX harus berisi 1–4 sheet');
    matrix = sheets[0].data.map(row => row.map(cell => String(cell ?? '')));
    if (matrix.length > 2001 || matrix.some(row => row.length > 60)) throw new Error('XLSX maksimal 2.000 baris dan 60 kolom');
  } else {
    const source = await file.text();
    let row: string[] = [], cell = '', quoted = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === '"') { if (quoted && source[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
      else if (c === ',' && !quoted) { row.push(cell); cell = ''; }
      else if ((c === '\r' || c === '\n') && !quoted) { if (c === '\r' && source[i + 1] === '\n') i++; row.push(cell); matrix.push(row); row = []; cell = ''; }
      else cell += c;
      if (matrix.length > 2001) throw new Error('Maksimal 2.000 baris');
    }
    if (quoted) throw new Error('CSV tidak valid');
    if (cell || row.length) { row.push(cell); matrix.push(row); }
  }
  if (matrix.length < 2 || matrix.length > 2001) throw new Error('File harus berisi 1–2.000 baris data');
  if (matrix.some(row => row.length > 60 || row.some(cell => cell.length > 2000))) throw new Error('Kolom atau isi sel melebihi batas');
  const headers = matrix[0].map(value => value.trim().replace(/^\uFEFF/, ''));
  if (headers.length > 60 || headers.some(value => !value) || new Set(headers.map(normalize)).size !== headers.length) throw new Error('Header kosong atau ganda');
  const rows = matrix.slice(1).map(cells => Object.fromEntries(headers.map((header, index) => [header, (cells[index] || '').trim()])));
  const mapping = Object.fromEntries(fieldOptions.map(([key, ...names]) => [key, headers.find(header => [key, ...names].some(name => normalize(name) === normalize(header))) || '']));
  return { headers, rows, mapping };
}

export async function base64(file: File): Promise<string> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
  return data.split(',')[1] || '';
}

export function StudentImportWizard({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: () => void }) {
  const [step, setStep] = useState(0);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [checks, setChecks] = useState<Check[]>([]);
  const [result, setResult] = useState<{ row: number; status: string; errors: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const demo = isDemoModeActive();
  const move = (next: number) => { setStep(next); requestAnimationFrame(() => headingRef.current?.focus()); };
  const close = () => { if (!busy) { setStep(0); setRows([]); setError(''); onClose(); } };
  const downloadTemplate = async () => {
    try {
      const blob = demo ? demoTemplate(fields, [...required], [['Pilihan Cabang Aktif','Kode','Nama'],...DEMO_BRANCHES.map(b=>['Cabang',b.location_code,b.location_name])]) : await api.download('/people/students/import/template.xlsx');
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
      link.download = 'template-import-siswa.xlsx'; link.click(); URL.revokeObjectURL(link.href);
    } catch (cause: any) { setError(cause.message || 'Template tidak dapat diunduh'); }
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setError('');
    if (!/\.(csv|xlsx)$/i.test(file.name) || file.size > 5 * 1024 * 1024 || !file.size) { setError('Pilih CSV/XLSX maksimal 5 MB'); return; }
    setBusy(true);
    try {
      const parsed = demo ? await demoParse(file) : await api.post<{ headers: string[]; rows: Row[]; mapping: Mapping }>('/people/students/import/parse', { name: file.name, base64: await base64(file) });
      setHeaders(parsed.headers); setRows(parsed.rows); setMapping(parsed.mapping); setChecks([]); move(1);
    } catch (cause: any) { setError(cause.message || 'File tidak dapat dibaca'); }
    finally { setBusy(false); }
  };
  const preview = async () => {
    setBusy(true); setError('');
    try {
      const mapped = Object.values(mapping).filter(Boolean);
      if (new Set(mapped).size !== mapped.length) throw new Error('Satu kolom file tidak boleh dipakai untuk beberapa field');
      if (demo) {
        const demoData = getDemoData();
        const existing = new Set(demoData.students.map(item => normalize(item.student_profile.admission_number)));
        const seen = new Set<string>();
        const data = rows.map((row, index) => {
          const values = Object.fromEntries(fields.map(([key]) => [key, row[mapping[key]] || '']));
          const errors: string[] = [];
          for (const [key, label] of fields) if (required.has(key) && !values[key]) errors.push(`${label} wajib diisi`);
          const number = normalize(values.admission_number);
          if (number && (existing.has(number) || seen.has(number))) errors.push('Nomor Induk duplikat');
          seen.add(number);
          if (values.location_id && !DEMO_BRANCHES.some(branch => [branch.id, branch.location_code, branch.location_name].some(value => normalize(value) === normalize(values.location_id)))) errors.push('Cabang tidak ditemukan');
          if (values.academic_session && !demoData.sessions.some(session => [session.name, session.session_name, session.session_code].some(value => normalize(value) === normalize(values.academic_session)))) errors.push('Tahun Ajaran tidak ditemukan');
          if (values.class_name && !demoData.classes.some(cls => [cls.name, cls.class_name, cls.display_name].some(value => normalize(value) === normalize(values.class_name)))) errors.push('Kelas tidak ditemukan');
          if (values.section_name && !demoData.sections.some(section => [section.name, section.section_name].some(value => normalize(value) === normalize(values.section_name)))) errors.push('Rombel tidak ditemukan');
          if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.push('Format email tidak valid');
          if (values.admission_date && (!/^\d{4}-\d{2}-\d{2}$/.test(values.admission_date) || Number.isNaN(Date.parse(values.admission_date)) || new Date(values.admission_date).toISOString().slice(0, 10) !== values.admission_date)) errors.push('Tanggal Masuk tidak valid');
          return { row: index + 2, values, errors };
        });
        setChecks(data);
      } else {
        const data = await previewImport('/people/students/import/preview', rows, mapping, 'admission_number');
        setChecks(data);
      }
      move(2);
    } catch (cause: any) { setError(cause.message || 'Validasi gagal'); }
    finally { setBusy(false); }
  };
  const execute = async () => {
    setBusy(true); setError('');
    try {
      if (demo) {
        const outcome = [];
        for (const check of checks) {
          if (check.errors.length) { outcome.push({ row: check.row, status: 'failed', errors: check.errors }); continue; }
          const value = check.values;
          const identifier = value.admission_number.toLowerCase().replace(/[^a-z0-9]/g, '');
          await api.post('/people/students', { ...value, username: `imp.${identifier}`, email: value.email || `imp.${identifier}@student.sms.internal`, roll_number: '', location_id: DEMO_BRANCHES.find(branch => [branch.id, branch.location_code, branch.location_name].some(v => normalize(v) === normalize(value.location_id)))?.id });
          outcome.push({ row: check.row, status: 'success', errors: [] });
        }
        setResult(outcome);
      } else {
        const data = await executeImport('/people/students/import/execute', rows, mapping);
        setResult(data);
      }
      onImported(); move(4);
    } catch (cause: any) { setError(cause.message || 'Import gagal'); }
    finally { setBusy(false); }
  };
  const valid = checks.filter(check => !check.errors.length).length;
  return <Modal isOpen={open} onClose={close} title="Import Data Induk Siswa" subtitle="CSV atau XLSX · tanpa membuat akun dan tagihan" maxWidth="4xl">
    <nav aria-label="Tahapan import" className="mb-5"><ol className="flex flex-wrap gap-2 text-xs">{steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined} className={`rounded-full px-3 py-1.5 ${index === step ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{index + 1}. {label}</li>)}</ol></nav>
    <h4 ref={headingRef} tabIndex={-1} className="font-semibold text-slate-900 dark:text-slate-100 mb-3 outline-none">{steps[step]}</h4>
    {demo && <p className="mb-3 rounded-lg bg-amber-50 dark:bg-amber-950 p-3 text-sm">Mode Demo: import hanya mengubah data simulasi di browser.</p>}
    {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    {step === 0 && <div className="space-y-4"><p className="text-sm">Unduh template, isi maksimal 2.000 siswa, lalu pilih file maksimal 5 MB. Nomor Induk, nama, cabang, tahun ajaran, kelas, dan rombel wajib diisi.</p><Button type="button" variant="outline" onClick={downloadTemplate}>Unduh template XLSX</Button><label htmlFor="student-import-file" className="block text-sm font-medium">Pilih file CSV atau XLSX</label><input id="student-import-file" name="student-import-file" type="file" accept=".csv,.xlsx" disabled={busy} onChange={event => upload(event.target.files?.[0])} className="block w-full rounded-lg border p-3 text-sm" /></div>}
    {step === 1 && <div className="space-y-3"><p className="text-sm">Periksa pemetaan otomatis. Pilih kolom secara manual bila perlu.</p><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, label]) => <label key={key} className="block text-sm font-medium">{label}{required.has(key) ? ' *' : ''}<select value={mapping[key] || ''} onChange={event => setMapping({ ...mapping, [key]: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-2.5"><option value="">Tidak dipetakan</option>{headers.map(header => <option key={header} value={header}>{header}</option>)}</select></label>)}</div><div className="flex gap-2"><Button type="button" variant="secondary" onClick={() => move(0)}>Kembali</Button><Button type="button" loading={busy} onClick={preview}>Validasi data</Button></div></div>}
    {step === 2 && <div className="space-y-3">
      <p role="status" className="text-sm font-medium">{valid} valid · {checks.length - valid} tidak valid</p>
      <div className="max-h-72 overflow-auto rounded-lg border"><table className="min-w-[900px] w-full text-left text-sm">
        <thead><tr className="bg-slate-50 dark:bg-slate-800"><th className="p-2">Baris</th><th className="p-2">Nomor Induk</th><th className="p-2">Nama</th><th className="p-2">Cabang</th><th className="p-2">Tahun Ajaran</th><th className="p-2">Kelas / Rombel</th><th className="p-2">Status / Perbaikan</th></tr></thead>
        <tbody>{checks.map(check => <tr key={check.row} className="border-t"><td className="p-2">{check.row}</td><td className="p-2">{check.values.admission_number}</td><td className="p-2">{check.values.first_name}</td><td className="p-2">{rows[check.row - 2]?.[mapping.location_id] || check.values.location_id}</td><td className="p-2">{check.values.academic_session}</td><td className="p-2">{check.values.class_name} / {check.values.section_name}</td><td className="p-2">{check.errors.length ? check.errors.join('; ') : 'Valid'}</td></tr>)}</tbody>
      </table></div>
      <p className="text-xs">Baris tidak valid dilewati. Perbaiki file dan unggah ulang jika ingin menyertakannya.</p>
      <div className="flex gap-2"><Button type="button" variant="secondary" onClick={() => move(1)}>Kembali</Button><Button type="button" disabled={!valid} onClick={() => move(3)}>Lanjut konfirmasi</Button></div>
    </div>}
    {step === 3 && <div className="space-y-4"><p className="text-sm">Simpan {valid} siswa valid beserta penempatan pada cabang, tahun ajaran, kelas, dan rombel yang sudah tersedia? {checks.length - valid} baris tidak valid akan dilewati. Data existing tidak ditimpa.</p><div className="flex gap-2"><Button type="button" variant="secondary" onClick={() => move(2)}>Kembali</Button><Button type="button" loading={busy} onClick={execute}>Konfirmasi dan import</Button></div></div>}
    {step === 4 && <div className="space-y-3"><p role="status" className="text-sm font-medium">{result.filter(item => item.status === 'success').length} berhasil · {result.filter(item => item.status !== 'success').length} gagal</p>{result.filter(item => item.errors.length).map(item => <p key={item.row} className="text-sm text-red-700 dark:text-red-300">Baris {item.row}: {item.errors.join('; ')}</p>)}<Button type="button" onClick={close}>Selesai</Button></div>}
  </Modal>;
}
