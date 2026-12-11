-- The code counter is backend-only operational state.
ALTER TABLE library_copy_code_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE library_copy_code_counters FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON TABLE library_copy_code_counters FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON TABLE library_copy_code_counters FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT ALL ON TABLE library_copy_code_counters TO service_role;
  END IF;
END $$;
