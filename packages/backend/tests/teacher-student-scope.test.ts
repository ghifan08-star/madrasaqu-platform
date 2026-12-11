import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getMemoryDbClient } from '../src/db/client.js';
import { visibleStudentIdsForTeacher } from '../src/services/teacher-student-scope.service.js';
import { UserContext } from '../src/types/index.js';

test('teacher roster requires a current active matching assignment and enrollment', async () => {
  const db = getMemoryDbClient();
  const school = randomUUID();
  const otherSchool = randomUUID();
  const teacher = randomUUID();
  const session = randomUUID();
  const branch = randomUUID();
  const otherBranch = randomUUID();
  const cls = randomUUID();
  const section = randomUUID();
  const allowed = randomUUID();
  const outsideBranch = randomUUID();
  const otherTenant = randomUUID();
  const context = {
    user_id: teacher, school_id: school, user_type_code: 'TEACHER',
    is_super_admin: false, roles: [], permissions: [], permitted_location_ids: [branch],
    username: 'teacher', email: 'teacher@example.test',
  } as UserContext;
  db.insert('academic_sessions', { id: session, school_id: school, status: 'ACTIVE', is_current: true });
  const assignment = db.insert('teacher_subject_assignments', { id: randomUUID(), school_id: school, teacher_user_id: teacher,
    academic_session_id: session, location_id: branch, class_id: cls, section_id: section,
    status: 'ACTIVE', effective_date: '2020-01-01' });
  for (const [id, schoolId, locationId] of [[allowed, school, branch], [outsideBranch, school, otherBranch], [otherTenant, otherSchool, branch]]) {
    db.insert('student_academic_enrollments', { id: randomUUID(), school_id: schoolId, student_user_id: id,
      academic_session_id: session, location_id: locationId, class_id: cls, section_id: section, enrollment_status: 'ENROLLED' });
  }
  assert.deepEqual([...await visibleStudentIdsForTeacher(context) || []], [allowed]);
  db.update('teacher_subject_assignments', assignment.id, { status: 'REVOKED' });
  assert.equal((await visibleStudentIdsForTeacher(context))?.size, 0);
});
