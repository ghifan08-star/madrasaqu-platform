-- Catalog only. Grants, data scopes and subscription entitlement remain separate.
-- Register permissions already enforced by routes; do not assign them to roles.
INSERT INTO permissions (code, module, action, name, description, default_scope_id, is_system)
SELECT v.code, v.module, v.action, v.code,
       'Permission for existing route', scope.id, TRUE
FROM (VALUES
  ('access_scope.manage','access_scope','manage'),
  ('access_scope.view','access_scope','view'),
  ('assets.assignment.manage','assets','manage'),
  ('assets.category.manage','assets','manage'),
  ('assets.dashboard.view','assets','view'),
  ('assets.disposal.manage','assets','manage'),
  ('assets.maintenance.manage','assets','manage'),
  ('assets.master.manage','assets','manage'),
  ('assets.master.view','assets','view'),
  ('assets.movement.manage','assets','manage'),
  ('assets.reports.view','assets','view'),
  ('parents.manage','parents','manage'),
  ('parents.view','parents','view'),
  ('rights.view','rights','view'),
  ('user_roles.manage','user_roles','manage'),
  ('user_roles.view','user_roles','view')
) AS v(code,module,action)
JOIN data_scopes scope ON scope.code='ONE_LOCATION'
ON CONFLICT (code) DO NOTHING;
