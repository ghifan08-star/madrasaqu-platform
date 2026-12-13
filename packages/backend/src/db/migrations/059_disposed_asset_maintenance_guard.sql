-- Apply the same disposal boundary to new maintenance records.
CREATE OR REPLACE FUNCTION public.guard_disposed_asset_maintenance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_status text;
BEGIN
  SELECT status INTO current_status
  FROM public.assets
  WHERE id = NEW.asset_id AND school_id = NEW.school_id
  FOR UPDATE;
  IF current_status IS NULL THEN
    RAISE EXCEPTION 'Asset for maintenance not found in school';
  END IF;
  IF current_status IN ('DISPOSED', 'RETIRED') THEN
    RAISE EXCEPTION 'Disposed or retired assets cannot be serviced';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_disposed_asset_maintenance ON public.asset_maintenance;
CREATE TRIGGER trg_guard_disposed_asset_maintenance
BEFORE INSERT ON public.asset_maintenance
FOR EACH ROW EXECUTE FUNCTION public.guard_disposed_asset_maintenance();
