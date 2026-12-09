-- Register the academic permission codes already enforced by academic.routes.ts.
-- Inherit existing academic grants only for school-wide scopes. Restricted
-- location/class scopes require an explicit permission review before expansion.
WITH required(code, module, action, source_code) AS (
  VALUES
    ('academic_sessions.view','academic_sessions','view','academics.view'),
    ('classes.view','classes','view','academics.view'),
    ('sections.view','sections','view','academics.view'),
    ('subjects.view','subjects','view','academics.view'),
    ('subject_groups.view','subject_groups','view','academics.view'),
    ('teacher_assignments.view','teacher_assignments','view','academics.view'),
    ('academic_sessions.manage','academic_sessions','manage','academics.manage'),
    ('classes.manage','classes','manage','academics.manage'),
    ('sections.manage','sections','manage','academics.manage'),
    ('subjects.manage','subjects','manage','academics.manage'),
    ('subject_groups.manage','subject_groups','manage','academics.manage'),
    ('class_subjects.manage','class_subjects','manage','academics.manage'),
    ('teacher_assignments.manage','teacher_assignments','manage','academics.manage'),
    ('students.class_assign','students','class_assign','academics.manage')
)
INSERT INTO permissions (id, module, action, code, name, description, default_scope_id, is_system)
SELECT gen_random_uuid(), r.module, r.action, r.code, r.code,
  'Academic permission for existing module routes',
  source.default_scope_id, TRUE
FROM required r JOIN permissions source ON source.code = r.source_code
ON CONFLICT (code) DO NOTHING;

WITH required(code, source_code) AS (
  VALUES
    ('academic_sessions.view','academics.view'), ('classes.view','academics.view'),
    ('sections.view','academics.view'), ('subjects.view','academics.view'),
    ('subject_groups.view','academics.view'), ('teacher_assignments.view','academics.view'),
    ('academic_sessions.manage','academics.manage'), ('classes.manage','academics.manage'),
    ('sections.manage','academics.manage'), ('subjects.manage','academics.manage'),
    ('subject_groups.manage','academics.manage'), ('class_subjects.manage','academics.manage'),
    ('teacher_assignments.manage','academics.manage'), ('students.class_assign','academics.manage')
)
INSERT INTO role_permissions (role_id, permission_id, data_scope_id)
SELECT existing.role_id, target.id, existing.data_scope_id
FROM required r
JOIN permissions source ON source.code = r.source_code
JOIN permissions target ON target.code = r.code
JOIN role_permissions existing ON existing.permission_id = source.id
JOIN data_scopes inherited_scope ON inherited_scope.id = existing.data_scope_id
WHERE inherited_scope.code IN ('ALL_SCHOOLS', 'ALL_LOCATIONS')
ON CONFLICT DO NOTHING;
