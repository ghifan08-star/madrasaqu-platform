-- Operation results contain tenant financial and stock data. Backend service role only.
REVOKE ALL ON TABLE fee_operation_requests, inventory_order_operations FROM PUBLIC;
ALTER TABLE fee_operation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_order_operations ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE fee_operation_requests, inventory_order_operations FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE fee_operation_requests, inventory_order_operations FROM authenticated;
  END IF;
END $$;
DO $$
DECLARE fn record; role_name text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN (
      'fee_collect_atomic','fee_refund_atomic','fee_adjust_atomic','fee_cancel_demand_atomic',
      'fee_generate_demands_atomic','inventory_direct_stock_atomic','inventory_opening_stock_atomic',
      'inventory_apply_order_stock','inventory_receive_purchase_order_atomic',
      'inventory_fulfill_sales_order_atomic','asset_lifecycle_atomic','asset_create_atomic',
      'admissions_convert_atomic') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn.signature);
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn.signature, role_name);
      END IF;
    END LOOP;
  END LOOP;
END $$;
