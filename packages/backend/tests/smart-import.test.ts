import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import readXlsxFile from 'read-excel-file/universal-single-thread';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { parseSmartFile, validateSmartRows, executeSmartRows, createSmartTemplate } from '../src/services/smart-import.service.js';
import { previewBulkUpdate, executeBulkUpdate } from '../src/services/bulk-people.service.js';
import { IMPORT_MAX_BYTES } from '../src/services/student-import.service.js';
let server:any,base:string,token:string,ctx:any,location:any;
before(async()=>{const app=createApp();const login=await authService.login('DPA-DEL-001','rajesh.sharma','password123');token=login.token;ctx=login.context;location=getMemoryDbClient().findAll('locations',r=>r.school_id===ctx.school_id&&r.status==='ACTIVE')[0];server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));base=`http://127.0.0.1:${server.address().port}/api/v1/smart-import`;});
after(async()=>{if(server)await new Promise<void>(r=>server.close(r));});
const post=(path:string,body:unknown,auth=token)=>fetch(base+path,{method:'POST',headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
const cases=[
  {kind:'classes' as const,rows:[{Kode:'KLS-04B-001',Nama:'Kelas Fiktif'}],mapping:{code:'Kode',name:'Nama'}},
  {kind:'sections' as const,rows:[{Kode:'ROM-04B-001',Nama:'Fiktif'}],mapping:{code:'Kode',name:'Nama'}},
  {kind:'subjects' as const,rows:[{Kode:'MAP-04B-001',Nama:'Mapel Fiktif'}],mapping:{code:'Kode',name:'Nama'}},
  {kind:'staff' as const,rows:[{NIP:'PEG-04B-001',Nama:'Guru Fiktif',Cabang:''}],mapping:{employee_code:'NIP',first_name:'Nama',location_id:'Cabang',user_type_code:'Jenis'}},
];
test('template XLSX dua sheet: data kosong, petunjuk, contoh fiktif',async()=>{for(const item of cases){const bytes=createSmartTemplate(item.kind);const sheets=await readXlsxFile(bytes);assert.equal(sheets.length,2);assert.equal(sheets[0].data.length,1);assert.ok(sheets[1].data.length>2);const response=await fetch(`${base}/${item.kind}/template`,{headers:{Authorization:`Bearer ${token}`}});assert.equal(response.status,200);assert.match(response.headers.get('content-type')||'',/spreadsheet/);}});
test('alias otomatis, mapping manual, batas file dan 2.000 baris',async()=>{const csv='Kode,Nama\nKLS-CSV-001,Kelas CSV\n';const parsed=await parseSmartFile('classes','kelas.csv',Buffer.from(csv).toString('base64'));assert.equal(parsed.mapping.code,'Kode');assert.equal(parsed.rows.length,1);const manual=await validateSmartRows(ctx,'classes',[{CustomCode:'KLS-CUSTOM',CustomName:'Kelas Custom'}],{code:'CustomCode',name:'CustomName'});assert.equal(manual[0].errors.length,0);await assert.rejects(()=>parseSmartFile('classes','big.csv',Buffer.alloc(IMPORT_MAX_BYTES+1).toString('base64')));const many=Array.from({length:2000},(_,i)=>({Kode:`CAP-${i}`,Nama:`Kelas ${i}`}));const checks=await validateSmartRows(ctx,'classes',many,{code:'Kode',name:'Nama'});assert.equal(checks.length,2000);await assert.rejects(()=>validateSmartRows(ctx,'classes',[...many,{Kode:'OVER',Nama:'Lebih'}],{code:'Kode',name:'Nama'}));});
test('import empat modul, retry, duplikat, relasi tenant, dan tanpa akun',async()=>{for(const item of cases){if(item.kind==='staff'){item.rows[0].Cabang=location.location_code;(item.rows[0] as any).Jenis='TEACHER';}const preview=await validateSmartRows(ctx,item.kind,item.rows,item.mapping);assert.equal(preview[0].errors.length,0,JSON.stringify(preview[0].errors));const first=await executeSmartRows(ctx,item.kind,item.rows,item.mapping);assert.equal(first.success,1,JSON.stringify(first));const retry=await executeSmartRows(ctx,item.kind,item.rows,item.mapping);assert.equal(retry.success,0);const dup=await validateSmartRows(ctx,item.kind,[item.rows[0],item.rows[0]],item.mapping);assert.ok(dup[1].errors.some(e=>e.includes('duplikat')));}
 const staff=getMemoryDbClient().findAll('staff_profiles',r=>r.school_id===ctx.school_id&&r.employee_code==='PEG-04B-001')[0];assert.equal(getMemoryDbClient().findAll('user_credentials',r=>r.user_id===staff.user_id).length,0);const other=getMemoryDbClient().findAll('locations',r=>r.school_id!==ctx.school_id)[0];const wrong=await validateSmartRows(ctx,'staff',[{...cases[3].rows[0],Cabang:other.location_code}],cases[3].mapping);assert.ok(wrong[0].errors.some(e=>e.includes('Cabang')));
});
test('permission dan bulk update dengan CAS, scope, retry',async()=>{const deny=await post('/classes/preview',{rows:cases[0].rows,mapping:cases[0].mapping},'invalid');assert.equal(deny.status,401);const teacher=await authService.login('DPA-DEL-001','vikram.verma','password123');const forbidden=await post('/classes/preview',{rows:cases[0].rows,mapping:cases[0].mapping},teacher.token);assert.equal(forbidden.status,403);const restricted={...ctx,is_super_admin:false,permissions:[]};await assert.rejects(()=>validateSmartRows(restricted,'classes',cases[0].rows,cases[0].mapping));const rows=[{identifier:'PEG-04B-001',first_name:'Guru Baru'}];const checks=await previewBulkUpdate(ctx,'staff',rows);assert.equal(checks[0].errors.length,0,JSON.stringify(checks[0].errors));assert.equal(checks[0].old?.first_name,'Guru Fiktif');const first=await executeBulkUpdate(ctx,'staff',[{...rows[0],expected_updated_at:checks[0].expected_updated_at}]);assert.equal(first.success,1,JSON.stringify(first));const retry=await executeBulkUpdate(ctx,'staff',[{...rows[0],expected_updated_at:checks[0].expected_updated_at}]);assert.equal(retry.success,0);const notFound=await previewBulkUpdate(ctx,'staff',[{identifier:'OTHER-TENANT',first_name:'X'}]);assert.ok(notFound[0].errors.length);await assert.rejects(()=>previewBulkUpdate(restricted,'staff',rows));});
test('bulk siswa: preview nilai lama/baru, update, dan versi lama ditolak',async()=>{
 const profile=getMemoryDbClient().findAll('student_profiles',r=>r.school_id===ctx.school_id&&!!r.admission_number)[0];
 const rows=[{identifier:profile.admission_number,first_name:'Siswa Bulk QA'}];
 const preview=await previewBulkUpdate(ctx,'students',rows);
 assert.equal(preview[0].errors.length,0,JSON.stringify(preview[0].errors));
 assert.equal(preview[0].next?.first_name,'Siswa Bulk QA');
 const result=await executeBulkUpdate(ctx,'students',[{...rows[0],expected_updated_at:preview[0].expected_updated_at}]);
 assert.equal(result.success,1,JSON.stringify(result));
 const retry=await executeBulkUpdate(ctx,'students',[{...rows[0],expected_updated_at:preview[0].expected_updated_at}]);
 assert.equal(retry.failed,1);
 const denied=await post('/people/staff/bulk/preview',{rows:[{identifier:'EMP-001',first_name:'Denied'}]},'invalid');
 assert.equal(denied.status,401);
});
