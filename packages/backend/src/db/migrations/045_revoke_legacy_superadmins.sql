-- Corrective maintenance: replace hardcoded owner username check with server-verified flag
-- and revoke unauthorized legacy superadmin accounts while preserving audit/historical rows.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_platform_owner boolean NOT NULL DEFAULT false;

-- Grant platform owner flag only to the authorized platform owner account.
UPDATE users
SET is_platform_owner = true,
    updated_at = now()
WHERE id = '90000000-0000-0000-0000-000000000001'
  AND username = 'ghifan.superadmin'
  AND deleted_at IS NULL;

-- Revoke privileged flag, active sessions, and login access on legacy superadmin accounts.
UPDATE user_credentials
SET is_super_admin = false,
    login_status = 'DISABLED',
    password_changed_at = now(),
    updated_at = now()
WHERE user_id IN (
  '90000000-0000-0000-0000-000000000099',
  '90000000-0000-0000-0000-000000000002'
);

UPDATE users
SET status = 'INACTIVE',
    is_platform_owner = false,
    updated_at = now()
WHERE id IN (
  '90000000-0000-0000-0000-000000000099',
  '90000000-0000-0000-0000-000000000002'
);
