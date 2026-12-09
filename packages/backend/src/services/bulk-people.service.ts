import { createHash } from 'node:crypto';
import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive } from '../db/client.js';
import { profileRepository } from '../repositories/profile.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import type { UserContext } from '../types/index.js';

type Kind='students'|'staff';
export type BulkUpdateRow={identifier:string;first_name?:string;last_name?:string;phone?:string;expected_updated_at?:string};
const active=new Set<string>();
function permission(ctx:UserContext,kind:Kind){if(!ctx.school_id||(!ctx.is_super_admin&&!ctx.permissions.some(p=>p.code==='users.update')))throw new Error('Izin users.update diperlukan');}
function allowedLocation(ctx:UserContext,locationIds:string[]){if(ctx.is_super_admin)return true;const scope=ctx.permissions.find(p=>p.code==='users.update')?.scope_code;return scope!=='OWN_RECORD'&&(scope!=='ONE_LOCATION'||locationIds.includes(ctx.active_location_id||''))&&(scope!=='SELECTED_LOCATIONS'||locationIds.some(id=>ctx.permitted_location_ids.includes(id)));}
async function lookup(ctx:UserContext,kind:Kind,identifier:string){
  if(isPostgresDatabaseActive())return getDatabaseClient().queryOne<{id:string;first_name:string;last_name:string|null;phone:string|null;updated_at:string;locations:string[]}>(`SELECT u.id,u.first_name,u.last_name,u.phone,u.updated_at::text AS updated_at,array_remove(array_agg(DISTINCT coalesce(ula.location_id,sae.location_id)::text),NULL) AS locations FROM users u JOIN ${kind==='students'?'student_profiles':'staff_profiles'} p ON p.user_id=u.id LEFT JOIN user_location_access ula ON ula.user_id=u.id AND ula.school_id=u.school_id LEFT JOIN student_academic_enrollments sae ON sae.student_user_id=u.id AND sae.school_id=u.school_id WHERE u.school_id=$1 AND u.deleted_at IS NULL AND lower(p.${kind==='students'?'admission_number':'employee_code'})=lower($2) GROUP BY u.id`,[ctx.school_id,identifier]);
  if(isSupabaseDatabaseActive()){
    const client=getSupabaseClient();if(!client)throw new Error('Database tidak tersedia');
    const table=kind==='students'?'student_profiles':'staff_profiles',col=kind==='students'?'admission_number':'employee_code';
    const {data:profile,error}=await client.from(table).select('user_id').eq('school_id',ctx.school_id!).ilike(col,identifier).maybeSingle();if(error)throw error;if(!profile)return null;
    const {data:user,error:userError}=await client.from('users').select('id,first_name,last_name,phone,updated_at').eq('id',profile.user_id).eq('school_id',ctx.school_id!).is('deleted_at',null).maybeSingle();if(userError)throw userError;if(!user)return null;
    const {data:locations,error:locError}=await client.from(kind==='students'?'student_academic_enrollments':'user_location_access').select('location_id').eq('school_id',ctx.school_id!).eq(kind==='students'?'student_user_id':'user_id',profile.user_id);if(locError)throw locError;
    return {...user,locations:(locations||[]).map(l=>l.location_id)};
  }
  const profile=kind==='students'?await profileRepository.getStudentProfileByAdmissionNo(ctx.school_id!,identifier):await profileRepository.getStaffProfileByEmployeeCode(ctx.school_id!,identifier);
  if(!profile)return null;const user=await userRepository.findById(profile.user_id,ctx.school_id);if(!user)return null;
  const locations=(getMemoryDbClient().findAll(kind==='students'?'student_academic_enrollments':'user_location_access',(row:any)=>row.school_id===ctx.school_id&&(kind==='students'?row.student_user_id:row.user_id)===user.id) as any[]).map(r=>r.location_id);
  return {id:user.id,first_name:user.first_name,last_name:user.last_name||null,phone:user.phone||null,updated_at:user.updated_at,locations};
}
export async function previewBulkUpdate(ctx:UserContext,kind:Kind,rows:BulkUpdateRow[]){
  permission(ctx,kind);if(!rows.length||rows.length>2000)throw new Error('Maksimal 2.000 baris');
  const seen=new Set<string>();const checks=[];
  for(let offset=0;offset<rows.length;offset+=50)for(const [index,row] of rows.slice(offset,offset+50).entries()){
    const errors:string[]=[];const key=row.identifier.trim().toLocaleLowerCase('id-ID');
    if(!key)errors.push('Identifier wajib diisi');if(seen.has(key))errors.push('Identifier duplikat dalam batch');seen.add(key);
    if(!['first_name','last_name','phone'].some(f=>row[f as keyof BulkUpdateRow]!==undefined))errors.push('Tidak ada perubahan');
    if(row.first_name!==undefined&&(!row.first_name.trim()||row.first_name.length>100))errors.push('Nama Depan wajib 1–100 karakter');
    if(row.last_name!==undefined&&row.last_name.length>100)errors.push('Nama Belakang maksimal 100 karakter');
    if(row.phone!==undefined&&row.phone.length>50)errors.push('Telepon maksimal 50 karakter');
    const old=key?await lookup(ctx,kind,row.identifier):null;
    if(key&&!old)errors.push('Data tidak ditemukan dalam sekolah');
    if(old&&!allowedLocation(ctx,old.locations))errors.push('Data di luar akses cabang');
    if(old&&row.expected_updated_at&&row.expected_updated_at!==String(old.updated_at))errors.push('Data berubah sejak preview');
    const before=old?{first_name:old.first_name,last_name:old.last_name||'',phone:old.phone||''}:{};
    const after={...before,...Object.fromEntries(['first_name','last_name','phone'].filter(f=>row[f as keyof BulkUpdateRow]!==undefined).map(f=>[f,row[f as keyof BulkUpdateRow]]))};
    checks.push({row:offset+index+2,identifier:row.identifier,old:before,next:after,expected_updated_at:old?String(old.updated_at):'',errors});
  }
  return checks;
}
export async function executeBulkUpdate(ctx:UserContext,kind:Kind,rows:BulkUpdateRow[]){
  const fingerprint=createHash('sha256').update(JSON.stringify([ctx.school_id,kind,rows])).digest('hex');if(active.has(fingerprint))throw new Error('Batch sedang diproses');active.add(fingerprint);
  try{const checks=await previewBulkUpdate(ctx,kind,rows);const result=[];
    for(const [i,check] of checks.entries()){
      const row=rows[i];const errors=[...check.errors];if(!row.expected_updated_at)errors.push('Versi data dari preview diperlukan');
      if(errors.length){result.push({row:check.row,status:'failed',errors});continue;}
      try{
        const data={identifier:row.identifier,expected_updated_at:row.expected_updated_at,changes:Object.fromEntries(['first_name','last_name','phone'].filter(f=>row[f as keyof BulkUpdateRow]!==undefined).map(f=>[f,row[f as keyof BulkUpdateRow]]))};
        if(isPostgresDatabaseActive())await getDatabaseClient().queryOne('SELECT smart_people_bulk_update_atomic($1::uuid,$2::uuid,$3::text,$4::jsonb) AS id',[ctx.school_id,ctx.user_id,kind,JSON.stringify(data)]);
        else if(isSupabaseDatabaseActive()){const client=getSupabaseClient();if(!client)throw new Error('Database tidak tersedia');const {error}=await client.rpc('smart_people_bulk_update_atomic',{p_school:ctx.school_id,p_actor:ctx.user_id,p_kind:kind,p_data:data});if(error)throw error;}
        else await getMemoryDbClient().withTransaction(async()=>{const current=await lookup(ctx,kind,row.identifier);if(!current||String(current.updated_at)!==row.expected_updated_at)throw new Error('Data berubah sejak preview');getMemoryDbClient().update('users',current.id,{...data.changes,updated_at:new Date().toISOString()});getMemoryDbClient().insert('audit_logs',{school_id:ctx.school_id,user_id:ctx.user_id,action:'UPDATE',module:kind==='students'?'STUDENTS':'PEOPLE',entity_name:kind,record_id:current.id,old_values:check.old,new_values:check.next});});
        result.push({row:check.row,status:'success',errors:[]});
      }catch(error:any){result.push({row:check.row,status:'failed',errors:[error.message||'Gagal menyimpan']});}
    }
    return{result,success:result.filter(r=>r.status==='success').length,failed:result.filter(r=>r.status==='failed').length};
  }finally{active.delete(fingerprint);}
}
