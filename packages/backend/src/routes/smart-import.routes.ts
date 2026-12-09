import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { tenantIsolationMiddleware } from '../middleware/tenant.middleware.js';
import { requirePermission } from '../middleware/authorize.middleware.js';
import { getSmartKind, parseSmartFile, validateSmartRows, executeSmartRows, createSmartTemplate, type SmartKind } from '../services/smart-import.service.js';
import { withImportGuard, ImportBusyError } from '../services/import-guard.js';
import { env } from '../config/env.js';
import { previewBulkUpdate, executeBulkUpdate } from '../services/bulk-people.service.js';
import { locationRepository } from '../repositories/location.repository.js';
import { requireEntitlement } from '../middleware/entitlement.middleware.js';

export const smartImportRouter = Router();
smartImportRouter.use(authMiddleware, tenantIsolationMiddleware);
smartImportRouter.use((req, res, next) => {
  const segments = req.path.split('/').filter(Boolean);
  const kind = segments[0] === 'people' ? segments[1] : segments[0];
  const feature = kind === 'students' ? 'students' : kind === 'staff' ? 'staff' : 'academics';
  requireEntitlement(feature)(req, res, next);
});
smartImportRouter.param('kind', (req, res, next, raw) => { try { if (req.path.startsWith('/people/') && ['students','staff'].includes(raw)) return next(); getSmartKind(raw); next(); } catch { res.status(404).json({ success:false, error:{ message:'Modul import tidak dikenal' } }); } });
const permitted = (req: any, res: any, next: any) => requirePermission(getSmartKind(req.params.kind).permission)(req,res,next);
const getBatchLimit = () => Math.max(1, env.IMPORT_MAX_BATCH_ROWS);
const getBodySchema = () => z.object({ rows: z.array(z.record(z.string().max(env.IMPORT_MAX_CELL))).min(1).max(getBatchLimit()), mapping: z.record(z.string().max(80)) });
const getBulkRowsSchema = () => z.object({ rows: z.array(z.object({ identifier:z.string().max(50), first_name:z.string().max(100).optional(), last_name:z.string().max(100).optional(), phone:z.string().max(50).optional(), expected_updated_at:z.string().max(50).optional() }).strict()).min(1).max(getBatchLimit()) });
const sendError = (res: any, error: any) => {
  const status = error instanceof ImportBusyError ? error.status : 400;
  res.status(status).json({ success: false, error: { ...(error instanceof ImportBusyError ? { code: error.code } : {}), message: error.message } });
};
const bulkKind = (req:any,res:any,next:any) => ['students','staff'].includes(req.params.kind) ? next() : res.status(404).json({success:false,error:{message:'Modul bulk tidak dikenal'}});
smartImportRouter.post('/people/:kind/bulk/preview', bulkKind, requirePermission('users.update'), async(req,res)=>{
  try{const {rows}=getBulkRowsSchema().parse(req.body);res.json({success:true,data:{checks:await withImportGuard(()=>previewBulkUpdate(req.userContext!,req.params.kind as 'students'|'staff',rows))}});}
  catch(error:any){sendError(res,error);}
});
smartImportRouter.post('/people/:kind/bulk/execute', bulkKind, requirePermission('users.update'), async(req,res)=>{
  try{const {rows}=getBulkRowsSchema().parse(req.body);res.json({success:true,data:await withImportGuard(()=>executeBulkUpdate(req.userContext!,req.params.kind as 'students'|'staff',rows))});}
  catch(error:any){sendError(res,error);}
});
smartImportRouter.get('/:kind/template', permitted, async (req,res) => {
  try {
    const scope = req.userContext!.permissions.find(permission => permission.code === 'users.create')?.scope_code;
    const visible = (id:string) => req.userContext!.is_super_admin || (scope !== 'OWN_RECORD' && (scope !== 'ONE_LOCATION' || id === req.userContext!.active_location_id) && (scope !== 'SELECTED_LOCATIONS' || req.userContext!.permitted_location_ids.includes(id)));
    const references = req.params.kind === 'staff' ? [['Pilihan Cabang Aktif','Kode','Nama'],...(await locationRepository.findBySchoolId(req.userContext!.school_id!)).filter(loc => loc.status === 'ACTIVE' && visible(loc.id)).map(loc => ['Cabang',loc.location_code,loc.location_name])] : [];
    const data = createSmartTemplate(req.params.kind as SmartKind, references);
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition',`attachment; filename="template-import-${req.params.kind}.xlsx"`);
    res.send(data);
  } catch (error:any) { res.status(400).json({success:false,error:{message:error.message}}); }
});
smartImportRouter.post('/:kind/parse', permitted, async (req,res) => {
  try { const input=z.object({ name:z.string().min(1).max(100), base64:z.string().min(1).max(7000000) }).parse(req.body); res.json({ success:true, data:await withImportGuard(()=>parseSmartFile(req.params.kind as SmartKind,input.name,input.base64)) }); }
  catch (error:any) { sendError(res,error); }
});
smartImportRouter.post('/:kind/preview', permitted, async (req,res) => {
  try { const input=getBodySchema().parse(req.body); const checks=await withImportGuard(()=>validateSmartRows(req.userContext!,req.params.kind as SmartKind,input.rows,input.mapping)); res.json({success:true,data:{checks,valid:checks.filter(r=>!r.errors.length).length,invalid:checks.filter(r=>r.errors.length).length}}); }
  catch(error:any) { sendError(res,error); }
});
smartImportRouter.post('/:kind/execute', permitted, async (req,res) => {
  try { const input=getBodySchema().parse(req.body); res.json({success:true,data:await withImportGuard(()=>executeSmartRows(req.userContext!,req.params.kind as SmartKind,input.rows,input.mapping))}); }
  catch(error:any) { sendError(res,error); }
});
