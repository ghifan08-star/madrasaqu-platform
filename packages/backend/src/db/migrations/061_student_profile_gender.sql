-- Additive migration for F-06: persist student gender on student_profiles
-- Safe & idempotent. Rollback: ALTER TABLE student_profiles DROP COLUMN IF EXISTS gender;
ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20);
