// ========================================================================
// People Routes
// Specialized views for Students, Staff, Designations, Taxonomy Masters
// ========================================================================

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { peopleService } from '../services/people.service.js';
import { storageService } from '../services/storage.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { tenantIsolationMiddleware } from '../middleware/tenant.middleware.js';
import { requirePermission } from '../middleware/authorize.middleware.js';
import { parseImportFile, validateStudentRows, executeStudentImport, studentFields } from '../services/student-import.service.js';
import { withImportGuard, ImportBusyError } from '../services/import-guard.js';
import { env } from '../config/env.js';
import { requireEntitlement } from '../middleware/entitlement.middleware.js';
import { createTemplate } from '../services/smart-import.service.js';
import { locationRepository } from '../repositories/location.repository.js';
import { academicRepository } from '../repositories/academic.repository.js';
import { getDatabaseClient, isPostgresDatabaseActive } from '../db/client.js';
import { visibleStudentIdsForTeacher } from '../services/teacher-student-scope.service.js';
import { userService } from '../services/user.service.js';

export const peopleRouter = Router();

peopleRouter.use(authMiddleware);
peopleRouter.use(tenantIsolationMiddleware);

function visiblePeopleInScope(req: Request, people: any[], teacherStudentIds: Set<string> | null = null): any[] {
  const context = req.userContext!;
  if (teacherStudentIds) people = people.filter(person => teacherStudentIds.has(person.id));
  if (context.is_super_admin) return people;
  const scope = context.permissions.find(permission => permission.code === 'users.view')?.scope_code;
  if (scope === 'OWN_RECORD') return people.filter(person => person.id === context.user_id);
  if (scope === 'ONE_LOCATION') return people.filter(person => person.locations?.some((location: any) => location.id === context.active_location_id));
  if (scope === 'SELECTED_LOCATIONS') return people.filter(person => person.locations?.some((location: any) => context.permitted_location_ids.includes(location.id)));
  return people;
}

// A bounded, minimal projection for workspace search. Never return a full person record.
peopleRouter.get('/search', (req, res, next) => requireEntitlement(req.query.kind === 'staff' ? 'staff' : 'students')(req, res, next), requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  const parsed = z.object({ q: z.string().trim().min(2).max(80), kind: z.enum(['students', 'staff']), page: z.coerce.number().int().min(1).max(20).default(1) }).strict().safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ success: false, error: { message: 'Pencarian tidak valid' } }); return; }
  const context = req.userContext!;
  if (!context.school_id) { res.status(403).json({ success: false, error: { message: 'Konteks sekolah diperlukan' } }); return; }
  const { q, kind, page } = parsed.data;
  const scope = context.permissions.find(permission => permission.code === 'users.view')?.scope_code;
  if (!context.is_super_admin && !scope) { res.status(403).json({ success: false, error: { message: 'Akses ditolak' } }); return; }
  const limit = 8;
  try {
    const teacherStudentIds = kind === 'students' ? await visibleStudentIdsForTeacher(context) : null;
    if (teacherStudentIds?.size === 0) { res.json({ success: true, data: [] }); return; }
    if (isPostgresDatabaseActive()) {
      const result = await getDatabaseClient().query<{ id: string; name: string; code: string | null }>(
        `SELECT u.id, concat_ws(' ', u.first_name, u.last_name) AS name,
          ${kind === 'students' ? 'sp.admission_number' : 'sp.employee_code'} AS code
         FROM users u JOIN user_types ut ON ut.id=u.user_type_id
         ${kind === 'students' ? 'JOIN student_profiles sp' : 'LEFT JOIN staff_profiles sp'} ON sp.user_id=u.id AND sp.school_id=u.school_id
         WHERE u.school_id=$1 AND u.deleted_at IS NULL
           AND ut.code ${kind === 'students' ? "= 'STUDENT'" : "IN ('TEACHER','STAFF','ADMIN','DIRECTOR')"}
           AND (concat_ws(' ',u.first_name,u.last_name) ILIKE $2 OR ${kind === 'students' ? 'sp.admission_number' : 'sp.employee_code'} ILIKE $2)
           AND ($3::text='ALL' OR ($3='OWN_RECORD' AND u.id=$4)
             OR ($3='ONE_LOCATION' AND EXISTS (
               SELECT 1 FROM ${kind === 'students' ? 'student_academic_enrollments e' : 'user_location_access e'}
               WHERE ${kind === 'students' ? 'e.student_user_id' : 'e.user_id'}=u.id AND e.school_id=u.school_id AND e.location_id=$5
               ${kind === 'students' ? 'AND e.deleted_at IS NULL' : ''}))
             OR ($3='SELECTED_LOCATIONS' AND EXISTS (
               SELECT 1 FROM ${kind === 'students' ? 'student_academic_enrollments e' : 'user_location_access e'}
               WHERE ${kind === 'students' ? 'e.student_user_id' : 'e.user_id'}=u.id AND e.school_id=u.school_id AND e.location_id=ANY($6::uuid[])
               ${kind === 'students' ? 'AND e.deleted_at IS NULL' : ''})))
           AND ($9::uuid[] IS NULL OR u.id=ANY($9::uuid[]))
         ORDER BY u.first_name, u.last_name, u.id LIMIT $7 OFFSET $8`,
        [context.school_id, `%${q.replace(/[\\%_]/g, '\\$&')}%`, context.is_super_admin || scope === 'ALL_LOCATIONS' || scope === 'ALL_SCHOOLS' ? 'ALL' : scope,
          context.user_id, context.active_location_id || null, context.permitted_location_ids, limit, (page - 1) * limit, teacherStudentIds ? [...teacherStudentIds] : null]
      );
      res.json({ success: true, data: result.rows }); return;
    }
    const list = kind === 'students' ? await peopleService.listStudents(context.school_id, { schoolId: context.school_id, search: q }) : await peopleService.listStaff(context.school_id, { schoolId: context.school_id, search: q });
    const visible = list.filter(person => {
      if (teacherStudentIds && !teacherStudentIds.has(person.id)) return false;
      if (context.is_super_admin || scope === 'ALL_SCHOOLS' || scope === 'ALL_LOCATIONS') return true;
      if (scope === 'OWN_RECORD') return person.id === context.user_id;
      if (scope === 'ONE_LOCATION') return person.locations?.some(location => location.id === context.active_location_id);
      if (scope === 'SELECTED_LOCATIONS') return person.locations?.some(location => context.permitted_location_ids.includes(location.id));
      return false;
    }).slice((page - 1) * limit, page * limit).map(person => ({ id: person.id, name: [person.first_name, person.last_name].filter(Boolean).join(' '), code: kind === 'students' ? person.student_profile?.admission_number : person.staff_profile?.employee_code }));
    res.json({ success: true, data: visible });
  } catch { res.status(500).json({ success: false, error: { message: 'Pencarian data gagal' } }); }
});

// ----------------------------------------------------------------------
// File & Document Upload (Real Supabase Storage Integration)
// ----------------------------------------------------------------------
peopleRouter.post('/upload', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { fileName, fileType, fileSize, base64Data, category } = req.body;
    const schoolId = req.userContext!.school_id;
    if (!schoolId) { res.status(403).json({ success: false, error: { message: 'Konteks sekolah diperlukan' } }); return; }

    const result = await storageService.uploadFile({
      schoolId,
      uploadedBy: req.userContext!.user_id,
      locationId: req.userContext!.active_location_id,
      category: category || 'documents',
      fileName: fileName || 'document.pdf',
      mimeType: fileType,
      base64Data,
      fileSize,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/storage/signed-url', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { storagePath, expiresInSeconds } = req.body;
    const schoolId = req.userContext?.school_id;
    if (!schoolId) {
      res.status(400).json({ success: false, error: { message: 'School ID required' } });
      return;
    }
    const signedUrl = await storageService.getSignedUrl(schoolId, req.userContext!.user_id, storagePath, expiresInSeconds);
    res.json({
      success: true,
      data: { signed_url: signedUrl },
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// Designations Master
// ----------------------------------------------------------------------
peopleRouter.get('/designations', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schoolId = req.userContext!.school_id!;
    const includeInactive = req.query.include_inactive === 'true';
    const list = await peopleService.listDesignations(schoolId, includeInactive);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/designations', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(50),
      name: z.string().min(2).max(100),
      description: z.string().optional(),
      display_order: z.number().int().optional(),
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createDesignation(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/designations/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateDesignation(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/designations/:id', requirePermission('users.delete'), async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await peopleService.deleteDesignation(
      req.userContext!.school_id!,
      req.params.id as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { deleted } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// User Categories & Subcategories Master
// ----------------------------------------------------------------------
peopleRouter.get('/categories', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const userType = req.query.user_type as string | undefined;
    const list = await peopleService.listCategories(req.userContext!.school_id!, userType);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/categories', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(50),
      name: z.string().min(2).max(100),
      applicable_user_type: z.string(),
      description: z.string().optional(),
      display_order: z.number().int().optional(),
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createCategory(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/categories/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateCategory(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/categories/:id', requirePermission('users.delete'), async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await peopleService.deleteCategory(
      req.userContext!.school_id!,
      req.params.id as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { deleted } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.get('/subcategories', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const categoryId = req.query.category_id as string | undefined;
    const list = await peopleService.listSubcategories(req.userContext!.school_id!, categoryId);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/subcategories', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      category_id: z.string().uuid(),
      code: z.string().min(2).max(50),
      name: z.string().min(2).max(100),
      description: z.string().optional(),
      display_order: z.number().int().optional(),
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createSubcategory(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/subcategories/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateSubcategory(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/subcategories/:id', requirePermission('users.delete'), async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await peopleService.deleteSubcategory(
      req.userContext!.school_id!,
      req.params.id as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { deleted } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// Tags & Labels Master
// ----------------------------------------------------------------------
peopleRouter.get('/tags', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const list = await peopleService.listTags(req.userContext!.school_id!);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/tags', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(50),
      name: z.string().min(2).max(100),
      color: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/).optional(),
      description: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createTag(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/tags/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateTag(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/tags/:id', requirePermission('users.delete'), async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await peopleService.deleteTag(
      req.userContext!.school_id!,
      req.params.id as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { deleted } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.get('/labels', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const list = await peopleService.listLabels(req.userContext!.school_id!);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/labels', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      code: z.string().min(2).max(50),
      name: z.string().min(2).max(100),
      color: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/).optional(),
      description: z.string().optional(),
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createLabel(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/labels/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateLabel(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/labels/:id', requirePermission('users.delete'), async (req: Request, res: Response): Promise<void> => {
  try {
    const deleted = await peopleService.deleteLabel(
      req.userContext!.school_id!,
      req.params.id as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { deleted } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// Specialized Operational Views: Students Master
// ----------------------------------------------------------------------
peopleRouter.get('/students/import/template', requirePermission('users.create'), (_req, res) => {
  const header = studentFields.map(field => field.label).join(',');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="template-import-siswa.csv"');
  res.send(`\uFEFF${header}\r\n`);
});

peopleRouter.get('/students/import/template.xlsx', requirePermission('users.create'), async (req, res) => {
  try {
    const school = req.userContext!.school_id!;
    const [locations,sessions,classes,sections] = await Promise.all([locationRepository.findBySchoolId(school),academicRepository.findSessions(school),academicRepository.findClasses(school),academicRepository.findSections(school)]);
    const scope = req.userContext!.permissions.find(permission => permission.code === 'users.create')?.scope_code;
    const visible = (id:string) => req.userContext!.is_super_admin || (scope !== 'OWN_RECORD' && (scope !== 'ONE_LOCATION' || id === req.userContext!.active_location_id) && (scope !== 'SELECTED_LOCATIONS' || req.userContext!.permitted_location_ids.includes(id)));
    const references = [
      ['Pilihan Aktif','Kode','Nama'],
      ...locations.filter(item => item.status === 'ACTIVE' && visible(item.id)).map(item => ['Cabang',item.location_code,item.location_name]),
      ...sessions.filter(item => item.status === 'ACTIVE').map(item => ['Tahun Ajaran',item.code,item.name]),
      ...classes.filter(item => item.status === 'ACTIVE').map(item => ['Kelas',item.code,item.name]),
      ...sections.filter(item => item.status === 'ACTIVE').map(item => ['Rombel',item.code,item.name]),
    ];
    const fields = studentFields.map(field => ({ ...field, max: 100, example: field.key === 'admission_number' ? 'NIS-001' : field.key === 'first_name' ? 'Aminah' : '', hint: field.key === 'location_id' ? 'Kode atau nama cabang aktif' : '' }));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="template-import-siswa.xlsx"');
    res.send(createTemplate(fields,references));
  } catch (error:any) { res.status(400).json({success:false,error:{message:error.message}}); }
});

peopleRouter.post('/students/import/parse', requirePermission('users.create'), async (req, res) => {
  try {
    const body = z.object({ name: z.string().min(1).max(100), base64: z.string().min(1).max(7000000) }).parse(req.body);
    res.json({ success: true, data: await withImportGuard(() => parseImportFile(body.name, body.base64)) });
  } catch (error: any) {
    const status = error instanceof ImportBusyError ? error.status : 400;
    res.status(status).json({ success: false, error: { ...(error instanceof ImportBusyError ? { code: error.code } : {}), message: error.message } });
  }
});

const getImportRequestSchema = () => z.object({
  rows: z.array(z.record(z.string().max(env.IMPORT_MAX_CELL))).min(1).max(Math.max(1, env.IMPORT_MAX_BATCH_ROWS)),
  mapping: z.record(z.string().max(80)),
});

peopleRouter.post('/students/import/preview', requirePermission('users.create'), async (req, res) => {
  try {
    const { rows, mapping } = getImportRequestSchema().parse(req.body);
    const checks = await withImportGuard(() => validateStudentRows(req.userContext!, rows, mapping));
    res.json({ success: true, data: { checks, valid: checks.filter(row => !row.errors.length).length, invalid: checks.filter(row => row.errors.length).length } });
  } catch (error: any) {
    const status = error instanceof ImportBusyError ? error.status : 400;
    res.status(status).json({ success: false, error: { ...(error instanceof ImportBusyError ? { code: error.code } : {}), message: error.message } });
  }
});

peopleRouter.post('/students/import/execute', requirePermission('users.create'), async (req, res) => {
  try {
    const { rows, mapping } = getImportRequestSchema().parse(req.body);
    res.json({ success: true, data: await withImportGuard(() => executeStudentImport(req.userContext!, rows, mapping)) });
  } catch (error: any) {
    const status = error instanceof ImportBusyError ? error.status : 400;
    res.status(status).json({ success: false, error: { ...(error instanceof ImportBusyError ? { code: error.code } : {}), message: error.message } });
  }
});

peopleRouter.get('/students', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schoolId = req.userContext!.school_id!;
    const filters = {
      schoolId,
      search: req.query.search as string | undefined,
      locationId: req.query.location_id as string | undefined,
      status: req.query.status as string | undefined,
      academicSession: req.query.academic_session as string | undefined,
      className: req.query.class_name as string | undefined,
      sectionName: req.query.section_name as string | undefined,
      house: req.query.house as string | undefined,
      stream: req.query.stream as string | undefined,
      medium: req.query.medium as string | undefined,
      admissionNumber: req.query.admission_number as string | undefined,
      categoryId: req.query.category_id as string | undefined,
      tagId: req.query.tag_id as string | undefined,
      labelId: req.query.label_id as string | undefined,
    };
    const students = await peopleService.listStudents(schoolId, filters);
    res.json({ success: true, data: visiblePeopleInScope(req, students, await visibleStudentIdsForTeacher(req.userContext!)) });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/students', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const rawBody = { ...req.body };
    const rawFirst = (rawBody.first_name || 'student').trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'student';
    const rawAdmission = (rawBody.admission_number || Date.now().toString().slice(-4)).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!rawBody.username || !rawBody.username.trim()) {
      rawBody.username = `${rawFirst}.${rawAdmission}`.slice(0, 50);
    }
    if (!rawBody.email || !rawBody.email.trim()) {
      rawBody.email = `${rawBody.username}@student.sms.internal`;
    }

    const schema = z.object({
      username: z.string().min(3).max(100),
      email: z.string().email(),
      phone: z.string().optional(),
      first_name: z.string().min(1).max(100),
      middle_name: z.string().optional(),
      last_name: z.string().optional(),
      profile_photo_url: z.string().optional(),
      password: z.string().optional(),
      location_id: z.string().uuid(),
      admission_number: z.string().min(1).max(50),
      roll_number: z.string().optional(),
      academic_session: z.string().min(4),
      class_name: z.string().min(1),
      section_name: z.string().optional(),
      stream: z.string().optional(),
      medium: z.string().optional(),
      house: z.string().optional(),
      gender: z.string().optional(),
      date_of_birth: z.string().optional(),
      blood_group: z.string().optional(),
      nationality: z.string().optional(),
      religion: z.string().optional(),
      category_name: z.string().optional(),
      address: z.string().optional(),
      admission_date: z.string().optional(),
      emergency_contact_name: z.string().optional(),
      emergency_contact_phone: z.string().optional(),
      create_login_access: z.boolean().optional(),
      login_password: z.string().optional(),
      login_status: z.enum(['ACTIVE', 'DISABLED']).optional(),
      category_ids: z.array(z.string().uuid()).optional(),
      subcategory_ids: z.array(z.string().uuid()).optional(),
      tag_ids: z.array(z.string().uuid()).optional(),
      label_ids: z.array(z.string().uuid()).optional(),
      previous_academic_records: z.array(z.object({
        academic_year: z.string().optional(),
        previous_school_name: z.string(),
        class_name: z.string().optional(),
        board: z.string().optional(),
        result: z.string().optional(),
        marks_grade: z.string().optional(),
        remarks: z.string().optional(),
        attachment_url: z.string().optional(),
      })).optional(),
      achievements: z.array(z.object({
        achievement_date: z.string().optional(),
        title: z.string(),
        category: z.string().optional(),
        level: z.string().optional(),
        award_position: z.string().optional(),
        description: z.string().optional(),
        attachment_url: z.string().optional(),
      })).optional(),
      documents: z.array(z.object({
        document_type: z.string(),
        document_name: z.string(),
        document_number: z.string().optional(),
        issue_date: z.string().optional(),
        expiry_date: z.string().optional(),
        file_url: z.string(),
        file_name: z.string().optional(),
        file_size: z.number().optional(),
        mime_type: z.string().optional(),
        remarks: z.string().optional(),
      })).optional(),
    }).superRefine((data, ctx) => {
      if (data.create_login_access) {
        const pwd = data.login_password || data.password;
        if (!pwd || pwd.length < 6) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Password must be at least 6 characters when login access is enabled',
            path: ['login_password'],
          });
        }
      }
    });
    const parsed = schema.parse(rawBody);
    const created = await peopleService.createStudent(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    const message = err instanceof z.ZodError
      ? err.issues.map(i => `${i.path.join('.') || 'field'}: ${i.message}`).join(', ')
      : err.message || 'Failed to create student';
    res.status(400).json({ success: false, error: { message } });
  }
});

peopleRouter.put('/students/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateStudent(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// Specialized Operational Views: Staff Master
// ----------------------------------------------------------------------
peopleRouter.get('/staff', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schoolId = req.userContext!.school_id!;
    const filters = {
      schoolId,
      search: req.query.search as string | undefined,
      locationId: req.query.location_id as string | undefined,
      status: req.query.status as string | undefined,
      designationId: req.query.designation_id as string | undefined,
      department: req.query.department as string | undefined,
      employeeCode: req.query.employee_code as string | undefined,
      categoryId: req.query.category_id as string | undefined,
      tagId: req.query.tag_id as string | undefined,
      labelId: req.query.label_id as string | undefined,
    };
    const staff = await peopleService.listStaff(schoolId, filters);
    res.json({ success: true, data: visiblePeopleInScope(req, staff) });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/staff', requirePermission('users.create'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      username: z.string().min(3).max(100),
      email: z.string().email(),
      phone: z.string().optional(),
      first_name: z.string().min(1).max(100),
      middle_name: z.string().optional(),
      last_name: z.string().optional(),
      profile_photo_url: z.string().optional(),
      password: z.string().optional(),
      create_login_access: z.boolean().optional(),
      login_password: z.string().optional(),
      login_status: z.enum(['ACTIVE', 'DISABLED']).optional(),
      user_type_code: z.enum(['TEACHER', 'STAFF', 'ADMIN']).optional(),
      role_id: z.string().uuid().optional(),
      role_ids: z.array(z.string().uuid()).optional(),
      location_ids: z.array(z.string().uuid()).min(1),
      primary_location_id: z.string().uuid().optional(),
      employee_code: z.string().min(1).max(50),
      designation_id: z.string().uuid().optional(),
      department: z.string().optional(),
      employment_type: z.enum(['PERMANENT', 'PROBATION', 'CONTRACT', 'PART_TIME', 'TEMPORARY']).optional(),
      joining_date: z.string().optional(),
      qualification: z.string().optional(),
      experience_years: z.number().int().optional(),
      gender: z.string().optional(),
      date_of_birth: z.string().optional(),
      address: z.string().optional(),
      confirmation_date: z.string().optional(),
      work_shift: z.string().optional(),
      emergency_contact_name: z.string().optional(),
      emergency_contact_phone: z.string().optional(),
      category_ids: z.array(z.string().uuid()).optional(),
      subcategory_ids: z.array(z.string().uuid()).optional(),
      tag_ids: z.array(z.string().uuid()).optional(),
      label_ids: z.array(z.string().uuid()).optional(),
      qualifications: z.array(z.object({
        education_level: z.string().optional(),
        qualification_name: z.string(),
        institution: z.string(),
        board_university: z.string().optional(),
        passing_year: z.number().optional(),
        marks_grade: z.string().optional(),
        specialization: z.string().optional(),
        certificate_url: z.string().optional(),
        remarks: z.string().optional(),
      })).optional(),
      experiences: z.array(z.object({
        organization: z.string(),
        designation: z.string(),
        from_date: z.string().optional(),
        to_date: z.string().optional(),
        duration: z.string().optional(),
        responsibilities: z.string().optional(),
        experience_letter_url: z.string().optional(),
        remarks: z.string().optional(),
      })).optional(),
      certifications: z.array(z.object({
        certification_name: z.string(),
        issuing_organization: z.string(),
        issue_date: z.string().optional(),
        expiry_date: z.string().optional(),
        credential_number: z.string().optional(),
        attachment_url: z.string().optional(),
        remarks: z.string().optional(),
      })).optional(),
      documents: z.array(z.object({
        document_type: z.string(),
        document_name: z.string(),
        document_number: z.string().optional(),
        issue_date: z.string().optional(),
        expiry_date: z.string().optional(),
        file_url: z.string(),
        file_name: z.string().optional(),
        file_size: z.number().optional(),
        mime_type: z.string().optional(),
        remarks: z.string().optional(),
      })).optional(),
    }).superRefine((data, ctx) => {
      if (data.create_login_access) {
        const pwd = data.login_password || data.password;
        if (!pwd || pwd.length < 6) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Password must be at least 6 characters when login access is enabled',
            path: ['login_password'],
          });
        }
      }
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createStaff(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/staff/:id', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateStaff(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// Specialized Operational Views: Parents / Guardians Master
// ----------------------------------------------------------------------
peopleRouter.get('/parents', requirePermission(['users.view', 'parents.view']), async (req: Request, res: Response): Promise<void> => {
  try {
    const schoolId = req.userContext!.school_id!;
    const filters = {
      search: req.query.search as string | undefined,
      locationId: req.query.location_id as string | undefined,
      status: req.query.status as string | undefined,
    };
    const parents = await peopleService.listParents(schoolId, filters);
    res.json({ success: true, data: parents });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/parents', requirePermission(['users.create', 'parents.manage']), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      username: z.string().min(3).max(100).optional(),
      email: z.string().email(),
      phone: z.string().optional(),
      first_name: z.string().min(1).max(100),
      middle_name: z.string().optional(),
      last_name: z.string().optional(),
      location_id: z.string().uuid().optional(),
      student_ids: z.array(z.string().uuid()).optional(),
      student_links: z.array(z.object({
        student_user_id: z.string().uuid(),
        relationship_type: z.string().optional(),
        is_emergency_contact: z.boolean().optional(),
      })).optional(),
      relationship_type: z.string().optional(),
      is_emergency_contact: z.boolean().optional(),
      create_login_access: z.boolean().optional(),
      login_password: z.string().min(6).optional(),
      login_status: z.enum(['ACTIVE', 'DISABLED']).optional(),
      category_ids: z.array(z.string().uuid()).optional(),
      subcategory_ids: z.array(z.string().uuid()).optional(),
      tag_ids: z.array(z.string().uuid()).optional(),
      label_ids: z.array(z.string().uuid()).optional(),
    }).superRefine((val, ctx) => {
      if (val.create_login_access) {
        if (!val.username || val.username.trim().length < 3) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Username minimal 3 karakter wajib diisi jika akses login dipilih',
            path: ['username'],
          });
        }
        if (!val.login_password || val.login_password.length < 6) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Password minimal 6 karakter wajib diisi jika akses login dipilih',
            path: ['login_password'],
          });
        }
      }
    });
    const parsed = schema.parse(req.body);
    const created = await peopleService.createParent(req.userContext!.school_id!, parsed, req.userContext!.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/parents/:id', requirePermission(['users.update', 'parents.manage']), async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = await peopleService.updateParent(
      req.userContext!.school_id!,
      req.params.id as string,
      req.body,
      req.userContext!.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.post('/parents/:id/students', requirePermission(['users.update', 'parents.manage']), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      student_user_id: z.string().uuid(),
      relationship_type: z.string().default('GUARDIAN'),
      is_emergency_contact: z.boolean().default(true),
    });
    const parsed = schema.parse(req.body);
    const result = await peopleService.linkParentStudent(
      req.userContext!.school_id!,
      req.params.id as string,
      parsed.student_user_id,
      parsed.relationship_type,
      parsed.is_emergency_contact,
      req.userContext!.user_id
    );
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.delete('/parents/:id/students/:studentId', requirePermission(['users.update', 'parents.manage']), async (req: Request, res: Response): Promise<void> => {
  try {
    const ok = await peopleService.unlinkParentStudent(
      req.userContext!.school_id!,
      req.params.id as string,
      req.params.studentId as string,
      req.userContext!.user_id
    );
    res.json({ success: true, data: { unlinked: ok } });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.get('/students/:id/parents', requirePermission(['users.view', 'parents.view']), async (req: Request, res: Response): Promise<void> => {
  try {
    const student = await userService.getUserById(req.params.id as string, req.userContext!);
    if (!student || student.user_type?.code !== 'STUDENT') { res.status(404).json({ success: false, error: { message: 'Siswa tidak ditemukan' } }); return; }
    const parents = await peopleService.getParentsForStudent(req.params.id as string);
    res.json({ success: true, data: parents });
  } catch (err: any) {
    res.status(403).json({ success: false, error: { message: err.message } });
  }
});

// ----------------------------------------------------------------------
// User Detailed Profile & Taxonomy Sync
// ----------------------------------------------------------------------
peopleRouter.get('/users/:id/profile', requirePermission('users.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await userService.getUserById(req.params.id as string, req.userContext!);
    if (!user) { res.status(404).json({ success: false, error: { message: 'Pengguna tidak ditemukan' } }); return; }
    const profile = await peopleService.getUserDetailedProfile(
      req.userContext!.is_super_admin ? null : req.userContext!.school_id,
      req.params.id as string
    );
    res.json({ success: true, data: profile });
  } catch (err: any) {
    res.status(403).json({ success: false, error: { message: err.message } });
  }
});

peopleRouter.put('/users/:id/taxonomy', requirePermission('users.update'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schema = z.object({
      category_ids: z.array(z.string().uuid()).optional(),
      subcategory_ids: z.array(z.string().uuid()).optional(),
      tag_ids: z.array(z.string().uuid()).optional(),
      label_ids: z.array(z.string().uuid()).optional(),
    });
    const parsed = schema.parse(req.body);
    await peopleService.syncUserTaxonomy(
      req.userContext!.school_id!,
      req.params.id as string,
      {
        categoryIds: parsed.category_ids,
        subcategoryIds: parsed.subcategory_ids,
        tagIds: parsed.tag_ids,
        labelIds: parsed.label_ids,
      },
      req.userContext!.user_id
    );
    res.json({ success: true, message: 'Taxonomy synced successfully' });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});
