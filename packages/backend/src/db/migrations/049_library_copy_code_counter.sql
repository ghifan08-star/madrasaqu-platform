-- A durable high-water mark prevents reused copy codes after deletion and
-- serializes simultaneous code allocation within each school and year.
CREATE TABLE IF NOT EXISTS library_copy_code_counters (
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  code_year INTEGER NOT NULL CHECK (code_year BETWEEN 2000 AND 9999),
  last_number INTEGER NOT NULL CHECK (last_number >= 0),
  PRIMARY KEY (school_id, code_year)
);

INSERT INTO library_copy_code_counters (school_id, code_year, last_number)
SELECT school_id, substring(copy_code FROM 5 FOR 4)::integer,
       MAX(split_part(copy_code, '-', 3)::integer)
FROM library_book_copies
WHERE copy_code ~ '^LIB-[0-9]{4}-[0-9]+$'
GROUP BY school_id, substring(copy_code FROM 5 FOR 4)::integer
ON CONFLICT (school_id, code_year) DO UPDATE
SET last_number = GREATEST(library_copy_code_counters.last_number, EXCLUDED.last_number);
