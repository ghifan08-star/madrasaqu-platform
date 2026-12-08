import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getMemoryDbClient } from '../src/db/client.js';
import { seedInMemoryDatabase } from '../src/db/seed.js';
import { admissionsService } from '../src/services/admissions.service.js';
import { academicService } from '../src/services/academic.service.js';
import { authService } from '../src/services/auth.service.js';
import { credentialsRepository } from '../src/repositories/credentials.repository.js';
import { academicRepository } from '../src/repositories/academic.repository.js';
import { peopleService } from '../src/services/people.service.js';

test('student master rejects login provisioning without a supplied password before creating a user', async () => {
  const mem = getMemoryDbClient();
  mem.clear();
  seedInMemoryDatabase();
  const school = mem.findAll('schools')[0];
  const location = mem.findAll('locations', l => l.school_id === school.id)[0];
  const actor = mem.findAll('users', u => u.school_id === school.id)[0];
  const beforeUsers = mem.findAll('users').length;
  await assert.rejects(peopleService.createStudent(school.id, {
    username: `missing.${randomUUID()}`, email: `missing.${randomUUID()}@example.invalid`,
    first_name: 'Siswa', admission_number: `QA-${randomUUID()}`,
    location_id: location.id, create_login_access: true,
  }, actor.id), /Password must be at least 6 characters/);
  assert.equal(mem.findAll('users').length, beforeUsers);
});

test('PPDB student login uses supplied password before and after class placement', async () => {
  const mem = getMemoryDbClient();
  mem.clear();
  seedInMemoryDatabase();
  const school = mem.findAll('schools')[0];
  const location = mem.findAll('locations', l => l.school_id === school.id)[0];
  const foreignLocation = mem.findAll('locations', l => l.school_id !== school.id)[0];
  const session = mem.findAll('academic_sessions', s => s.school_id === school.id)[0];
  const cls = mem.findAll('classes', c => c.school_id === school.id)[0];
  const section = mem.findAll('sections', s => s.school_id === school.id)[0];
  const actor = mem.findAll('users', u => u.school_id === school.id)[0];
  const application = mem.insert('admission_applications', {
    id: randomUUID(), school_id: school.id, academic_session_id: session.id,
    class_id: cls.id, section_id: null, status: 'APPROVED',
    student_first_name: 'Nadia', student_last_name: 'Fiktif',
    primary_contact_email: `nadia.${randomUUID()}@example.invalid`,
  });
  const context: any = {
    user_id: actor.id, school_id: school.id, active_location_id: location.id,
    permitted_location_ids: [location.id], is_super_admin: false,
    permissions: [{ code: 'students.class_assign' }],
  };
  const password = 'LocalFixture!2026';
  const beforeUsers = mem.findAll('users').length;

  await assert.rejects(
    admissionsService.convertApplicationToStudent(school.id, application.id, {
      location_id: location.id, create_login_access: true,
    }, context), /password of at least 12 characters/,
  );
  assert.equal(mem.findAll('users').length, beforeUsers);

  const converted = await admissionsService.convertApplicationToStudent(school.id, application.id, {
    location_id: location.id, create_login_access: true, login_password: password,
  }, context);
  const student = converted.student;
  const [credential] = await credentialsRepository.findByUserId(student.id);
  assert.ok(credential);
  assert.equal(mem.findAll('student_academic_enrollments', e => e.student_user_id === student.id).length, 0);

  const beforePlacement = await authService.login(location.school_id_code, student.username, password);
  assert.equal(beforePlacement.context.school_id, school.id);
  assert.equal(beforePlacement.context.is_super_admin, false);
  assert.deepEqual(beforePlacement.context.permitted_location_ids, []);
  assert.ok(beforePlacement.context.roles.every((role: any) => role.code === 'STUDENT'));
  assert.ok(!beforePlacement.context.permissions.some((permission: any) =>
    permission.code === 'users.create' || permission.code === 'students.class_assign' || permission.code === 'fees.payments.create'));
  await assert.rejects(authService.login(foreignLocation.school_id_code, student.username, password),
    /User ID not found for this School ID/);
  await assert.rejects(authService.login(location.school_id_code, student.username, 'WrongPassword!2026'),
    /Password is incorrect/);

  let offering = await academicRepository.findClassSectionExact(school.id, session.id, cls.id, section.id);
  if (!offering) offering = await academicRepository.createClassSection({
    school_id: school.id, academic_session_id: session.id,
    class_id: cls.id, section_id: section.id, capacity: 40, status: 'ACTIVE',
  });
  const enrollment = await academicService.assignStudentToClass(school.id, {
    student_user_id: student.id, academic_session_id: session.id,
    location_id: location.id, class_id: cls.id, section_id: section.id,
  }, context);
  assert.equal(enrollment.student_user_id, student.id);
  const afterPlacement = await authService.login(location.school_id_code, student.username, password);
  assert.equal(afterPlacement.context.is_super_admin, false);
  assert.ok(!afterPlacement.context.permissions.some((permission: any) => permission.code === 'users.create'));

  await credentialsRepository.update(credential.id, { login_status: 'DISABLED' });
  await assert.rejects(authService.login(location.school_id_code, student.username, password), /disabled/);
  await credentialsRepository.update(credential.id, { login_status: 'ACTIVE' });
  mem.update('users', student.id, { status: 'INACTIVE' });
  await assert.rejects(authService.login(location.school_id_code, student.username, password), /inactive/);
});
