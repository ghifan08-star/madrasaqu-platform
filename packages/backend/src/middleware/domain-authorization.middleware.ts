import { Request, Response, NextFunction } from 'express';
import { requirePermission } from './authorize.middleware.js';
import { accessControlRepository } from '../repositories/access-control.repository.js';

/** Additional domain scopes supplement existing service ownership/enrollment checks. */
export function authorizeDomain(code: string | string[]) {
 const codes=Array.isArray(code)?code:[code];
 const resolveCode=(req:Request)=>{
  const perms=req.userContext?.permissions || [];
  const matched=codes.find(c=>perms.some(p=>p.code===c)) || codes[0];
  return matched==='communication.create' && req.path==='/draft' && req.body?.id ? 'communication.update' : matched;
 };
 return [(req:Request,res:Response,next:NextFunction)=>requirePermission(codes.map(c=>c==='communication.create' && req.path==='/draft' && req.body?.id ? 'communication.update' : c))(req,res,next), async(req: Request,res: Response,next: NextFunction): Promise<void> => {
  const deny=()=>{res.status(403).json({success:false,error:{code:'DATA_SCOPE_VIOLATION',message:'Operation outside authorized data scope'}});};
  try {
   const ctx=req.userContext!;
   const effective=resolveCode(req);
   const school=ctx.school_id || String(req.query.schoolId || req.body?.school_id || '');
   if(!school){deny();return;}
   const scope=ctx.is_super_admin?'ALL_LOCATIONS':ctx.permissions.find(p=>p.code===effective)?.scope_code;
   const broad=['ALL_LOCATIONS','ALL_SCHOOLS'].includes(scope || '');
   if(!broad && !['ONE_LOCATION','SELECTED_LOCATIONS','ALL_CLASSES','SELECTED_CLASSES','ASSIGNED_CLASSES'].includes(scope || '')){deny();return;}
   const allowed=scope==='ONE_LOCATION'?[ctx.active_location_id]:ctx.permitted_location_ids;
   const locations=await accessControlRepository.getScopeLocations(school);
   const valid=(id:unknown)=>typeof id==='string' && locations.some(l=>l.id===id) && (broad || allowed.includes(id));
   const selectors=[req.query.locationId,req.query.location_id,req.body?.locationId,req.body?.location_id].filter(v=>v!==undefined);
   if(selectors.some(v=>!valid(v)) || new Set(selectors).size>1){deny();return;}
   const branch=selectors[0] || (!broad?ctx.active_location_id:undefined);
   const references={academic_session_id:'academic_sessions',class_id:'classes',section_id:'sections',subject_id:'subjects'} as const;
   for(const [key,table] of Object.entries(references)) {
    const id=req.body?.[key];
    if(id!==undefined && id!==null && !await accessControlRepository.getScopedRecord(table,id,school)){deny();return;}
   }
   const domain=effective.split('.')[0];
   const id=req.params.id || req.body?.id;
   let object:any;
   if(domain==='timetable' && id) object=await accessControlRepository.getScopedRecord('timetable_master',String(id),school);
   if(domain==='exams' && id) object=req.path.startsWith('/structures')?await accessControlRepository.getScopedRecord('exam_structures',String(id),school):req.path.startsWith('/schedules')?await accessControlRepository.getScopedRecord('exam_schedules',String(id),school):await accessControlRepository.getScopedRecord('exam_master',String(id),school);
   if(domain==='communication' && id && !req.path.startsWith('/templates')) object=await accessControlRepository.getScopedRecord('communications',String(id),school);
   if(id && !(domain==='communication' && req.path.startsWith('/templates')) && (!object || (object.location_id ? !valid(object.location_id):!broad))){deny();return;}
   const isExamListRead=domain==='exams' && req.path==='/' && req.method==='GET';
   const isTimetableHistoryRead=domain==='timetable' && req.path==='/history' && req.method==='GET';
   if((scope === 'SELECTED_CLASSES' || scope === 'ASSIGNED_CLASSES') && !(domain==='attendance' && req.path==='/statuses') && !isExamListRead && !isTimetableHistoryRead) {
    const values = (camel:string,snake:string) => [req.query[camel],req.query[snake],req.body?.[camel],req.body?.[snake],object?.[snake]].filter(v=>v!==undefined && v!==null);
    const classes=values('classId','class_id'), sections=values('sectionId','section_id');
    if(!classes.length || classes.some(v=>typeof v!=='string') || new Set(classes).size!==1 || new Set(sections).size>1){deny();return;}
    const classId=classes[0], sectionId=sections[0];
    if(scope==='SELECTED_CLASSES') {
     const classesAllowed=await accessControlRepository.getUserClassAccess(ctx.user_id);
     const sectionsAllowed=await accessControlRepository.getUserSectionAccess(ctx.user_id);
     if(!classesAllowed.some(c=>c.class_id===classId) || (sectionsAllowed.length && (!sectionId || !sectionsAllowed.some(s=>s.section_id===sectionId)))){deny();return;}
    } else {
     const subjects=values('subjectId','subject_id');
     const sessions=[req.query.sessionId,req.query.academicSessionId,req.query.academic_session_id,req.body?.academicSessionId,req.body?.academic_session_id].filter(v=>v!==undefined);
     if(new Set(subjects).size>1 || new Set(sessions).size>1){deny();return;}
     const subject=subjects[0],session=sessions[0];
     if(domain==='exams' && !['/marks-roster','/marks/bulk','/structures/list'].includes(req.path)){deny();return;}
     const assignments=await accessControlRepository.getAssignedTeachingScope(ctx.user_id,school);
     if(!sectionId || !session || (domain==='exams' && req.path!=='/structures/list' && !subject) || !assignments.some(a=>a.location_id===branch && a.class_id===classId && a.section_id===sectionId && a.academic_session_id===session && (!subject || a.subject_id===subject))){deny();return;}
    }
    req.query.classId=String(classId);req.query.class_id=String(classId);
    if(sectionId){req.query.sectionId=String(sectionId);req.query.section_id=String(sectionId);}
    if(req.method!=='GET'){req.body.classId=classId;req.body.class_id=classId;if(sectionId){req.body.sectionId=sectionId;req.body.section_id=sectionId;}}
    // Only operations whose service actually applies class/section filters are eligible.
    const supported = domain==='attendance' && ['/students','/history'].includes(req.path)
      || domain==='exams' && ['/marks-roster','/marks/bulk','/results','/results/publish','/structures/list','/schedules/list'].includes(req.path)
      || domain==='timetable' && req.method==='GET' && ['/active'].includes(req.path);
    if(!supported){deny();return;}
   }
   // School-wide configuration has no branch isolation in its current service contract.
   const schoolWide=(domain==='communication' && (req.path.startsWith('/templates') || req.path.startsWith('/gateways')))
    || (domain==='exams' && (req.path==='/' || /^\/[0-9a-f-]{36}(\/status)?$/i.test(req.path))) ;
   const coversAllBranches=locations.length>0 && locations.every(l=>allowed.includes(l.id));
   if(schoolWide && req.method!=='GET' && !broad && !coversAllBranches){deny();return;}
   if(!broad && !schoolWide && !valid(branch)){deny();return;}
   if(branch){
    req.query.locationId=String(branch);req.query.location_id=String(branch);
    if(req.method!=='GET') {req.body.locationId=branch;req.body.location_id=branch;}
   }
   if(domain==='communication' && req.method!=='GET' && !req.path.startsWith('/templates') && !req.path.startsWith('/gateways')) {
    // Nested audience selectors must not widen the top-level branch. ALL/SPECIFIC_USERS
    // currently bypass branch filtering in the audience resolver; require school-wide scope.
    const audience=req.body?.audience_type || object?.audience_type;
    if(!broad && audience && !['STUDENTS','CLASS','SECTION','PARENTS','TEACHERS','STAFF'].includes(audience)){deny();return;}
    const filters=req.body?.audience_filters || object?.audience_filters || {};
    if(filters.location_id && !valid(filters.location_id)){deny();return;}
    if(!broad) req.body.audience_filters={...filters,location_id:branch};
   }
   next();
  }catch{deny();}
 }];
}
