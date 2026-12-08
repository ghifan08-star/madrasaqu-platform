-- Inventory order receipt/fulfillment; each RPC call is one PostgreSQL transaction.
CREATE TABLE IF NOT EXISTS inventory_order_operations (
  school_id uuid NOT NULL REFERENCES schools(id),
  kind text NOT NULL CHECK(kind IN ('PO_RECEIVE','SO_FULFILL')),
  request_key text NOT NULL,
  payload_hash text NOT NULL,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(school_id,kind,request_key)
);
CREATE INDEX IF NOT EXISTS idx_inventory_order_operations_created ON inventory_order_operations(created_at);

CREATE OR REPLACE FUNCTION inventory_apply_order_stock(
  p_school uuid,p_location uuid,p_sku uuid,p_delta numeric,p_movement text,p_reference text,
  p_order uuid,p_cost numeric,p_notes text,p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_previous numeric(12,2); v_next numeric(12,2);
BEGIN
  IF p_delta IS NULL OR p_delta=0 OR p_delta<>round(p_delta,2) OR p_cost<0 THEN RAISE EXCEPTION 'Invalid stock movement'; END IF;
  IF NOT EXISTS(SELECT 1 FROM locations WHERE id=p_location AND school_id=p_school)
    OR NOT EXISTS(SELECT 1 FROM skus WHERE id=p_sku AND school_id=p_school) THEN
    RAISE EXCEPTION 'Stock target outside school';
  END IF;
  INSERT INTO inventory_stock(school_id,location_id,sku_id,quantity) VALUES(p_school,p_location,p_sku,0)
    ON CONFLICT(school_id,location_id,sku_id) DO NOTHING;
  SELECT quantity INTO v_previous FROM inventory_stock
    WHERE school_id=p_school AND location_id=p_location AND sku_id=p_sku FOR UPDATE;
  v_next:=v_previous+p_delta;
  IF v_next<0 THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
  UPDATE inventory_stock SET quantity=v_next,updated_at=now()
    WHERE school_id=p_school AND location_id=p_location AND sku_id=p_sku;
  INSERT INTO inventory_stock_ledger(school_id,location_id,sku_id,movement_type,reference_type,reference_id,
    quantity,previous_balance,new_balance,unit_cost,notes,created_by)
  VALUES(p_school,p_location,p_sku,p_movement,p_reference,p_order,p_delta,v_previous,v_next,p_cost,p_notes,p_actor);
END $$;

CREATE OR REPLACE FUNCTION inventory_receive_purchase_order_atomic(
  p_school uuid,p_location uuid,p_order uuid,p_items jsonb,p_actor uuid,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE o purchase_orders%ROWTYPE; line purchase_order_items%ROWTYPE; item jsonb;
  qty numeric(12,2); cost numeric(12,2); h text; saved inventory_order_operations%ROWTYPE; v_result jsonb;
BEGIN
  IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0
    OR (SELECT count(*)<>count(DISTINCT value->>'sku_id') FROM jsonb_array_elements(p_items)) THEN
    RAISE EXCEPTION 'Invalid or duplicate receipt lines';
  END IF;
  h:=encode(sha256(convert_to(jsonb_build_object('order',p_order,'location',p_location,'items',p_items)::text,'UTF8')),'hex');
  IF nullif(p_key,'') IS NOT NULL THEN
    IF length(p_key)>200 THEN RAISE EXCEPTION 'Invalid request key'; END IF;
    INSERT INTO inventory_order_operations(school_id,kind,request_key,payload_hash)
      VALUES(p_school,'PO_RECEIVE',p_key,h) ON CONFLICT DO NOTHING;
    SELECT * INTO saved FROM inventory_order_operations WHERE school_id=p_school AND kind='PO_RECEIVE' AND request_key=p_key FOR UPDATE;
    IF saved.payload_hash<>h THEN RAISE EXCEPTION 'Idempotency key reused'; END IF;
    IF saved.result IS NOT NULL THEN RETURN saved.result; END IF;
  END IF;
  SELECT * INTO o FROM purchase_orders WHERE id=p_order AND school_id=p_school AND location_id=p_location
    AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR o.status IN ('CANCELLED','RECEIVED') THEN RAISE EXCEPTION 'Purchase order unavailable'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'sku_id' LOOP
    qty:=(item->>'quantity_received')::numeric;
    IF qty IS NULL OR qty<=0 OR qty<>round(qty,2) THEN RAISE EXCEPTION 'Invalid received quantity'; END IF;
    IF (SELECT count(*) FROM purchase_order_items WHERE po_id=p_order AND sku_id=(item->>'sku_id')::uuid)<>1 THEN
      RAISE EXCEPTION 'Purchase line missing or ambiguous';
    END IF;
    SELECT * INTO line FROM purchase_order_items WHERE po_id=p_order AND sku_id=(item->>'sku_id')::uuid FOR UPDATE;
    IF line.quantity_received+qty>line.quantity_ordered THEN RAISE EXCEPTION 'Receipt exceeds order'; END IF;
    cost:=coalesce((item->>'unit_cost')::numeric,line.unit_price);
    IF cost<0 THEN RAISE EXCEPTION 'Invalid unit cost'; END IF;
    UPDATE purchase_order_items SET quantity_received=quantity_received+qty WHERE id=line.id;
    PERFORM inventory_apply_order_stock(p_school,p_location,line.sku_id,qty,'PURCHASE_RECEIPT',
      'PURCHASE_ORDER',p_order,cost,'PO Receipt '||o.po_number,p_actor);
  END LOOP;
  UPDATE purchase_orders SET status=CASE WHEN NOT EXISTS(
    SELECT 1 FROM purchase_order_items WHERE po_id=p_order AND quantity_received<quantity_ordered)
    THEN 'RECEIVED' ELSE 'PARTIALLY_RECEIVED' END,updated_at=now(),updated_by=p_actor
    WHERE id=p_order RETURNING * INTO o;
  v_result:=to_jsonb(o)||jsonb_build_object('items',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]'::jsonb)
    FROM purchase_order_items i WHERE i.po_id=p_order));
  IF nullif(p_key,'') IS NOT NULL THEN UPDATE inventory_order_operations SET result=v_result
    WHERE school_id=p_school AND kind='PO_RECEIVE' AND request_key=p_key; END IF;
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION inventory_fulfill_sales_order_atomic(
  p_school uuid,p_location uuid,p_order uuid,p_items jsonb,p_actor uuid,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE o sales_orders%ROWTYPE; line sales_order_items%ROWTYPE; item jsonb;
  qty numeric(12,2); h text; saved inventory_order_operations%ROWTYPE; v_result jsonb;
BEGIN
  IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0
    OR (SELECT count(*)<>count(DISTINCT value->>'sku_id') FROM jsonb_array_elements(p_items)) THEN
    RAISE EXCEPTION 'Invalid or duplicate fulfillment lines';
  END IF;
  h:=encode(sha256(convert_to(jsonb_build_object('order',p_order,'location',p_location,'items',p_items)::text,'UTF8')),'hex');
  IF nullif(p_key,'') IS NOT NULL THEN
    IF length(p_key)>200 THEN RAISE EXCEPTION 'Invalid request key'; END IF;
    INSERT INTO inventory_order_operations(school_id,kind,request_key,payload_hash)
      VALUES(p_school,'SO_FULFILL',p_key,h) ON CONFLICT DO NOTHING;
    SELECT * INTO saved FROM inventory_order_operations WHERE school_id=p_school AND kind='SO_FULFILL' AND request_key=p_key FOR UPDATE;
    IF saved.payload_hash<>h THEN RAISE EXCEPTION 'Idempotency key reused'; END IF;
    IF saved.result IS NOT NULL THEN RETURN saved.result; END IF;
  END IF;
  SELECT * INTO o FROM sales_orders WHERE id=p_order AND school_id=p_school AND location_id=p_location
    AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR o.status IN ('CANCELLED','FULFILLED') THEN RAISE EXCEPTION 'Sales order unavailable'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'sku_id' LOOP
    qty:=(item->>'quantity_fulfilled')::numeric;
    IF qty IS NULL OR qty<=0 OR qty<>round(qty,2) THEN RAISE EXCEPTION 'Invalid fulfilled quantity'; END IF;
    IF (SELECT count(*) FROM sales_order_items WHERE so_id=p_order AND sku_id=(item->>'sku_id')::uuid)<>1 THEN
      RAISE EXCEPTION 'Sales line missing or ambiguous';
    END IF;
    SELECT * INTO line FROM sales_order_items WHERE so_id=p_order AND sku_id=(item->>'sku_id')::uuid FOR UPDATE;
    IF line.quantity_fulfilled+qty>line.quantity_ordered THEN RAISE EXCEPTION 'Fulfillment exceeds order'; END IF;
    UPDATE sales_order_items SET quantity_fulfilled=quantity_fulfilled+qty WHERE id=line.id;
    PERFORM inventory_apply_order_stock(p_school,p_location,line.sku_id,-qty,'SALES_FULFILLMENT',
      'SALES_ORDER',p_order,line.unit_price,'SO Fulfillment '||o.so_number||' for '||o.customer_name,p_actor);
  END LOOP;
  UPDATE sales_orders SET status=CASE WHEN NOT EXISTS(
    SELECT 1 FROM sales_order_items WHERE so_id=p_order AND quantity_fulfilled<quantity_ordered)
    THEN 'FULFILLED' ELSE 'PARTIALLY_FULFILLED' END,updated_at=now(),updated_by=p_actor
    WHERE id=p_order RETURNING * INTO o;
  v_result:=to_jsonb(o)||jsonb_build_object('items',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]'::jsonb)
    FROM sales_order_items i WHERE i.so_id=p_order));
  IF nullif(p_key,'') IS NOT NULL THEN UPDATE inventory_order_operations SET result=v_result
    WHERE school_id=p_school AND kind='SO_FULFILL' AND request_key=p_key; END IF;
  RETURN v_result;
END $$;

REVOKE ALL ON TABLE inventory_order_operations FROM PUBLIC;
REVOKE ALL ON FUNCTION inventory_apply_order_stock(uuid,uuid,uuid,numeric,text,text,uuid,numeric,text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION inventory_receive_purchase_order_atomic(uuid,uuid,uuid,jsonb,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION inventory_fulfill_sales_order_atomic(uuid,uuid,uuid,jsonb,uuid,text) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT SELECT,INSERT,UPDATE ON inventory_order_operations TO service_role;
  GRANT EXECUTE ON FUNCTION inventory_apply_order_stock(uuid,uuid,uuid,numeric,text,text,uuid,numeric,text,uuid) TO service_role;
  GRANT EXECUTE ON FUNCTION inventory_receive_purchase_order_atomic(uuid,uuid,uuid,jsonb,uuid,text) TO service_role;
  GRANT EXECUTE ON FUNCTION inventory_fulfill_sales_order_atomic(uuid,uuid,uuid,jsonb,uuid,text) TO service_role;
END IF; END $$;
