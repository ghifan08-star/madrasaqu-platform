-- Defaults for new records only. Existing school, application and student rows
-- keep their stored values; historical migrations 001-046 remain untouched.
ALTER TABLE schools
  ALTER COLUMN country SET DEFAULT 'Indonesia',
  ALTER COLUMN timezone SET DEFAULT 'Asia/Jakarta',
  ALTER COLUMN currency SET DEFAULT 'IDR',
  ALTER COLUMN currency_symbol SET DEFAULT 'Rp ',
  ALTER COLUMN decimal_places SET DEFAULT 0,
  ALTER COLUMN time_format SET DEFAULT '24h',
  ALTER COLUMN locale SET DEFAULT 'id-ID';

ALTER TABLE admission_applications
  ALTER COLUMN nationality SET DEFAULT 'Indonesia';

-- Adding the nullable column without a default leaves existing student rows
-- NULL rather than asserting a nationality that was never recorded.
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS nationality VARCHAR(100);
ALTER TABLE student_profiles ALTER COLUMN nationality SET DEFAULT 'Indonesia';
