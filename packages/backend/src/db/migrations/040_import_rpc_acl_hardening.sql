-- Program 04: revoke Supabase default function execute privileges from anon and authenticated roles.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION student_master_import_atomic(uuid, uuid, jsonb) FROM anon;
    REVOKE ALL ON FUNCTION smart_master_import_atomic(uuid, uuid, text, jsonb) FROM anon;
    REVOKE ALL ON FUNCTION smart_people_bulk_update_atomic(uuid, uuid, text, jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION student_master_import_atomic(uuid, uuid, jsonb) FROM authenticated;
    REVOKE ALL ON FUNCTION smart_master_import_atomic(uuid, uuid, text, jsonb) FROM authenticated;
    REVOKE ALL ON FUNCTION smart_people_bulk_update_atomic(uuid, uuid, text, jsonb) FROM authenticated;
  END IF;
END $$;
