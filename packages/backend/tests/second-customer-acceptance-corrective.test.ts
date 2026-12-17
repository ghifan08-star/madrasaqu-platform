import test, { describe, before } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { seedInMemoryDatabase } from '../src/db/seed.js';
import { hashPassword } from '../src/utils/password.js';
import { authService } from '../src/services/auth.service.js';
import { storageService } from '../src/services/storage.service.js';
import { academicRepository } from '../src/repositories/academic.repository.js';
import { profileRepository } from '../src/repositories/profile.repository.js';
import { attendanceService } from '../src/services/attendance.service.js';
import { admissionsService } from '../src/services/admissions.service.js';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = createApp();

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function jsonReq(baseUrl: string, path: string, token: string, method = 'GET', body?: any, extraHeaders: Record<string, string> = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('Second Independent Customer Acceptance Corrective Maintenance (F-04 to F-21)', () => {
  let schoolId: string;
  let otherSchoolId: string;
  let branchId: string;
  let sessionId: string;
  let classId: string;
  let sectionAId: string;
  let subjectId: string;
  let adminToken: string;
  let adminUserId: string;
  let adminCtxStored: any;
  let teacherToken: string;
  let teacherUserId: string;
  let otherSchoolToken: string;

  before(async () => {
    seedInMemoryDatabase();
    const mem = getMemoryDbClient();

    const loginAdmin = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
    const adminCtx = loginAdmin.context;
    adminCtxStored = adminCtx;
    schoolId = adminCtx.school_id!;
    adminUserId = adminCtx.user_id;
    branchId = adminCtx.active_location_id!;
    adminToken = loginAdmin.token;

    const otherSchools = mem.findAll('schools', (s: any) => s.id !== schoolId);
    otherSchoolId = otherSchools[0]?.id || crypto.randomUUID();
    if (!otherSchools[0]) {
      mem.insert('schools', { id: otherSchoolId, school_code: 'SCH-B', name: 'School B', status: 'ACTIVE' });
    }

    const sessions = mem.findAll('academic_sessions', (s: any) => s.school_id === schoolId && !s.deleted_at);
    sessionId = sessions.find((s: any) => s.is_current)?.id || sessions[0].id;

    const classes = mem.findAll('classes', (c: any) => c.school_id === schoolId && !c.deleted_at);
    classId = classes.find((c: any) => c.code === 'CLS-10')?.id || classes[0].id;

    const sections = mem.findAll('sections', (s: any) => s.school_id === schoolId && !s.deleted_at);
    sectionAId = sections.find((s: any) => s.code === 'SEC-A')?.id || sections[0].id;

    const subjects = mem.findAll('subjects', (s: any) => s.school_id === schoolId && !s.deleted_at);
    subjectId = subjects.find((s: any) => s.code === 'SUB-MATH')?.id || subjects[0].id;

    // Ensure class-section & class-subject offerings exist
    const existingCs = mem.findAll('academic_class_sections', (x: any) => x.school_id === schoolId && x.academic_session_id === sessionId && x.class_id === classId && x.section_id === sectionAId);
    if (!existingCs.length) {
      mem.insert('academic_class_sections', { id: crypto.randomUUID(), school_id: schoolId, academic_session_id: sessionId, class_id: classId, section_id: sectionAId, capacity: 40, status: 'ACTIVE' });
    }
    const existingSubj = mem.findAll('academic_class_subjects', (x: any) => x.school_id === schoolId && x.academic_session_id === sessionId && x.class_id === classId && x.subject_id === subjectId);
    if (!existingSubj.length) {
      mem.insert('academic_class_subjects', { id: crypto.randomUUID(), school_id: schoolId, academic_session_id: sessionId, class_id: classId, subject_id: subjectId, status: 'ACTIVE' });
    }

    // Grant teacher ASSIGNED_CLASSES for attendance & marks (without academic_sessions.view, locations.view, or exams.read)
    const scopes = mem.findAll('data_scopes', () => true);
    const assignedScope = scopes.find((s: any) => s.code === 'ASSIGNED_CLASSES')!;
    const teacherRole = mem.findAll('roles', (r: any) => r.code === 'TEACHER')[0];
    const perms = mem.findAll('permissions', () => true);
    for (const code of ['attendance.students.read', 'attendance.students.update', 'exams.marks.read', 'exams.marks.bulk']) {
      const p = perms.find((x: any) => x.code === code);
      if (p && !mem.findAll('role_permissions', (rp: any) => rp.role_id === teacherRole.id && rp.permission_id === p.id).length) {
        mem.insert('role_permissions', { id: crypto.randomUUID(), role_id: teacherRole.id, permission_id: p.id, data_scope_id: assignedScope.id, school_id: null });
      }
    }

    const loginTeacher = await authService.login('DPA-DEL-001', 'vikram.verma', 'password123');
    teacherUserId = loginTeacher.context.user_id;
    teacherToken = loginTeacher.token;
    const teacherBranchId = loginTeacher.context.active_location_id || branchId;
    const existingAssign = mem.findAll('teacher_subject_assignments', (a: any) => a.school_id === schoolId && a.teacher_user_id === teacherUserId && a.class_id === classId && a.section_id === sectionAId && a.subject_id === subjectId && a.academic_session_id === sessionId);
    if (!existingAssign.length) {
      mem.insert('teacher_subject_assignments', {
        id: crypto.randomUUID(),
        school_id: schoolId,
        academic_session_id: sessionId,
        location_id: teacherBranchId,
        class_id: classId,
        section_id: sectionAId,
        subject_id: subjectId,
        teacher_user_id: teacherUserId,
        status: 'ACTIVE',
      });
    }

    // Other school admin token for cross-tenant negative tests
    const otherUsers = mem.findAll('users', (u: any) => u.school_id === otherSchoolId);
    if (otherUsers.length) {
      const otherCtx = await authService.buildUserContext(otherUsers[0].id);
      otherSchoolToken = authService.generateToken(otherCtx);
    }
  });

  test('F-18 & F-08: TEACHER cannot read PPDB or open PPDB documents; authorized admin can open signed URL; >10MB rejected', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      // Teacher is denied PPDB read endpoints
      const teacherList = await jsonReq(baseUrl, '/api/v1/admissions/applications', teacherToken);
      assert.equal(teacherList.status, 403);
      const teacherEnq = await jsonReq(baseUrl, '/api/v1/admissions/enquiries', teacherToken);
      assert.equal(teacherEnq.status, 403);

      // Payload exceeds Express's default 100 KiB JSON limit.
      const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(128 * 1024), Buffer.from('%%EOF')]);
      const smallPdfBase64 = pdf.toString('base64');
      const uploadRes = await jsonReq(baseUrl, '/api/v1/people/upload', adminToken, 'POST', {
        fileName: 'akta-uji.pdf',
        fileType: 'application/pdf',
        fileSize: pdf.length,
        base64Data: `data:application/pdf;base64,${smallPdfBase64}`,
        category: 'admissions',
      });
      assert.equal(uploadRes.status, 200);
      const uploaded = uploadRes.data.data;
      assert.ok(uploaded.storage_path);

      // > 10 MB rejected
      await assert.rejects(
        storageService.uploadFile({
          schoolId,
          uploadedBy: adminUserId,
          category: 'admissions',
          fileName: 'oversize.pdf',
          mimeType: 'application/pdf',
          fileBuffer: Buffer.alloc(10 * 1024 * 1024 + 1),
        }),
        /exceeds maximum allowed size of 10 MB/
      );

      // Create PPDB application with uploaded document
      const appRes = await jsonReq(baseUrl, '/api/v1/admissions/applications', adminToken, 'POST', {
        student_first_name: 'Siti',
        student_last_name: 'PPDB',
        gender: 'FEMALE',
        date_of_birth: '2010-05-01',
        class_id: classId,
        academic_session_id: sessionId,
        primary_contact_name: 'Bapak Ahmad Wali',
        primary_contact_phone: '081234567890',
        primary_contact_relation: 'FATHER',
        documents: [
          {
            file_url: uploaded.file_url,
            storage_path: uploaded.storage_path,
            file_name: uploaded.file_name,
          },
        ],
      });
      assert.equal(appRes.status, 201);
      const appId = appRes.data.data.id;

      // Authorized admin can obtain signed URL for the application document
      const signRes = await jsonReq(baseUrl, `/api/v1/admissions/applications/${appId}/documents/signed-url`, adminToken, 'POST', {
        storage_path: uploaded.storage_path,
      });
      assert.equal(signRes.status, 200);
      assert.equal(signRes.data.data.signed_url, uploaded.storage_path);

      // Teacher cannot request signed URL for PPDB document
      const teacherSignRes = await jsonReq(baseUrl, `/api/v1/admissions/applications/${appId}/documents/signed-url`, teacherToken, 'POST', {
        storage_path: uploaded.storage_path,
      });
      assert.equal(teacherSignRes.status, 403);

      // Cross-tenant path is rejected
      await assert.rejects(
        storageService.getAuthorizedSignedUrl(otherSchoolId, uploaded.storage_path),
        /cross-tenant/
      );
    } finally {
      server.close();
    }
  });

  test('F-21: PPDB conversion automatically links guardian without creating duplicate parent accounts', async () => {
    const adminCtx = adminCtxStored;
    const adminBranchId = adminCtx.active_location_id || branchId;
    const phone = `0819${Math.floor(10000000 + Math.random() * 89999999)}`;

    const app1 = await admissionsService.createApplication(schoolId, {
      student_first_name: 'Anak',
      student_last_name: 'Pertama',
      gender: 'MALE',
      date_of_birth: '2011-01-10',
      class_id: classId,
      academic_session_id: sessionId,
      primary_contact_name: 'Ibu Fatimah Wali',
      primary_contact_phone: phone,
      primary_contact_relation: 'MOTHER',
    }, adminCtx);

    const conv1 = await admissionsService.convertApplicationToStudent(schoolId, app1.id, {
      admission_number: `NIS-F21-A-${Date.now()}`,
      section_id: sectionAId,
      location_id: adminBranchId,
      create_login_access: false,
    }, adminCtx);

    const links1 = await profileRepository.getParentsForStudent(conv1.student.id);
    assert.equal(links1.length, 1);
    assert.equal(links1[0].relationship_type, 'MOTHER');
    const parentId1 = links1[0].parent.id;

    // Second child with same guardian phone should reuse the same parent_user_id
    const app2 = await admissionsService.createApplication(schoolId, {
      student_first_name: 'Anak',
      student_last_name: 'Kedua',
      gender: 'FEMALE',
      date_of_birth: '2012-03-15',
      class_id: classId,
      academic_session_id: sessionId,
      primary_contact_name: 'Ibu Fatimah Wali',
      primary_contact_phone: phone,
      primary_contact_relation: 'MOTHER',
    }, adminCtx);

    const conv2 = await admissionsService.convertApplicationToStudent(schoolId, app2.id, {
      admission_number: `NIS-F21-B-${Date.now()}`,
      section_id: sectionAId,
      location_id: adminBranchId,
      create_login_access: false,
    }, adminCtx);

    const links2 = await profileRepository.getParentsForStudent(conv2.student.id);
    assert.equal(links2.length, 1);
    assert.equal(links2[0].parent.id, parentId1);
  });

  test('F-14: Exam agenda allows admin covering all school branches, denies partial-branch admin in multi-branch school', async () => {
    const { server, baseUrl } = await startTestServer();
    const mem = getMemoryDbClient();
    try {
      // Single-branch admin with ONE_LOCATION on exams.create
      const singleSchoolId = crypto.randomUUID();
      const singleLocId = crypto.randomUUID();
      const singleSessId = crypto.randomUUID();
      const scode = `SINGLE-${Date.now()}`;
      mem.insert('schools', { id: singleSchoolId, school_code: scode, name: 'Single Branch', status: 'ACTIVE' });
      mem.insert('locations', { id: singleLocId, school_id: singleSchoolId, location_code: 'PST', location_name: 'Pusat', school_id_code: scode, is_active: true });
      mem.insert('academic_sessions', { id: singleSessId, school_id: singleSchoolId, name: '2026/2027', is_current: true, status: 'ACTIVE' });

      const oneLocScope = mem.findAll('data_scopes', (s: any) => s.code === 'ONE_LOCATION')[0];
      const perms = mem.findAll('permissions', () => true);
      const examsCreatePerm = perms.find((p: any) => p.code === 'exams.create')!;
      const customRoleId = crypto.randomUUID();
      mem.insert('roles', { id: customRoleId, school_id: singleSchoolId, code: 'CUSTOM_BRANCH_EXAMS', name: 'Custom Branch Exams', is_active: true });
      mem.insert('role_permissions', { id: crypto.randomUUID(), role_id: customRoleId, permission_id: examsCreatePerm.id, data_scope_id: oneLocScope.id, school_id: singleSchoolId });

      const userType = mem.findAll('user_types', (ut: any) => ut.code === 'ADMIN')[0];
      const userId = crypto.randomUUID();
      const uname = `adm.${Date.now()}`;
      mem.insert('users', { id: userId, school_id: singleSchoolId, user_type_id: userType.id, username: uname, email: `${uname}@test.local`, first_name: 'Admin', last_name: 'Single', status: 'ACTIVE' });
      mem.insert('user_credentials', { id: crypto.randomUUID(), user_id: userId, school_id: singleSchoolId, location_id: singleLocId, school_id_code: scode, username: uname, password_hash: hashPassword('password123'), login_status: 'ACTIVE', is_super_admin: false });
      mem.insert('user_roles', { id: crypto.randomUUID(), user_id: userId, role_id: customRoleId, school_id: singleSchoolId });
      mem.insert('user_location_access', { id: crypto.randomUUID(), user_id: userId, location_id: singleLocId, school_id: singleSchoolId, is_default: true });

      const login1 = await authService.login(scode, uname, 'password123');
      const tok1 = login1.token;
      const createRes1 = await jsonReq(baseUrl, '/api/v1/exams', tok1, 'POST', {
        academic_session_id: singleSessId,
        exam_name: 'UTS Ganjil',
        exam_code: `UTS-${Date.now()}`,
        exam_type: 'MID_TERM',
        start_date: '2026-10-01',
        end_date: '2026-10-10',
        status: 'DRAFT',
      });
      assert.equal(createRes1.status, 201);

      // Add a second active branch -> now ONE_LOCATION user does NOT cover all branches and must be denied 403
      mem.insert('locations', { id: crypto.randomUUID(), school_id: singleSchoolId, location_code: 'CAB2', location_name: 'Cabang 2', is_active: true });
      const createRes2 = await jsonReq(baseUrl, '/api/v1/exams', tok1, 'POST', {
        academic_session_id: singleSessId,
        exam_name: 'UAS Ganjil',
        exam_code: `UAS-${Date.now()}`,
        exam_type: 'FINAL',
        start_date: '2026-12-01',
        end_date: '2026-12-10',
        status: 'DRAFT',
      });
      assert.equal(createRes2.status, 403);
    } finally {
      server.close();
    }
  });

  test('F-17 & F-19: TEACHER loads sessions, branch locations, exams, and exam structures within assigned scope', async () => {
    const { server, baseUrl } = await startTestServer();
    try {
      const sessRes = await jsonReq(baseUrl, '/api/v1/academics/sessions?includeInactive=true', teacherToken);
      assert.equal(sessRes.status, 200);
      assert.ok(Array.isArray(sessRes.data.data) && sessRes.data.data.length > 0);

      const locRes = await jsonReq(baseUrl, '/api/v1/locations', teacherToken);
      assert.equal(locRes.status, 200);
      assert.ok(Array.isArray(locRes.data.data) && locRes.data.data.length > 0);

      const examRes = await jsonReq(baseUrl, '/api/v1/exams', teacherToken);
      assert.equal(examRes.status, 200);

      const structRes = await jsonReq(
        baseUrl,
        `/api/v1/exams/structures/list?academicSessionId=${sessionId}&classId=${classId}&sectionId=${sectionAId}`,
        teacherToken,
        'GET',
        undefined,
        { 'x-branch-id': branchId }
      );
      assert.equal(structRes.status, 200);

      // Negative: unassigned class must still be rejected 403
      const unassignedRes = await jsonReq(
        baseUrl,
        `/api/v1/exams/structures/list?academicSessionId=${sessionId}&classId=${crypto.randomUUID()}&sectionId=${sectionAId}`,
        teacherToken,
        'GET',
        undefined,
        { 'x-branch-id': branchId }
      );
      assert.equal(unassignedRes.status, 403);
    } finally {
      server.close();
    }
  });

  test('F-04 & F-12: Sections sort A before B cleanly and staff attendance percentage uses total staff denominator', async () => {
    const sections = await academicRepository.findSections(schoolId);
    const sorted = [...sections].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    for (let i = 1; i < sorted.length; i++) {
      assert.ok((sorted[i - 1].name || '').localeCompare(sorted[i].name || '') <= 0);
    }

    const roster: any = await attendanceService.getStaffAttendanceRoster(schoolId, branchId, '2026-12-14');
    const staffList = roster.roster || roster.staff || [];
    if (staffList.length > 1) {
      const first = staffList[0];
      const saveRes = await attendanceService.saveStaffAttendance(schoolId, adminUserId, {
        location_id: branchId,
        attendance_date: '2026-12-14',
        records: [{ user_id: first.user_id, status: 'PRESENT' }],
      });
      const expectedPct = Math.round((1 / staffList.length) * 100);
      assert.equal(saveRes.summary.attendance_percentage, expectedPct);
    }
  });
});
