-- Serialize loans of a physical copy. The copy status change and issue row
-- commit together, so a second borrower cannot pass a stale AVAILABLE read.
CREATE OR REPLACE FUNCTION public.guard_library_issue_copy_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_copy public.library_book_copies%ROWTYPE;
BEGIN
  IF NEW.status <> 'ISSUED' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO current_copy
  FROM public.library_book_copies
  WHERE id = NEW.book_copy_id AND school_id = NEW.school_id
  FOR UPDATE;
  IF NOT FOUND OR current_copy.book_id <> NEW.book_id THEN
    RAISE EXCEPTION 'Book copy not found in this school and title';
  END IF;
  IF current_copy.status <> 'AVAILABLE' OR EXISTS (
    SELECT 1 FROM public.library_issues
    WHERE book_copy_id = NEW.book_copy_id AND status = 'ISSUED'
  ) THEN
    RAISE EXCEPTION 'Book copy is already issued or unavailable';
  END IF;

  UPDATE public.library_book_copies
  SET status = 'ISSUED', updated_at = NOW()
  WHERE id = NEW.book_copy_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_library_issue_copy_lock ON public.library_issues;
CREATE TRIGGER trg_guard_library_issue_copy_lock
BEFORE INSERT ON public.library_issues
FOR EACH ROW EXECUTE FUNCTION public.guard_library_issue_copy_lock();
