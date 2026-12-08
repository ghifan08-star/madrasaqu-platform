-- Opening balance and its audit entry must commit together in Supabase RPC.
CREATE OR REPLACE FUNCTION inventory_opening_stock_atomic(
  p_school uuid, p_location uuid, p_sku uuid, p_quantity numeric, p_cost numeric, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_stock inventory_stock%ROWTYPE; v_previous numeric(12,2);
BEGIN
  IF p_quantity IS NULL OR p_quantity<0 OR p_quantity>9999999999 OR p_quantity<>round(p_quantity,2)
    OR p_cost IS NULL OR p_cost<0 OR p_cost<>round(p_cost,2) THEN
    RAISE EXCEPTION 'Invalid opening stock';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM locations WHERE id=p_location AND school_id=p_school)
    OR NOT EXISTS(SELECT 1 FROM skus WHERE id=p_sku AND school_id=p_school) THEN
    RAISE EXCEPTION 'Stock target outside school';
  END IF;
  INSERT INTO inventory_stock(school_id,location_id,sku_id,quantity)
    VALUES(p_school,p_location,p_sku,0)
    ON CONFLICT(school_id,location_id,sku_id) DO NOTHING;
  SELECT * INTO v_stock FROM inventory_stock
    WHERE school_id=p_school AND location_id=p_location AND sku_id=p_sku FOR UPDATE;
  v_previous:=v_stock.quantity;
  IF v_previous=p_quantity THEN RETURN to_jsonb(v_stock); END IF;
  UPDATE inventory_stock SET quantity=p_quantity,updated_at=now()
    WHERE id=v_stock.id RETURNING * INTO v_stock;
  INSERT INTO inventory_stock_ledger(school_id,location_id,sku_id,movement_type,reference_type,
    reference_id,quantity,previous_balance,new_balance,unit_cost,notes,created_by)
  VALUES(p_school,p_location,p_sku,'OPENING','OPENING_STOCK',v_stock.id,
    p_quantity-v_previous,v_previous,p_quantity,p_cost,'Opening stock initialized to '||p_quantity,p_actor);
  RETURN to_jsonb(v_stock);
END $$;
REVOKE ALL ON FUNCTION inventory_opening_stock_atomic(uuid,uuid,uuid,numeric,numeric,uuid) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION inventory_opening_stock_atomic(uuid,uuid,uuid,numeric,numeric,uuid) TO service_role;
END IF; END $$;
