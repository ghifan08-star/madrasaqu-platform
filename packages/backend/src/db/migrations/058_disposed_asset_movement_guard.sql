-- Guard the asset state at the same transaction boundary as a movement insert.
-- Locking the asset row serializes movement with disposal on standard PostgreSQL.
CREATE OR REPLACE FUNCTION public.guard_disposed_asset_movement()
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
    RAISE EXCEPTION 'Asset for movement not found in school';
  END IF;
  IF current_status IN ('DISPOSED', 'RETIRED') THEN
    RAISE EXCEPTION 'Disposed or retired assets cannot be transferred';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_disposed_asset_movement ON public.asset_movements;
CREATE TRIGGER trg_guard_disposed_asset_movement
BEFORE INSERT ON public.asset_movements
FOR EACH ROW EXECUTE FUNCTION public.guard_disposed_asset_movement();
