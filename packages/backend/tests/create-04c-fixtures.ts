import { mkdirSync, writeFileSync } from 'node:fs';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import { createSmartTemplate, createTemplate } from '../src/services/smart-import.service.js';
import { studentFields } from '../src/services/student-import.service.js';

const dir = 'packages/backend/tests/fixtures/04c';
mkdirSync(dir, { recursive: true });
function xlsx(name: string, template: Buffer, rows: string[][]) {
  const files = unzipSync(template);
  const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const xml = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row, i) => `<row r="${i + 1}">${row.map((value, j) => `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t>${esc(value)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  files['xl/worksheets/sheet1.xml'] = strToU8(xml);
  writeFileSync(`${dir}/${name}`, Buffer.from(zipSync(files)));
}
xlsx('own-class-columns.xlsx', createSmartTemplate('classes'), [['Kode Lokal', 'Nama Kelas'], ['QA-BROWSER-C1', 'QA Browser Kelas']]);
xlsx('own-student-columns.xlsx', createTemplate(studentFields.map(field => ({ ...field, max: 2000, example: 'Fiktif' }))), [
  ['Nomor Siswa Lokal', 'Nama Siswa', 'Cabang', 'Tahun Ajaran', 'Kelas', 'Rombel'],
  ['QA-BROWSER-S1', 'Siswa Browser QA', 'DEL-MAIN', 'QA mxfhfidj', 'QA Kelas mxfhfidj', 'QA Rombel mxfhfidj'],
]);
