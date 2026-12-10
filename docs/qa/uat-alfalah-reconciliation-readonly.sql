-- Read-only reconciliation template. Run only after authorized production backup
-- and backend integration review, with: psql -v school_id=<approved UUID> -f <file>.
-- Review output in a protected workspace; it contains student identifiers.
BEGIN TRANSACTION READ ONLY;

SELECT l.id, l.location_code, l.school_id_code, s.school_code,
       CASE WHEN l.school_id_code IS NULL THEN 'BACKFILL_CANDIDATE' ELSE 'CONFIGURED' END AS code_state
FROM locations l JOIN schools s ON s.id = l.school_id
WHERE l.school_id = :'school_id'::uuid AND l.location_code = 'ALF-PST'
  AND l.deleted_at IS NULL AND s.deleted_at IS NULL;

SELECT count(*) AS student_profiles,
       count(*) FILTER (WHERE sp.class_name IS NOT NULL OR sp.section_name IS NOT NULL) AS profiles_with_class_metadata,
       count(*) FILTER (WHERE u.id IS NULL OR u.school_id <> sp.school_id) AS missing_or_foreign_user
FROM student_profiles sp LEFT JOIN users u ON u.id = sp.user_id
WHERE sp.school_id = :'school_id'::uuid;

WITH current_session AS (
  SELECT id, name FROM academic_sessions
  WHERE school_id = :'school_id'::uuid AND status = 'ACTIVE' AND is_current = TRUE AND deleted_at IS NULL
)
SELECT sp.admission_number AS nis, sp.id AS student_profile_id, u.id AS student_user_id,
       sp.class_name AS master_class, sp.section_name AS master_section,
       cs.name AS academic_session, e.id AS enrollment_id,
       c.name AS enrolled_class, sec.name AS enrolled_section,
       l.location_code AS branch_code, e.enrollment_status,
       CASE
         WHEN e.id IS NULL THEN 'NO_CURRENT_ENROLLMENT'
         WHEN e.school_id <> sp.school_id OR l.school_id <> sp.school_id
           OR c.school_id <> sp.school_id OR sec.school_id <> sp.school_id THEN 'CROSS_TENANT_REFERENCE'
         WHEN sp.admission_number IS DISTINCT FROM e.admission_number THEN 'NIS_MISMATCH'
         WHEN sp.class_name IS DISTINCT FROM c.name OR sp.section_name IS DISTINCT FROM sec.name THEN 'CLASS_METADATA_MISMATCH'
         ELSE 'MATCH'
       END AS reconciliation_state
FROM student_profiles sp
JOIN users u ON u.id = sp.user_id AND u.school_id = sp.school_id AND u.deleted_at IS NULL
LEFT JOIN current_session cs ON TRUE
LEFT JOIN student_academic_enrollments e ON e.school_id = sp.school_id
  AND e.student_user_id = sp.user_id AND e.academic_session_id = cs.id AND e.deleted_at IS NULL
LEFT JOIN classes c ON c.id = e.class_id
LEFT JOIN sections sec ON sec.id = e.section_id
LEFT JOIN locations l ON l.id = e.location_id
WHERE sp.school_id = :'school_id'::uuid
ORDER BY reconciliation_state, sp.admission_number;

SELECT e.student_user_id, e.academic_session_id, count(*) AS active_rows
FROM student_academic_enrollments e
WHERE e.school_id = :'school_id'::uuid AND e.deleted_at IS NULL AND e.end_date IS NULL
GROUP BY e.student_user_id, e.academic_session_id HAVING count(*) > 1;

-- Summary checkpoints: compare against the source inventory, not against an
-- assumed count reconstructed from an earlier empty API response.
SELECT 'student_profiles' AS object, count(*) AS rows FROM student_profiles WHERE school_id = :'school_id'::uuid
UNION ALL SELECT 'staff_profiles', count(*) FROM staff_profiles WHERE school_id = :'school_id'::uuid
UNION ALL SELECT 'active_users', count(*) FROM users WHERE school_id = :'school_id'::uuid AND deleted_at IS NULL
UNION ALL SELECT 'academic_sessions', count(*) FROM academic_sessions WHERE school_id = :'school_id'::uuid AND deleted_at IS NULL
UNION ALL SELECT 'class_section_offerings', count(*) FROM academic_class_sections WHERE school_id = :'school_id'::uuid AND deleted_at IS NULL
UNION ALL SELECT 'enrollments', count(*) FROM student_academic_enrollments WHERE school_id = :'school_id'::uuid AND deleted_at IS NULL
UNION ALL SELECT 'fee_payments', count(*) FROM fee_payments WHERE school_id = :'school_id'::uuid AND deleted_at IS NULL;

SELECT e.academic_session_id, l.location_code, e.class_id, e.section_id,
       count(*) AS enrollment_rows,
       count(*) FILTER (WHERE e.end_date IS NULL) AS current_rows
FROM student_academic_enrollments e
JOIN locations l ON l.id = e.location_id AND l.school_id = e.school_id
WHERE e.school_id = :'school_id'::uuid AND e.deleted_at IS NULL
GROUP BY e.academic_session_id, l.location_code, e.class_id, e.section_id
ORDER BY e.academic_session_id, l.location_code, e.class_id, e.section_id;

ROLLBACK;
