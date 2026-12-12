-- LOCAL REHEARSAL ONLY. This is not a production migration or approved data repair.
-- The exact database-name and loopback guards prevent accidental external execution.
BEGIN;

DO $$ BEGIN
  IF current_database() <> 'madrasaqu_release_repair_secure_sim_057'
     OR inet_server_addr() <> '127.0.0.1'::inet
     OR inet_server_port() <> 55439 THEN
    RAISE EXCEPTION 'Refused: this repair simulation requires the named disposable local clone';
  END IF;
  IF (SELECT count(*) FROM library_book_copies c
      LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) <> 8
     OR (SELECT count(*) FROM student_transport_assignments a
         LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id
         WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Refused: orphan counts do not match the reviewed snapshot';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname IN
    ('library_book_copies_book_id_fkey', 'student_transport_assignments_drop_stop_id_fkey')) THEN
    RAISE EXCEPTION 'Refused: expected missing foreign keys are already present';
  END IF;
END $$;

CREATE SCHEMA maintenance;
REVOKE ALL ON SCHEMA maintenance FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON SCHEMA maintenance FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON SCHEMA maintenance FROM authenticated;
  END IF;
END $$;

CREATE TABLE maintenance.release_orphan_quarantine (
  source_table TEXT NOT NULL,
  row_id UUID NOT NULL,
  original_row JSONB NOT NULL,
  action TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_table, row_id)
);

ALTER TABLE maintenance.release_orphan_quarantine ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM authenticated;
  END IF;
END $$;

INSERT INTO maintenance.release_orphan_quarantine(source_table, row_id, original_row, action)
SELECT 'library_book_copies', c.id, to_jsonb(c), 'remove orphan copy from active inventory'
FROM library_book_copies c LEFT JOIN library_books b ON b.id = c.book_id
WHERE b.id IS NULL;

INSERT INTO maintenance.release_orphan_quarantine(source_table, row_id, original_row, action)
SELECT 'student_transport_assignments', a.id, to_jsonb(a), 'clear missing drop_stop_id'
FROM student_transport_assignments a
LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id
WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL;

DO $$ BEGIN
  IF (SELECT count(*) FROM maintenance.release_orphan_quarantine) <> 9 THEN
    RAISE EXCEPTION 'Refused: quarantine must preserve all nine original rows';
  END IF;
  IF EXISTS (SELECT 1 FROM library_issues i JOIN maintenance.release_orphan_quarantine q
    ON q.source_table = 'library_book_copies' AND q.row_id = i.book_copy_id)
     OR EXISTS (SELECT 1 FROM library_lost_damaged d JOIN maintenance.release_orphan_quarantine q
       ON q.source_table = 'library_book_copies' AND q.row_id = d.book_copy_id)
     OR EXISTS (SELECT 1 FROM library_reservations r JOIN maintenance.release_orphan_quarantine q
       ON q.source_table = 'library_book_copies' AND q.row_id = r.fulfilled_copy_id) THEN
    RAISE EXCEPTION 'Refused: an orphan copy has a downstream transaction';
  END IF;
END $$;

DELETE FROM library_book_copies c
WHERE EXISTS (SELECT 1 FROM maintenance.release_orphan_quarantine q
  WHERE q.source_table = 'library_book_copies' AND q.row_id = c.id);

UPDATE student_transport_assignments a SET drop_stop_id = NULL
WHERE EXISTS (SELECT 1 FROM maintenance.release_orphan_quarantine q
  WHERE q.source_table = 'student_transport_assignments' AND q.row_id = a.id);

DO $$ BEGIN
  IF (SELECT count(*) FROM library_book_copies c
      LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) <> 0
     OR (SELECT count(*) FROM student_transport_assignments a
         LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id
         WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL) <> 0 THEN
    RAISE EXCEPTION 'Refused: orphan references remain after local simulation';
  END IF;
END $$;

ALTER TABLE library_book_copies ADD CONSTRAINT library_book_copies_book_id_fkey
  FOREIGN KEY (book_id) REFERENCES library_books(id) ON DELETE CASCADE;
ALTER TABLE student_transport_assignments
  ADD CONSTRAINT student_transport_assignments_drop_stop_id_fkey
  FOREIGN KEY (drop_stop_id) REFERENCES transport_route_stops(id) ON DELETE SET NULL;

COMMIT;
