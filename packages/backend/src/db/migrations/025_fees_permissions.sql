-- Fees RBAC catalog. No assignments are granted by this migration.
INSERT INTO permissions (module, action, code, name, description, default_scope_id, is_system)
SELECT 'fees', v.action, v.code, v.name, v.description, s.id, TRUE
FROM (VALUES
  ('fees.read', 'read', 'Read', 'view fee heads, demands, payments and reports'),
  ('fees.heads.create', 'create', 'Heads Create', 'create fee heads'),
  ('fees.heads.update', 'update', 'Heads Update', 'update fee heads'),
  ('fees.heads.delete', 'delete', 'Heads Delete', 'delete fee heads'),
  ('fees.structures.create', 'create', 'Structures Create', 'create fee structures'),
  ('fees.structures.update', 'update', 'Structures Update', 'update fee structures'),
  ('fees.structures.delete', 'delete', 'Structures Delete', 'delete fee structures'),
  ('fees.demands.create', 'create', 'Demands Create', 'generate fee demands'),
  ('fees.demands.cancel', 'cancel', 'Demands Cancel', 'cancel fee demands'),
  ('fees.adjustments.create', 'create', 'Adjustments Create', 'apply fee adjustments'),
  ('fees.payments.create', 'create', 'Payments Create', 'record fee payments'),
  ('fees.refunds.create', 'create', 'Refunds Create', 'process refunds'),
  ('fees.reports.export', 'export', 'Reports Export', 'export financial reports')
) AS v(code, action, name, description)
JOIN data_scopes s ON s.code = CASE WHEN v.code LIKE 'fees.heads.%' THEN 'ALL_LOCATIONS' ELSE 'ONE_LOCATION' END
ON CONFLICT (code) DO UPDATE SET default_scope_id = EXCLUDED.default_scope_id;
