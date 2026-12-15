import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { peopleService } from '../src/services/people.service.js';
import { admissionsService } from '../src/services/admissions.service.js';
import { storageService } from '../src/services/storage.service.js';
import { profileRepository } from '../src/repositories/profile.repository.js';
import { hashPassword } from '../src/utils/password.js';

const PG_URL = process.env.DATABASE_URL || '';
const SHOULD_RUN = (process.env.MADRASAQU_LOCAL_PG_TEST === '1' || process.env.MADRASAQU_UAT_PG_TEST === '1') && PG_URL.includes('127.0.0.1');

function startServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function reqJson(baseUrl: string, urlPath: string, token: string, method = 'GET', body?: any, headers: Record<string, string> = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('PostgreSQL Release Gate — F-06, F-08, F-14, F-17, F-18, F-19, F-21 & Migration 061', { skip: !SHOULD_RUN }, () => {
  let pool: Pool;
  let schoolAId: string;
  let schoolACode: string;
  let schoolBId: string;
  let branchAId: string;
  let sessionAId: string;
  let classAId: string;
  let sectionAId: string;
  let subjectAId: string;
  let adminUserId: string;
  let adminCtxStored: any;
  let adminToken: string;
  let teacherUserId: string;
  let teacherToken: string;
  let noPermToken: string;

  before(async () => {
    pool = new Pool({ connectionString: PG_URL });

    // Create isolated tenant A & B fixtures in PG
    schoolAId = crypto.randomUUID();
    schoolACode = `PG-A-${Date.now()}`;
    schoolBId = crypto.randomUUID();
    branchAId = crypto.randomUUID();
    sessionAId = crypto.randomUUID();
    classAId = crypto.randomUUID();
    sectionAId = crypto.randomUUID();
    subjectAId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO schools (id, school_code, school_name, email, status) VALUES ($1, $2, 'PG Gate School A', $3, 'ACTIVE'), ($4, $5, 'PG Gate School B', $6, 'ACTIVE')`,
      [schoolAId, schoolACode, `a.${Date.now()}@test.local`, schoolBId, `PG-B-${Date.now()}`, `b.${Date.now()}@test.local`]
    );
    await pool.query(
      `INSERT INTO locations (id, school_id, location_code, location_name, school_id_code, status) VALUES ($1, $2, 'PST', 'Pusat A', $3, 'ACTIVE')`,
      [branchAId, schoolAId, schoolACode]
    );
    await pool.query(
      `INSERT INTO academic_sessions (id, school_id, name, code, start_date, end_date, is_current, status) VALUES ($1, $2, '2026/2027', $3, '2026-07-01', '2027-06-30', true, 'ACTIVE')`,
      [sessionAId, schoolAId, `TA-${Date.now()}`]
    );
    await pool.query(
      `INSERT INTO classes (id, school_id, name, code, display_name, status) VALUES ($1, $2, 'Kelas X', 'X', 'Kelas X', 'ACTIVE')`,
      [classAId, schoolAId]
    );
    await pool.query(
      `INSERT INTO sections (id, school_id, name, code, status) VALUES ($1, $2, 'Rombel A', 'A', 'ACTIVE')`,
      [sectionAId, schoolAId]
    );
    await pool.query(
      `INSERT INTO subjects (id, school_id, name, code, status) VALUES ($1, $2, 'Matematika', 'MTK', 'ACTIVE')`,
      [subjectAId, schoolAId]
    );
    await pool.query(
      `INSERT INTO academic_class_sections (school_id, academic_session_id, class_id, section_id, capacity, status) VALUES ($1, $2, $3, $4, 40, 'ACTIVE')`,
      [schoolAId, sessionAId, classAId, sectionAId]
    );
    await pool.query(
      `INSERT INTO academic_class_subjects (school_id, academic_session_id, class_id, subject_id, status) VALUES ($1, $2, $3, $4, 'ACTIVE')`,
      [schoolAId, sessionAId, classAId, subjectAId]
    );

    const adminType = (await pool.query(`SELECT id FROM user_types WHERE code = 'ADMIN' LIMIT 1`)).rows[0].id;
    const teacherType = (await pool.query(`SELECT id FROM user_types WHERE code = 'TEACHER' LIMIT 1`)).rows[0].id;
    const staffType = (await pool.query(`SELECT id FROM user_types WHERE code = 'STAFF' LIMIT 1`)).rows[0].id;

    adminUserId = crypto.randomUUID();
    const adminUname = `pg.admin.${Date.now()}`;
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status) VALUES ($1, $2, $3, $4, $5, 'PG', 'Admin', 'ACTIVE')`,
      [adminUserId, schoolAId, adminType, adminUname, `${adminUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [adminUserId, schoolAId, branchAId, schoolACode, adminUname, hashPassword('password123')]
    );
    const schoolAdminRoleId = (await pool.query(`SELECT id FROM roles WHERE code = 'SCHOOL_ADMIN' LIMIT 1`)).rows[0].id;
    await pool.query(`INSERT INTO user_roles (user_id, role_id, school_id) VALUES ($1, $2, $3)`, [adminUserId, schoolAdminRoleId, schoolAId]);
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [adminUserId, branchAId, schoolAId]);

    // Ensure SCHOOL_ADMIN has exams.create (ONE_LOCATION) & users.create & academics.manage for gate testing
    const oneLocScopeId = (await pool.query(`SELECT id FROM data_scopes WHERE code = 'ONE_LOCATION' LIMIT 1`)).rows[0].id;
    for (const code of ['exams.create', 'exams.read', 'exams.structures.create', 'users.create', 'users.view', 'academics.manage', 'academics.view']) {
      const permRes = await pool.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      if (permRes.rows[0]) {
        await pool.query(
          `INSERT INTO role_permissions (role_id, permission_id, data_scope_id, school_id)
           SELECT $1, $2, $3, NULL WHERE NOT EXISTS (SELECT 1 FROM role_permissions WHERE role_id = $1 AND permission_id = $2)`,
          [schoolAdminRoleId, permRes.rows[0].id, oneLocScopeId]
        );
      }
    }

    const adminLogin = await authService.login(schoolACode, adminUname, 'password123');
    adminCtxStored = adminLogin.context;
    adminToken = adminLogin.token;

    // Teacher with ASSIGNED_CLASSES (without academic_sessions.view, locations.view, or exams.read)
    teacherUserId = crypto.randomUUID();
    const teacherUname = `pg.teacher.${Date.now()}`;
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status) VALUES ($1, $2, $3, $4, $5, 'PG', 'Guru', 'ACTIVE')`,
      [teacherUserId, schoolAId, teacherType, teacherUname, `${teacherUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [teacherUserId, schoolAId, branchAId, schoolACode, teacherUname, hashPassword('password123')]
    );
    const customTeacherRoleId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO roles (id, school_id, code, name, is_active) VALUES ($1, $2, $3, 'PG Teacher Assigned', true)`,
      [customTeacherRoleId, schoolAId, `PG_TEACHER_${Date.now()}`]
    );
    const assignedScopeId = (await pool.query(`SELECT id FROM data_scopes WHERE code = 'ASSIGNED_CLASSES' LIMIT 1`)).rows[0].id;
    for (const code of ['users.view', 'academics.view', 'classes.view', 'sections.view', 'subjects.view', 'attendance.students.read', 'attendance.students.update', 'exams.marks.read', 'exams.marks.bulk']) {
      const permRes = await pool.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      if (permRes.rows[0]) {
        await pool.query(
          `INSERT INTO role_permissions (role_id, permission_id, data_scope_id, school_id) VALUES ($1, $2, $3, $4)`,
          [customTeacherRoleId, permRes.rows[0].id, assignedScopeId, schoolAId]
        );
      }
    }
    await pool.query(`INSERT INTO user_roles (user_id, role_id, school_id) VALUES ($1, $2, $3)`, [teacherUserId, customTeacherRoleId, schoolAId]);
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [teacherUserId, branchAId, schoolAId]);
    await pool.query(
      `INSERT INTO teacher_subject_assignments (school_id, academic_session_id, location_id, class_id, section_id, subject_id, teacher_user_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE')`,
      [schoolAId, sessionAId, branchAId, classAId, sectionAId, subjectAId, teacherUserId]
    );
    const teacherLogin = await authService.login(schoolACode, teacherUname, 'password123');
    teacherToken = teacherLogin.token;

    // User without any permissions (empty scope)
    const noPermId = crypto.randomUUID();
    const noPermUname = `pg.noperm.${Date.now()}`;
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status) VALUES ($1, $2, $3, $4, $5, 'No', 'Perm', 'ACTIVE')`,
      [noPermId, schoolAId, staffType, noPermUname, `${noPermUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [noPermId, schoolAId, branchAId, schoolACode, noPermUname, hashPassword('password123')]
    );
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [noPermId, branchAId, schoolAId]);
    const noPermLogin = await authService.login(schoolACode, noPermUname, 'password123');
    noPermToken = noPermLogin.token;
  });

  after(async () => {
    await pool.end();
    setTimeout(() => process.exit(0), 50).unref();
  });

  test('F-06 & Migration 061: Pre-061 backward compatibility, 060->061 upgrade, and gender persistence', async () => {
    // 1. Pre-061: createStudent must succeed cleanly even before column gender exists
    const preAdmNo = `PRE061-${Date.now()}`;
    const preStudent = await peopleService.createStudent(
      schoolAId,
      {
        admission_number: preAdmNo,
        username: `pre.${Date.now()}`,
        email: `pre.${Date.now()}@test.local`,
        first_name: 'Siswa',
        last_name: 'Pre061',
        gender: 'MALE',
        location_id: branchAId,
        academic_session_id: sessionAId,
        class_id: classAId,
        section_id: sectionAId,
        create_login_access: false,
      },
      adminUserId
    );
    assert.ok(preStudent.id);

    // 2. Apply Migration 061 on the 060 PG clone (and verify idempotency)
    const migSql = fs.readFileSync(path.resolve(process.cwd(), 'src/db/migrations/061_student_profile_gender.sql'), 'utf8');
    await pool.query(migSql);
    await pool.query(migSql);

    // Existing row remains intact
    const preProfile = await pool.query(`SELECT admission_number, gender FROM student_profiles WHERE user_id = $1`, [preStudent.id]);
    assert.equal(preProfile.rows[0].admission_number, preAdmNo);

    // 3. Post-061: gender is persisted in PostgreSQL
    const postStudent = await peopleService.createStudent(
      schoolAId,
      {
        admission_number: `POST061-${Date.now()}`,
        username: `post.${Date.now()}`,
        email: `post.${Date.now()}@test.local`,
        first_name: 'Siswa',
        last_name: 'Post061',
        gender: 'FEMALE',
        location_id: branchAId,
        academic_session_id: sessionAId,
        class_id: classAId,
        section_id: sectionAId,
        create_login_access: false,
      },
      adminUserId
    );
    const postProfile = await pool.query(`SELECT gender FROM student_profiles WHERE user_id = $1`, [postStudent.id]);
    assert.equal(postProfile.rows[0].gender, 'FEMALE');
  });

  test('F-14, F-17, F-18, F-19, F-08, F-21 (PG HTTP & DB verification)', async () => {
    const { server, baseUrl } = await startServer();
    try {
      // F-18: Teacher & no-perm user rejected on PPDB read & write
      assert.equal((await reqJson(baseUrl, '/api/v1/admissions/applications', teacherToken)).status, 403);
      assert.equal((await reqJson(baseUrl, '/api/v1/admissions/enquiries', teacherToken)).status, 403);
      assert.equal((await reqJson(baseUrl, '/api/v1/admissions/applications', noPermToken)).status, 403);

      // F-14: Single-branch SCHOOL_ADMIN (ONE_LOCATION covering all active branches) can create exam
      const examRes = await reqJson(baseUrl, '/api/v1/exams', adminToken, 'POST', {
        academic_session_id: sessionAId,
        exam_name: 'UAS PG Gate',
        exam_code: `UAS-PG-${Date.now()}`,
        exam_type: 'FINAL',
        start_date: '2026-12-10',
        end_date: '2026-12-20',
        status: 'DRAFT',
      });
      assert.equal(examRes.status, 201);

      // F-17 & F-19: Teacher loads sessions, branch locations, exams, and structures within assigned scope
      assert.equal((await reqJson(baseUrl, '/api/v1/academics/sessions?includeInactive=true', teacherToken)).status, 200);
      const locRes = await reqJson(baseUrl, '/api/v1/locations', teacherToken);
      assert.equal(locRes.status, 200);
      assert.equal(locRes.data.data.length, 1);
      assert.equal(locRes.data.data[0].id, branchAId);
      assert.equal((await reqJson(baseUrl, '/api/v1/exams', teacherToken)).status, 200);
      assert.equal(
        (await reqJson(baseUrl, `/api/v1/exams/structures/list?academicSessionId=${sessionAId}&classId=${classAId}&sectionId=${sectionAId}`, teacherToken, 'GET', undefined, { 'x-branch-id': branchAId })).status,
        200
      );
      // Negative: unassigned class rejected 403, empty-perm rejected 403
      assert.equal(
        (await reqJson(baseUrl, `/api/v1/exams/structures/list?academicSessionId=${sessionAId}&classId=${crypto.randomUUID()}&sectionId=${sectionAId}`, teacherToken, 'GET', undefined, { 'x-branch-id': branchAId })).status,
        403
      );
      assert.equal((await reqJson(baseUrl, '/api/v1/academics/sessions', noPermToken)).status, 403);

      // F-14 negative: adding a second active branch makes admin's ONE_LOCATION partial -> 403 DATA_SCOPE_VIOLATION
      const secondBranchId = crypto.randomUUID();
      await pool.query(
        `INSERT INTO locations (id, school_id, location_code, location_name, school_id_code, status) VALUES ($1, $2, 'CAB2', 'Cabang 2', $3, 'ACTIVE')`,
        [secondBranchId, schoolAId, `${schoolACode}-CAB2`]
      );
      const partialRes = await reqJson(baseUrl, '/api/v1/exams', adminToken, 'POST', {
        academic_session_id: sessionAId,
        exam_name: 'UAS Partial Blocked',
        exam_code: `UAS-PART-${Date.now()}`,
        exam_type: 'FINAL',
        start_date: '2026-12-10',
        end_date: '2026-12-20',
        status: 'DRAFT',
      });
      assert.equal(partialRes.status, 403);

      // F-08: Missing/unreferenced document & cross-tenant rejected
      const appCreated = await reqJson(baseUrl, '/api/v1/admissions/applications', adminToken, 'POST', {
        student_first_name: 'Calon',
        student_last_name: 'PG',
        gender: 'MALE',
        date_of_birth: '2010-08-08',
        class_id: classAId,
        academic_session_id: sessionAId,
        primary_contact_name: 'Bapak Hasan PG',
        primary_contact_phone: '081377778888',
        primary_contact_relation: 'FATHER',
        documents: [],
      });
      assert.equal(appCreated.status, 201);
      const appId = appCreated.data.data.id;

      // Unreferenced storage_path -> 404
      assert.equal(
        (await reqJson(baseUrl, `/api/v1/admissions/applications/${appId}/documents/signed-url`, adminToken, 'POST', { storage_path: `schools/${schoolAId}/admissions/2026/fake.pdf` })).status,
        404
      );
      // Teacher -> 403
      assert.equal(
        (await reqJson(baseUrl, `/api/v1/admissions/applications/${appId}/documents/signed-url`, teacherToken, 'POST', { storage_path: `schools/${schoolAId}/admissions/2026/fake.pdf` })).status,
        403
      );
      // Cross-tenant storage path -> 403
      await assert.rejects(
        storageService.getAuthorizedSignedUrl(schoolBId, `schools/${schoolAId}/admissions/2026/fake.pdf`),
        /cross-tenant/
      );

      // F-21: PPDB atomic conversion links guardian in PostgreSQL & prevents duplicate parent on sibling
      const adminCtx = adminCtxStored;
      const conv1 = await admissionsService.convertApplicationToStudent(schoolAId, appId, {
        admission_number: `PG-NIS-1-${Date.now()}`,
        section_id: sectionAId,
        location_id: branchAId,
        create_login_access: false,
      }, adminCtx);
      const links1 = await profileRepository.getParentsForStudent(conv1.student.id);
      assert.equal(links1.length, 1);
      assert.equal(links1[0].relationship_type, 'FATHER');

      // Sibling with same guardian phone reuses parent
      const app2 = await admissionsService.createApplication(schoolAId, {
        student_first_name: 'Adik',
        student_last_name: 'PG',
        gender: 'FEMALE',
        date_of_birth: '2012-08-08',
        class_id: classAId,
        academic_session_id: sessionAId,
        primary_contact_name: 'Bapak Hasan PG',
        primary_contact_phone: '081377778888',
        primary_contact_relation: 'FATHER',
      }, adminCtx);
      const conv2 = await admissionsService.convertApplicationToStudent(schoolAId, app2.id, {
        admission_number: `PG-NIS-2-${Date.now()}`,
        section_id: sectionAId,
        location_id: branchAId,
        create_login_access: false,
      }, adminCtx);
      const links2 = await profileRepository.getParentsForStudent(conv2.student.id);
      assert.equal(links2.length, 1);
      assert.equal(links2[0].parent.id, links1[0].parent.id);
    } finally {
      server.close();
    }
  });
});
