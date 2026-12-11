import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive } from '../db/client.js';
import { UserContext } from '../types/index.js';

// A teacher's users.view grant does not confer access to the whole school roster.
export async function visibleStudentIdsForTeacher(context: UserContext): Promise<Set<string> | null> {
  if (context.user_type_code !== 'TEACHER' || context.is_super_admin || context.is_school_super_admin) return null;
  if (!context.school_id || context.permitted_location_ids.length === 0) return new Set();
  const schoolId = context.school_id;
  if (isPostgresDatabaseActive()) {
    const result = await getDatabaseClient().query<{ student_user_id: string }>(
      `SELECT DISTINCT e.student_user_id
       FROM student_academic_enrollments e
       JOIN academic_sessions s ON s.id=e.academic_session_id AND s.school_id=e.school_id
       JOIN teacher_subject_assignments t ON t.school_id=e.school_id
         AND t.academic_session_id=e.academic_session_id AND t.location_id=e.location_id
         AND t.class_id=e.class_id AND t.section_id=e.section_id
       WHERE e.school_id=$1 AND t.teacher_user_id=$2 AND t.location_id=ANY($3::uuid[])
         AND e.deleted_at IS NULL AND t.deleted_at IS NULL
         AND s.deleted_at IS NULL AND s.is_current=TRUE AND s.status='ACTIVE'
         AND t.status='ACTIVE' AND t.effective_date <= CURRENT_DATE
         AND e.enrollment_status IN ('ENROLLED','ACTIVE')
         AND (e.end_date IS NULL OR e.end_date >= CURRENT_DATE)`,
      [schoolId, context.user_id, context.permitted_location_ids]
    );
    return new Set(result.rows.map(row => row.student_user_id));
  }
  if (isSupabaseDatabaseActive()) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Penyimpanan akademik tidak tersedia');
    const [sessions, assignments, enrollments] = await Promise.all([
      client.from('academic_sessions').select('id').eq('school_id', schoolId).eq('is_current', true).eq('status', 'ACTIVE').is('deleted_at', null),
      client.from('teacher_subject_assignments').select('academic_session_id,location_id,class_id,section_id,effective_date').eq('school_id', schoolId).eq('teacher_user_id', context.user_id).eq('status', 'ACTIVE').is('deleted_at', null),
      client.from('student_academic_enrollments').select('student_user_id,academic_session_id,location_id,class_id,section_id,enrollment_status,end_date').eq('school_id', schoolId).is('deleted_at', null),
    ]);
    if (sessions.error || assignments.error || enrollments.error) throw new Error('Cakupan siswa tidak dapat diverifikasi');
    const current = new Set((sessions.data || []).map(row => row.id));
    const today = new Date().toISOString().slice(0, 10);
    const keys = new Set((assignments.data || []).filter(row => current.has(row.academic_session_id) && context.permitted_location_ids.includes(row.location_id) && row.effective_date <= today)
      .map(row => [row.academic_session_id, row.location_id, row.class_id, row.section_id].join(':')));
    return new Set((enrollments.data || []).filter(row => keys.has([row.academic_session_id, row.location_id, row.class_id, row.section_id].join(':'))
      && ['ENROLLED', 'ACTIVE'].includes(row.enrollment_status) && (!row.end_date || row.end_date >= today)).map(row => row.student_user_id));
  }
  const mem = getMemoryDbClient();
  const current = new Set(mem.findAll('academic_sessions', (row: any) => row.school_id === schoolId && !row.deleted_at && row.is_current && row.status === 'ACTIVE').map((row: any) => row.id));
  const today = new Date().toISOString().slice(0, 10);
  const keys = new Set(mem.findAll('teacher_subject_assignments', (row: any) => row.school_id === schoolId && row.teacher_user_id === context.user_id
    && !row.deleted_at && row.status === 'ACTIVE' && current.has(row.academic_session_id) && context.permitted_location_ids.includes(row.location_id) && row.effective_date <= today)
    .map((row: any) => [row.academic_session_id, row.location_id, row.class_id, row.section_id].join(':')));
  return new Set(mem.findAll('student_academic_enrollments', (row: any) => row.school_id === schoolId && !row.deleted_at
    && keys.has([row.academic_session_id, row.location_id, row.class_id, row.section_id].join(':'))
    && ['ENROLLED', 'ACTIVE'].includes(row.enrollment_status) && (!row.end_date || row.end_date >= today)).map((row: any) => row.student_user_id));
}
