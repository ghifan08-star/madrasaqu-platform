import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { seedInMemoryDatabase } from '../src/db/seed.js';
import { hashPassword } from '../src/utils/password.js';

const mem = getMemoryDbClient();

function startServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/api/v1` });
    });
  });
}

async function login(baseUrl: string, schoolId: string, userId: string, password: string) {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schoolId, userId, password }),
  });
  const body = (await res.json()) as any;
  assert.equal(res.status, 200, `Login failed for ${userId}: ${JSON.stringify(body)}`);
  const token = body.data?.token || body.data?.access_token;
  assert.ok(token, `Missing token in login response: ${JSON.stringify(body)}`);
  return token as string;
}

test('Final Product Stabilization & Acceptance Regression Suite (F-08, F-18, F-21, F-23, F-24, F-26, F-27, F-28, F-29)', async (t) => {
  await seedInMemoryDatabase();
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());

  const adminCred = (mem.findAll('user_credentials', (c: any) => c.username === 'admin.alhikmah') as any[])[0];
  const directorCred = (mem.findAll('user_credentials', (c: any) => c.username === 'kepala.alhikmah') as any[])[0];
  const teacherCred = (mem.findAll('user_credentials', (c: any) => c.username === 'guru.alhikmah') as any[])[0];
  const testPass = 'TestPass@12345';
  mem.update('user_credentials', adminCred.id, { password_hash: hashPassword(testPass) });
  mem.update('user_credentials', directorCred.id, { password_hash: hashPassword(testPass) });
  mem.update('user_credentials', teacherCred.id, { password_hash: hashPassword(testPass) });

  const adminToken = await login(baseUrl, 'MAK-ALH-001', 'admin.alhikmah', testPass);
  const directorToken = await login(baseUrl, 'MAK-ALH-001', 'kepala.alhikmah', testPass);
  const teacherToken = await login(baseUrl, 'MAK-ALH-001', 'guru.alhikmah', testPass);

  const schoolId = adminCred.school_id as string;
  const primaryLocationId = adminCred.location_id as string;

  // Create a custom Bendahara role with 6 fees permissions (ONE_LOCATION) and no users.view / no fees.refunds.create
  const bendaharaRoleId = crypto.randomUUID();
  const bendaharaUserId = crypto.randomUUID();
  const bendaharaUsername = `bendahara.uji.${Date.now()}`;
  const bendaharaPassword = 'Bendahara@123456';

  const allPerms = mem.findAll('permissions', () => true) as any[];
  const feePermCodes = [
    'fees.read',
    'fees.heads.create',
    'fees.structures.create',
    'fees.demands.create',
    'fees.payments.create',
    'fees.reports.export',
  ];
  const oneLocScope = (mem.findAll('data_scopes', (s: any) => s.code === 'ONE_LOCATION') as any[])[0];
  assert.ok(oneLocScope, 'ONE_LOCATION scope must exist');

  mem.insert('roles', {
    id: bendaharaRoleId,
    school_id: schoolId,
    code: `BENDAHARA_${Date.now()}`,
    name: 'Bendahara Uji',
    description: 'Custom role Bendahara dengan 6 izin keuangan Primary Location Only',
    is_system: false,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  for (const code of feePermCodes) {
    const perm = allPerms.find((p) => p.code === code);
    assert.ok(perm, `Permission ${code} must exist`);
    mem.insert('role_permissions', {
      id: crypto.randomUUID(),
      role_id: bendaharaRoleId,
      permission_id: perm.id,
      data_scope_id: oneLocScope.id,
      created_at: new Date().toISOString(),
    });
  }

  const staffType = (mem.findAll('user_types', (ut: any) => ut.code === 'STAFF') as any[])[0];
  mem.insert('users', {
    id: bendaharaUserId,
    school_id: schoolId,
    user_type_id: staffType.id,
    username: bendaharaUsername,
    email: `${bendaharaUsername}@alhikmah.test`,
    first_name: 'Bendahara',
    last_name: 'Uji',
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  mem.insert('user_roles', {
    id: crypto.randomUUID(),
    user_id: bendaharaUserId,
    role_id: bendaharaRoleId,
    school_id: schoolId,
    created_at: new Date().toISOString(),
  });
  mem.insert('user_location_access', {
    id: crypto.randomUUID(),
    user_id: bendaharaUserId,
    location_id: primaryLocationId,
    school_id: schoolId,
    is_primary: true,
    created_at: new Date().toISOString(),
  });
  mem.insert('user_credentials', {
    id: crypto.randomUUID(),
    user_id: bendaharaUserId,
    school_id: schoolId,
    location_id: primaryLocationId,
    school_id_code: 'MAK-ALH-001',
    username: bendaharaUsername,
    password_hash: hashPassword(bendaharaPassword),
    login_status: 'ACTIVE',
    is_super_admin: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const bendaharaToken = await login(baseUrl, 'MAK-ALH-001', bendaharaUsername, bendaharaPassword);

  await t.test('F-26: Bendahara (6 fees.* ONE_LOCATION) can read sessions, locations, classes, sections, and branch-scoped student enrollments without users.view', async () => {
    const [sessRes, locRes, clsRes, secRes, enrRes] = await Promise.all([
      fetch(`${baseUrl}/academics/sessions`, { headers: { Authorization: `Bearer ${bendaharaToken}` } }),
      fetch(`${baseUrl}/locations`, { headers: { Authorization: `Bearer ${bendaharaToken}` } }),
      fetch(`${baseUrl}/academics/classes`, { headers: { Authorization: `Bearer ${bendaharaToken}` } }),
      fetch(`${baseUrl}/academics/sections`, { headers: { Authorization: `Bearer ${bendaharaToken}` } }),
      fetch(`${baseUrl}/academics/student-enrollments?status=ENROLLED`, {
        headers: { Authorization: `Bearer ${bendaharaToken}` },
      }),
    ]);

    assert.equal(sessRes.status, 200);
    assert.equal(locRes.status, 200);
    assert.equal(clsRes.status, 200);
    assert.equal(secRes.status, 200);
    assert.equal(enrRes.status, 200);

    const enrBody = (await enrRes.json()) as any;
    assert.ok(Array.isArray(enrBody.data));
    // Verify minimal student projection (no email/phone PII leaked without users.view)
    if (enrBody.data.length > 0 && enrBody.data[0].student) {
      assert.equal(enrBody.data[0].student.email, undefined);
      assert.equal(enrBody.data[0].student.phone, undefined);
      assert.equal(enrBody.data[0].location_id, primaryLocationId);
    }

    // Verify Bendahara CANNOT access full user directory (/people/students) or role management
    const peopleRes = await fetch(`${baseUrl}/people/students`, {
      headers: { Authorization: `Bearer ${bendaharaToken}` },
    });
    assert.equal(peopleRes.status, 403);
  });

  await t.test('F-29: Bendahara without fees.refunds.create is rejected (403) with zero balance/refund mutation', async () => {
    const beforeRefunds = mem.findAll('fee_refunds', (r: any) => r.school_id === schoolId).length;
    const refundRes = await fetch(`${baseUrl}/fees/refunds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bendaharaToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        payment_id: crypto.randomUUID(),
        refund_amount: 10000,
        refund_mode: 'CASH',
        reason: 'Unauthorized refund attempt',
      }),
    });
    assert.equal(refundRes.status, 403);
    const afterRefunds = mem.findAll('fee_refunds', (r: any) => r.school_id === schoolId).length;
    assert.equal(afterRefunds, beforeRefunds);
  });

  await t.test('F-27: Teacher with ASSIGNED_CLASSES can read /timetables/history without 403 DATA_SCOPE_VIOLATION', async () => {
    const teacherRoleLinks = mem.findAll('user_roles', (ur: any) => ur.user_id === teacherCred.user_id) as any[];
    const assignedScope = (mem.findAll('data_scopes', (s: any) => s.code === 'ASSIGNED_CLASSES') as any[])[0];
    const ttReadPerm = allPerms.find((p) => p.code === 'timetable.read');
    if (teacherRoleLinks[0] && assignedScope && ttReadPerm) {
      const existing = mem.findAll(
        'role_permissions',
        (rp: any) => rp.role_id === teacherRoleLinks[0].role_id && rp.permission_id === ttReadPerm.id
      );
      if (existing.length === 0) {
        mem.insert('role_permissions', {
          id: crypto.randomUUID(),
          role_id: teacherRoleLinks[0].role_id,
          permission_id: ttReadPerm.id,
          data_scope_id: assignedScope.id,
          created_at: new Date().toISOString(),
        });
      }
    }

    const sessionsRes = await fetch(`${baseUrl}/academics/sessions`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    const sessionsBody = (await sessionsRes.json()) as any;
    const activeSessionId = sessionsBody.data?.[0]?.id;
    assert.ok(activeSessionId, 'Active session must exist');

    const histRes = await fetch(
      `${baseUrl}/timetables/history?sessionId=${activeSessionId}&locationId=${primaryLocationId}`,
      { headers: { Authorization: `Bearer ${teacherToken}` } }
    );
    assert.equal(histRes.status, 200);
  });

  await t.test('F-18: Teacher without admissions permissions is rejected (403) on /admissions/applications and /admissions/enquiries', async () => {
    const appRes = await fetch(`${baseUrl}/admissions/applications`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(appRes.status, 403);

    const enqRes = await fetch(`${baseUrl}/admissions/enquiries`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(enqRes.status, 403);
  });

  await t.test('F-28 & F-08: PPDB application preserves gender upon conversion and private document signed-url enforces path ownership', async () => {
    const sessRes = await fetch(`${baseUrl}/academics/sessions`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const sessBody = (await sessRes.json()) as any;
    const sessionId = sessBody.data[0].id;

    const clsRes = await fetch(`${baseUrl}/academics/classes`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const clsBody = (await clsRes.json()) as any;
    const classId = clsBody.data[0].id;

    const csRes = await fetch(`${baseUrl}/academics/class-sections?sessionId=${sessionId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const csBody = (await csRes.json()) as any;
    const matchingCs = csBody.data.find((cs: any) => cs.class_id === classId) || csBody.data[0];
    assert.ok(matchingCs, 'Class section must exist');

    const storagePath = `admissions/${schoolId}/test-doc-${Date.now()}.pdf`;
    const createAppRes = await fetch(`${baseUrl}/admissions/applications`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        academic_session_id: sessionId,
        class_id: matchingCs.class_id,
        section_id: matchingCs.section_id,
        student_first_name: 'Siswa Uji',
        student_last_name: 'Gender PPDB',
        gender: 'FEMALE',
        blood_group: 'O+',
        primary_contact_name: 'Wali Uji PPDB',
        primary_contact_phone: '081234567890',
        primary_contact_relation: 'MOTHER',
        documents: [{ name: 'KK.pdf', storage_path: storagePath, size: 1024, mime_type: 'application/pdf' }],
      }),
    });
    assert.equal(createAppRes.status, 201);
    const createdApp = ((await createAppRes.json()) as any).data;
    assert.equal(createdApp.gender, 'FEMALE');

    // F-08 negative test: forged storage_path not in application documents must be rejected (404)
    const badSignRes = await fetch(`${baseUrl}/admissions/applications/${createdApp.id}/documents/signed-url`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storage_path: `admissions/other-tenant/secret.pdf` }),
    });
    assert.equal(badSignRes.status, 404);

    // F-08 negative test: teacher cannot request signed URL
    const teacherSignRes = await fetch(`${baseUrl}/admissions/applications/${createdApp.id}/documents/signed-url`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${teacherToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storage_path: storagePath }),
    });
    assert.equal(teacherSignRes.status, 403);

    // Convert application to student
    const convertRes = await fetch(`${baseUrl}/admissions/applications/${createdApp.id}/convert`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        location_id: primaryLocationId,
        section_id: matchingCs.section_id,
        admission_number: `UAT-PPDB-${Date.now()}`,
      }),
    });
    assert.equal(convertRes.status, 200);
    const converted = ((await convertRes.json()) as any).data;
    const studentId = converted.student?.id || converted.application?.converted_student_id;
    assert.ok(studentId);

    // Verify student profile retains FEMALE (not N/A or O+)
    const profileRes = await fetch(`${baseUrl}/people/users/${studentId}/profile`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(profileRes.status, 200);
    const profileData = ((await profileRes.json()) as any).data;
    assert.equal(profileData.student_profile?.gender, 'FEMALE');
    assert.equal(profileData.student_profile?.blood_group, 'O+');
  });

  await t.test('F-23 & F-24: Calculated draft exam results and report card preserve authoritative class and section', async () => {
    const schoolAdminRole = (mem.findAll('roles', (r: any) => r.code === 'SCHOOL_ADMIN' && r.school_id === schoolId) as any[])[0];
    if (schoolAdminRole) {
      mem.insert('user_roles', {
        id: crypto.randomUUID(),
        user_id: directorCred.user_id,
        role_id: schoolAdminRole.id,
        school_id: schoolId,
        created_at: new Date().toISOString(),
      });
    }
    const schoolAdminToken = await login(baseUrl, 'MAK-ALH-001', 'kepala.alhikmah', testPass);

    const sessRes = await fetch(`${baseUrl}/academics/sessions`, {
      headers: { Authorization: `Bearer ${schoolAdminToken}` },
    });
    const sessBody = (await sessRes.json()) as any;
    const sessionId = sessBody.data[0].id;

    const enrRes = await fetch(`${baseUrl}/academics/student-enrollments?sessionId=${sessionId}&status=ENROLLED`, {
      headers: { Authorization: `Bearer ${schoolAdminToken}` },
    });
    const enrBody = (await enrRes.json()) as any;
    const sampleEnr = enrBody.data[0];
    assert.ok(sampleEnr, 'At least one enrolled student must exist');

    let exam: any;
    const existingExamsRes = await fetch(`${baseUrl}/exams?academicSessionId=${sessionId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const existingExams = ((await existingExamsRes.json()) as any).data || [];
    if (existingExams.length > 0) {
      exam = existingExams[0];
    } else {
      const examsService = (await import('../src/services/exams.service.js')).examsService;
      exam = await examsService.createExam(schoolId, {
        academic_session_id: sessionId,
        exam_name: 'Ujian Stabilisasi F-23',
        exam_code: `UAT-F23-${Date.now()}`,
        exam_type: 'TERM',
        start_date: '2026-12-15',
        end_date: '2026-12-20',
      } as any);
    }

    const calcRes = await fetch(
      `${baseUrl}/exams/results?examId=${exam.id}&academicSessionId=${sessionId}&locationId=${sampleEnr.location_id}&classId=${sampleEnr.class_id}&sectionId=${sampleEnr.section_id}`,
      { headers: { Authorization: `Bearer ${schoolAdminToken}` } }
    );
    assert.equal(calcRes.status, 200);
    const calcRows = (((await calcRes.json()) as any).data?.results || []) as any[];
    assert.ok(calcRows.length > 0);
    assert.ok(calcRows[0].class?.name, 'Calculated result must include authoritative class');
    assert.ok(calcRows[0].section?.name, 'Calculated result must include authoritative section');

    const rcRes = await fetch(
      `${baseUrl}/exams/report-card/${sampleEnr.student_user_id}?examId=${exam.id}&locationId=${sampleEnr.location_id}`,
      { headers: { Authorization: `Bearer ${schoolAdminToken}` } }
    );
    assert.equal(rcRes.status, 200);
    const rc = ((await rcRes.json()) as any).data;
    assert.equal(rc.is_published, false);
    assert.notEqual(rc.student.class_name, 'Kelas belum tersedia');
    assert.notEqual(rc.student.section_name, 'Rombel belum tersedia');
  });
});
