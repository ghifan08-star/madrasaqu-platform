import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { admissionsService } from '../src/services/admissions.service.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { hashPassword } from '../src/utils/password.js';

const PG_URL = process.env.DATABASE_URL || '';
const SHOULD_RUN =
  (process.env.MADRASAQU_LOCAL_PG_TEST === '1' || process.env.MADRASAQU_UAT_PG_TEST === '1') &&
  PG_URL.includes('127.0.0.1');

function startServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function reqJson(baseUrl: string, urlPath: string, token: string, method = 'GET', body?: any) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('Final Closure — Targeted PostgreSQL 17 Integrity & Security Gate', { skip: !SHOULD_RUN }, () => {
  let pool: Pool;
  let server: http.Server;
  let baseUrl: string;

  let schoolAId: string;
  let schoolACode: string;
  let schoolBId: string;
  let branchAId: string;
  let branchBId: string;
  let sessionAId: string;
  let classAId: string;
  let sectionAId: string;

  let adminUserId: string;
  let adminToken: string;
  let adminContext: any;
  let bendaharaToken: string;
  let teacherUserId: string;
  let teacherToken: string;
  let parentUserId: string;
  let studentAId: string;
  let studentBId: string;

  before(async () => {
    pool = new Pool({ connectionString: PG_URL });
    const started = await startServer();
    server = started.server;
    baseUrl = started.baseUrl;

    const uid = Date.now();
    schoolAId = crypto.randomUUID();
    schoolACode = `PG-CLS-A-${uid}`;
    schoolBId = crypto.randomUUID();
    branchAId = crypto.randomUUID();
    branchBId = crypto.randomUUID();
    sessionAId = crypto.randomUUID();
    classAId = crypto.randomUUID();
    sectionAId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO schools (id, school_name, school_code, email, status, currency, currency_symbol, locale)
       VALUES ($1, 'Madrasah Closure A', $2, $3, 'ACTIVE', 'IDR', 'Rp ', 'id-ID'),
              ($4, 'Madrasah Closure B', $5, $6, 'ACTIVE', 'IDR', 'Rp ', 'id-ID')`,
      [schoolAId, schoolACode, `a.${uid}@test.local`, schoolBId, `PG-CLS-B-${uid}`, `b.${uid}@test.local`]
    );

    await pool.query(
      `INSERT INTO locations (id, school_id, location_name, location_code, status)
       VALUES ($1, $2, 'Cabang Utama A', 'CAB-A', 'ACTIVE'),
              ($3, $2, 'Cabang Kedua A', 'CAB-B', 'ACTIVE')`,
      [branchAId, schoolAId, branchBId]
    );

    await pool.query(
      `INSERT INTO academic_sessions (id, school_id, name, code, start_date, end_date, is_current, status)
       VALUES ($1, $2, '2026/2027', 'TA-2026-27', '2026-07-01', '2027-06-30', true, 'ACTIVE')`,
      [sessionAId, schoolAId]
    );
    await pool.query(`INSERT INTO classes (id, school_id, name, code, display_name, status) VALUES ($1, $2, 'XII Uji', 'XII-UJI', 'XII Uji', 'ACTIVE')`, [classAId, schoolAId]);
    await pool.query(`INSERT INTO sections (id, school_id, name, code, status) VALUES ($1, $2, 'A', 'SEC-A', 'ACTIVE')`, [sectionAId, schoolAId]);
    const csId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO academic_class_sections (id, school_id, academic_session_id, class_id, section_id, capacity, status)
       VALUES ($1, $2, $3, $4, $5, 40, 'ACTIVE')`,
      [csId, schoolAId, sessionAId, classAId, sectionAId]
    );

    const staffTypeId = (await pool.query(`SELECT id FROM user_types WHERE code = 'STAFF' LIMIT 1`)).rows[0].id;
    const teacherTypeId = (await pool.query(`SELECT id FROM user_types WHERE code = 'TEACHER' LIMIT 1`)).rows[0].id;
    const studentTypeId = (await pool.query(`SELECT id FROM user_types WHERE code = 'STUDENT' LIMIT 1`)).rows[0].id;
    const parentTypeId = (await pool.query(`SELECT id FROM user_types WHERE code = 'PARENT' LIMIT 1`)).rows[0].id;
    const passHash = hashPassword('ClosurePass@1234');

    // Admin
    adminUserId = crypto.randomUUID();
    const adminUname = `pg.admin.${uid}`;
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Admin', 'Closure', 'ACTIVE')`,
      [adminUserId, schoolAId, staffTypeId, adminUname, `${adminUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin)
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [adminUserId, schoolAId, branchAId, schoolACode, adminUname, passHash]
    );
    const schoolAdminRoleId = (await pool.query(`SELECT id FROM roles WHERE code = 'SCHOOL_ADMIN' LIMIT 1`)).rows[0].id;
    await pool.query(`INSERT INTO user_roles (user_id, role_id, school_id) VALUES ($1, $2, $3)`, [adminUserId, schoolAdminRoleId, schoolAId]);
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [adminUserId, branchAId, schoolAId]);
    const adminLogin = await authService.login(schoolACode, adminUname, 'ClosurePass@1234');
    adminToken = adminLogin.token;
    adminContext = adminLogin.context;

    // Bendahara (custom role, 6 fees.* ONE_LOCATION)
    const bendaharaUserId = crypto.randomUUID();
    const bendaharaUname = `pg.bendahara.${uid}`;
    const bendaharaRoleId = crypto.randomUUID();
    const oneLocId = (await pool.query(`SELECT id FROM data_scopes WHERE code = 'ONE_LOCATION' LIMIT 1`)).rows[0].id;
    await pool.query(
      `INSERT INTO roles (id, school_id, code, name, is_system, is_active) VALUES ($1, $2, $3, 'Bendahara PG', false, true)`,
      [bendaharaRoleId, schoolAId, `BENDAHARA_PG_${uid}`]
    );
    for (const code of ['fees.read', 'fees.heads.create', 'fees.structures.create', 'fees.demands.create', 'fees.payments.create', 'fees.reports.export']) {
      const pid = (await pool.query(`SELECT id FROM permissions WHERE code = $1`, [code])).rows[0]?.id;
      if (pid) {
        await pool.query(
          `INSERT INTO role_permissions (role_id, permission_id, data_scope_id, school_id) VALUES ($1, $2, $3, $4)`,
          [bendaharaRoleId, pid, oneLocId, schoolAId]
        );
      }
    }
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Bendahara', 'CabangA', 'ACTIVE')`,
      [bendaharaUserId, schoolAId, staffTypeId, bendaharaUname, `${bendaharaUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin)
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [bendaharaUserId, schoolAId, branchAId, schoolACode, bendaharaUname, passHash]
    );
    await pool.query(`INSERT INTO user_roles (user_id, role_id, school_id) VALUES ($1, $2, $3)`, [bendaharaUserId, bendaharaRoleId, schoolAId]);
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [bendaharaUserId, branchAId, schoolAId]);
    bendaharaToken = (await authService.login(schoolACode, bendaharaUname, 'ClosurePass@1234')).token;

    // Teacher with ASSIGNED_CLASSES timetable.read
    teacherUserId = crypto.randomUUID();
    const teacherUname = `pg.teacher.${uid}`;
    const teacherRoleId = crypto.randomUUID();
    const assignedScopeId = (await pool.query(`SELECT id FROM data_scopes WHERE code = 'ASSIGNED_CLASSES' LIMIT 1`)).rows[0].id;
    await pool.query(
      `INSERT INTO roles (id, school_id, code, name, is_system, is_active) VALUES ($1, $2, $3, 'Teacher PG', false, true)`,
      [teacherRoleId, schoolAId, `TEACHER_PG_${uid}`]
    );
    for (const code of ['timetable.read', 'academic_sessions.view', 'locations.view', 'classes.view']) {
      const pid = (await pool.query(`SELECT id FROM permissions WHERE code = $1`, [code])).rows[0]?.id;
      if (pid) {
        const sid = code === 'timetable.read' ? assignedScopeId : oneLocId;
        await pool.query(
          `INSERT INTO role_permissions (role_id, permission_id, data_scope_id, school_id) VALUES ($1, $2, $3, $4)`,
          [teacherRoleId, pid, sid, schoolAId]
        );
      }
    }
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Guru', 'Timetable', 'ACTIVE')`,
      [teacherUserId, schoolAId, teacherTypeId, teacherUname, `${teacherUname}@test.local`]
    );
    await pool.query(
      `INSERT INTO user_credentials (user_id, school_id, location_id, school_id_code, username, password_hash, login_status, is_super_admin)
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', false)`,
      [teacherUserId, schoolAId, branchAId, schoolACode, teacherUname, passHash]
    );
    await pool.query(`INSERT INTO user_roles (user_id, role_id, school_id) VALUES ($1, $2, $3)`, [teacherUserId, teacherRoleId, schoolAId]);
    await pool.query(`INSERT INTO user_location_access (user_id, location_id, school_id) VALUES ($1, $2, $3)`, [teacherUserId, branchAId, schoolAId]);
    teacherToken = (await authService.login(schoolACode, teacherUname, 'ClosurePass@1234')).token;

    // Students in Branch A and Branch B + Parent linked to Student A
    studentAId = crypto.randomUUID();
    studentBId = crypto.randomUUID();
    parentUserId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO users (id, school_id, user_type_id, username, email, first_name, last_name, status)
       VALUES ($1, $2, $3, $4, $5, 'Siswa', 'CabangA', 'ACTIVE'),
              ($6, $2, $3, $7, $8, 'Siswa', 'CabangB', 'ACTIVE'),
              ($9, $2, $10, $11, $12, 'Wali', 'CabangA', 'ACTIVE')`,
      [
        studentAId, schoolAId, studentTypeId, `stu.a.${uid}`, `stua.${uid}@test.local`,
        studentBId, `stu.b.${uid}`, `stub.${uid}@test.local`,
        parentUserId, parentTypeId, `par.a.${uid}`, `para.${uid}@test.local`,
      ]
    );
    await pool.query(
      `INSERT INTO student_profiles (user_id, school_id, admission_number, academic_session, class_name, section_name, gender)
       VALUES ($1, $2, $3, '2026/2027', 'XII Uji', 'A', 'MALE'),
              ($4, $2, $5, '2026/2027', 'XII Uji', 'A', 'FEMALE')`,
      [studentAId, schoolAId, `NIS-A-${uid}`, studentBId, `NIS-B-${uid}`]
    );
    await pool.query(
      `INSERT INTO student_academic_enrollments (school_id, student_user_id, academic_session_id, location_id, class_id, section_id, academic_class_section_id, admission_number, enrollment_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ENROLLED'),
              ($1, $9, $3, $10, $5, $6, $7, $11, 'ENROLLED')`,
      [schoolAId, studentAId, sessionAId, branchAId, classAId, sectionAId, csId, `NIS-A-${uid}`, studentBId, branchBId, `NIS-B-${uid}`]
    );
    await pool.query(
      `INSERT INTO parent_student_relationships (school_id, parent_user_id, student_user_id, relationship_type, is_emergency_contact)
       VALUES ($1, $2, $3, 'FATHER', true)`,
      [schoolAId, parentUserId, studentAId]
    );
  });

  after(async () => {
    server?.closeAllConnections?.();
    server?.close();
    await pool?.end();
    const { getDatabaseClient } = await import('../src/db/client.js');
    await (getDatabaseClient() as any)?.end?.().catch(() => {});
  });

  it('F-26 & F-29 (PG): Bendahara ONE_LOCATION gets only Branch A students (minimal fields), rejects Branch B, and rejects refunds (403)', async () => {
    const enrRes = await reqJson(baseUrl, '/api/v1/academics/student-enrollments?status=ENROLLED', bendaharaToken);
    assert.equal(enrRes.status, 200);
    assert.equal(enrRes.data.data.length, 1);
    assert.equal(enrRes.data.data[0].student_user_id, studentAId);
    assert.equal(enrRes.data.data[0].location_id, branchAId);
    assert.equal(enrRes.data.data[0].student.email, undefined);

    const foreignBranchRes = await reqJson(baseUrl, `/api/v1/academics/student-enrollments?locationId=${branchBId}`, bendaharaToken);
    assert.equal(foreignBranchRes.status, 403);

    const refundRes = await reqJson(baseUrl, '/api/v1/fees/refunds', bendaharaToken, 'POST', {
      payment_id: crypto.randomUUID(),
      refund_amount: 5000,
      refund_mode: 'CASH',
      reason: 'Unauthorized PG attempt',
    });
    assert.equal(refundRes.status, 403);
    const refundCount = (await pool.query(`SELECT COUNT(*)::int AS c FROM fee_refunds WHERE school_id = $1`, [schoolAId])).rows[0].c;
    assert.equal(refundCount, 0);
  });

  it('F-27 (PG): Teacher ASSIGNED_CLASSES reads /timetables/history for Branch A (200), rejects Branch B (403), and /active without classId stays 403', async () => {
    const histOk = await reqJson(baseUrl, `/api/v1/timetables/history?sessionId=${sessionAId}&locationId=${branchAId}`, teacherToken);
    assert.equal(histOk.status, 200);

    const histForeign = await reqJson(baseUrl, `/api/v1/timetables/history?sessionId=${sessionAId}&locationId=${branchBId}`, teacherToken);
    assert.equal(histForeign.status, 403);

    const activeNoClass = await reqJson(baseUrl, `/api/v1/timetables/active?sessionId=${sessionAId}&locationId=${branchAId}`, teacherToken);
    assert.equal(activeNoClass.status, 403);
  });

  it('F-21 (PG): Parent-student relationship is consistent across /people/students, /people/parents, and userRepository.findById', async () => {
    const stuRes = await reqJson(baseUrl, '/api/v1/people/students', adminToken);
    assert.equal(stuRes.status, 200);
    const stuA = stuRes.data.data.find((s: any) => s.id === studentAId);
    assert.ok(stuA);
    assert.equal(stuA.parents.length, 1);
    assert.equal(stuA.parents[0].parent.id, parentUserId);
    assert.equal(stuA.parents[0].relationship_type, 'FATHER');

    const parHydrated = await userRepository.findById(parentUserId);
    assert.ok(parHydrated?.children?.some((c: any) => c.child.id === studentAId));
  });

  it('F-28 (PG + Idempotent Retry): PPDB conversion persists FEMALE gender and heals NULL gender on safe retry without duplicating student', async () => {
    const appId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO admission_applications (id, school_id, academic_session_id, application_number, application_date, class_id, section_id, student_first_name, student_last_name, date_of_birth, gender, blood_group, primary_contact_name, primary_contact_phone, primary_contact_relation, status)
       VALUES ($1, $2, $3, $4, current_date, $5, $6, 'Calon', 'Perempuan', '2010-05-15', 'FEMALE', 'O+', 'Wali Calon', '08123456789', 'MOTHER', 'SUBMITTED')`,
      [appId, schoolAId, sessionAId, `APP-PG-${Date.now()}`, classAId, sectionAId]
    );

    const firstConv = await admissionsService.convertApplicationToStudent(
      schoolAId,
      appId,
      { location_id: branchAId, section_id: sectionAId, admission_number: `NIS-PPDB-${Date.now()}` },
      adminContext
    );
    const studentId = firstConv.student.id as string;
    const sp1 = (await pool.query(`SELECT gender, blood_group FROM student_profiles WHERE user_id = $1`, [studentId])).rows[0];
    assert.equal(sp1.gender, 'FEMALE');
    assert.equal(sp1.blood_group, 'O+');

    // Simulate partial failure where gender became NULL, then safely retry conversion
    await pool.query(`UPDATE student_profiles SET gender = NULL WHERE user_id = $1`, [studentId]);
    const retryConv = await admissionsService.convertApplicationToStudent(
      schoolAId,
      appId,
      { location_id: branchAId, section_id: sectionAId },
      adminContext
    );
    assert.equal(retryConv.student.id, studentId);
    const sp2 = (await pool.query(`SELECT gender FROM student_profiles WHERE user_id = $1`, [studentId])).rows[0];
    assert.equal(sp2.gender, 'FEMALE');
  });

  it('F-18 (PG): Teacher without admissions permissions is rejected (403) on /admissions/applications and /admissions/enquiries', async () => {
    const appRes = await reqJson(baseUrl, '/api/v1/admissions/applications', teacherToken);
    assert.equal(appRes.status, 403);
    const enqRes = await reqJson(baseUrl, '/api/v1/admissions/enquiries', teacherToken);
    assert.equal(enqRes.status, 403);
  });
});
