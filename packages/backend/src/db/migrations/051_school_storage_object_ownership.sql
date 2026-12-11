-- Backend-owned metadata for private school document access. Existing objects are
-- intentionally not backfilled: their owner cannot be inferred from a path.
CREATE TABLE IF NOT EXISTS school_storage_objects (
  storage_path TEXT PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  category VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT school_storage_objects_school_path CHECK (storage_path LIKE 'schools/' || school_id::text || '/%')
);

CREATE INDEX IF NOT EXISTS idx_school_storage_objects_owner
  ON school_storage_objects(school_id, uploaded_by);

ALTER TABLE school_storage_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE school_storage_objects FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON TABLE school_storage_objects FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON TABLE school_storage_objects FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT ALL ON TABLE school_storage_objects TO service_role;
  END IF;
END $$;
