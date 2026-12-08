-- Direct receipt, issue and adjustment are one PostgREST transaction.
-- The caller must already be authorized by the backend for this school/location.
CREATE OR REPLACE FUNCTION inventory_direct_stock_atomic(p_kind text, p_header jsonb, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE
  v_school uuid; v_location uuid; v_id uuid; v_actor uuid;
  v_table text; v_detail_table text; v_reference text; v_movement text;
  v_item jsonb; v_sku uuid; v_quantity numeric(12,2); v_delta numeric(12,2);
  v_previous numeric(12,2); v_current numeric(12,2); v_cost numeric(12,2);
BEGIN
  IF p_kind NOT IN ('IN','OUT','ADJUST') OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items)=0 THEN
    RAISE EXCEPTION 'Invalid stock transaction';
  END IF;
  v_school := (p_header->>'school_id')::uuid;
  v_location := (p_header->>'location_id')::uuid;
  v_id := (p_header->>'id')::uuid;
  v_actor := nullif(p_header->>'created_by','')::uuid;
  IF NOT EXISTS (SELECT 1 FROM locations WHERE id=v_location AND school_id=v_school) THEN
    RAISE EXCEPTION 'Invalid school or location';
  END IF;
  v_table := CASE p_kind WHEN 'IN' THEN 'inventory_stock_in' WHEN 'OUT' THEN 'inventory_stock_out' ELSE 'inventory_adjustments' END;
  v_detail_table := CASE p_kind WHEN 'IN' THEN 'inventory_stock_in_details' WHEN 'OUT' THEN 'inventory_stock_out_details' ELSE 'inventory_adjustment_details' END;
  v_reference := CASE p_kind WHEN 'IN' THEN 'STOCK_IN' WHEN 'OUT' THEN 'STOCK_OUT' ELSE 'ADJUSTMENT' END;

  -- The header/document number is unique. A repeated document cannot apply stock twice.
  EXECUTE format('INSERT INTO %I SELECT (jsonb_populate_record(NULL::%I,$1)).*',v_table,v_table) USING p_header;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'sku_id' LOOP
    v_sku := (v_item->>'sku_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    IF v_quantity IS NULL OR v_quantity<=0 OR v_quantity>9999999999 THEN RAISE EXCEPTION 'Invalid stock quantity'; END IF;
    IF NOT EXISTS (SELECT 1 FROM skus WHERE id=v_sku AND school_id=v_school) THEN
      RAISE EXCEPTION 'SKU outside school';
    END IF;
    IF p_kind='ADJUST' AND v_item->>'adjustment_type' NOT IN ('INCREASE','DECREASE') THEN
      RAISE EXCEPTION 'Invalid adjustment type';
    END IF;
    v_delta := CASE WHEN p_kind='OUT' OR (p_kind='ADJUST' AND v_item->>'adjustment_type'='DECREASE') THEN -v_quantity ELSE v_quantity END;
    v_cost := CASE WHEN p_kind='OUT' THEN coalesce((v_item->>'unit_price')::numeric,0) ELSE coalesce((v_item->>'unit_cost')::numeric,0) END;
    IF v_cost<0 THEN RAISE EXCEPTION 'Invalid stock cost'; END IF;
    EXECUTE format('INSERT INTO %I SELECT (jsonb_populate_record(NULL::%I,$1)).*',v_detail_table,v_detail_table) USING v_item;
    INSERT INTO inventory_stock(school_id,location_id,sku_id,quantity) VALUES(v_school,v_location,v_sku,0)
      ON CONFLICT(school_id,location_id,sku_id) DO NOTHING;
    SELECT quantity INTO v_previous FROM inventory_stock
      WHERE school_id=v_school AND location_id=v_location AND sku_id=v_sku FOR UPDATE;
    v_current := v_previous+v_delta;
    IF v_current<0 THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
    UPDATE inventory_stock SET quantity=v_current,updated_at=now()
      WHERE school_id=v_school AND location_id=v_location AND sku_id=v_sku;
    v_movement := CASE p_kind WHEN 'IN' THEN 'STOCK_IN' WHEN 'OUT' THEN 'STOCK_OUT'
      ELSE CASE WHEN v_delta>0 THEN 'ADJUSTMENT_IN' ELSE 'ADJUSTMENT_OUT' END END;
    INSERT INTO inventory_stock_ledger(school_id,location_id,sku_id,movement_type,reference_type,reference_id,
      quantity,previous_balance,new_balance,unit_cost,notes,created_by)
    VALUES(v_school,v_location,v_sku,v_movement,v_reference,v_id,v_delta,v_previous,v_current,v_cost,
      v_reference||' '||coalesce(p_header->>'receipt_number',p_header->>'issue_number',p_header->>'adjustment_number'),v_actor);
  END LOOP;
  RETURN p_header || jsonb_build_object('items',p_items);
END $$;

REVOKE ALL ON FUNCTION inventory_direct_stock_atomic(text,jsonb,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION inventory_direct_stock_atomic(text,jsonb,jsonb) TO service_role;
END IF; END $$;
