-- Register permissions already enforced by existing routes and present in the
-- in-memory catalog. This migration intentionally grants no role permissions.
-- School operators assign a scoped custom role through the existing RBAC flow.
INSERT INTO permissions (
  id, module, action, code, name, description, default_scope_id, is_system
)
SELECT v.id::uuid, v.module, v.action, v.code, v.name, v.description,
       scope.id, TRUE
FROM (VALUES
  ('30000000-0000-0000-0000-000000000035', 'users', 'manage_login', 'users.manage_login', 'Manage User Login Access', 'Create, enable, disable login credentials and reset passwords'),
  ('30000000-0000-0000-0000-000000000140', 'library', 'view', 'library.dashboard.view', 'View Library Dashboard', 'View library metrics, circulation, and overdue stats'),
  ('30000000-0000-0000-0000-000000000141', 'library', 'view', 'library.books.view', 'View Books and Catalog', 'Browse and search library books and physical copies'),
  ('30000000-0000-0000-0000-000000000142', 'library', 'manage', 'library.books.manage', 'Manage Books and Authors', 'Create and update books, authors, publishers, categories'),
  ('30000000-0000-0000-0000-000000000143', 'library', 'manage', 'library.copies.manage', 'Manage Book Copies', 'Add, edit, barcode physical book copies and manage status'),
  ('30000000-0000-0000-0000-000000000144', 'library', 'manage', 'library.members.manage', 'Manage Library Members', 'Enroll members and configure borrowing privileges'),
  ('30000000-0000-0000-0000-000000000145', 'library', 'manage', 'library.issue.manage', 'Issue and Return Books', 'Check out books, process returns and renew loans'),
  ('30000000-0000-0000-0000-000000000146', 'library', 'manage', 'library.reservation.manage', 'Manage Reservations', 'Queue and fulfill book reservations'),
  ('30000000-0000-0000-0000-000000000147', 'library', 'manage', 'library.fines.manage', 'Manage Fines and Payments', 'Collect, adjust, and waive overdue fines'),
  ('30000000-0000-0000-0000-000000000148', 'library', 'view', 'library.reports.view', 'View Library Reports', 'View circulation registers, overdue lists, and inventory reports'),
  ('30000000-0000-0000-0000-000000000149', 'library', 'manage', 'library.settings.manage', 'Manage Library Settings', 'Configure loan rules, fines, and issue limits')
) AS v(id, module, action, code, name, description)
JOIN data_scopes scope ON scope.code = 'ALL_LOCATIONS'
ON CONFLICT (code) DO NOTHING;
