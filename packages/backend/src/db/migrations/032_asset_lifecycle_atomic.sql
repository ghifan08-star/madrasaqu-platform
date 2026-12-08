-- Asset history and master state share a transaction on Supabase PostgREST.
CREATE OR REPLACE FUNCTION asset_lifecycle_atomic(p_action text,p_school uuid,p_id uuid,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE a assets%ROWTYPE; next_asset assets%ROWTYPE; assign asset_assignments%ROWTYPE;
  move asset_movements%ROWTYPE; maint asset_maintenance%ROWTYPE; disposal asset_disposals%ROWTYPE;
  v_location uuid; v_user uuid; v_condition text; v_status text;
BEGIN
  IF p_action IN ('RETURN','MAINTAIN_COMPLETE') THEN
    IF p_action='RETURN' THEN
      SELECT * INTO assign FROM asset_assignments WHERE id=p_id AND school_id=p_school FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
      IF NOT assign.is_active THEN RAISE EXCEPTION 'Assignment already returned'; END IF;
      SELECT * INTO a FROM assets WHERE id=assign.asset_id AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
    ELSE
      SELECT * INTO maint FROM asset_maintenance WHERE id=p_id AND school_id=p_school FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Maintenance record not found'; END IF;
      IF maint.status='COMPLETED' THEN RAISE EXCEPTION 'Maintenance already completed'; END IF;
      SELECT * INTO a FROM assets WHERE id=maint.asset_id AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
    END IF;
  ELSE
    SELECT * INTO a FROM assets WHERE id=p_id AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Asset not found'; END IF;

  IF p_action='EDIT' THEN
    SELECT * INTO next_asset FROM jsonb_populate_record(NULL::assets,to_jsonb(a)||p_payload);
    IF NOT EXISTS(SELECT 1 FROM locations WHERE id=next_asset.current_location_id AND school_id=p_school)
      OR NOT EXISTS(SELECT 1 FROM asset_categories WHERE id=next_asset.category_id AND school_id=p_school) THEN
      RAISE EXCEPTION 'Asset reference outside school';
    END IF;
    IF (next_asset.subcategory_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM asset_subcategories WHERE id=next_asset.subcategory_id AND school_id=p_school))
      OR (next_asset.current_custodian_user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM users WHERE id=next_asset.current_custodian_user_id AND school_id=p_school))
      OR (next_asset.vendor_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_vendors WHERE id=next_asset.vendor_id AND school_id=p_school))
      OR (next_asset.purchase_order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM purchase_orders WHERE id=next_asset.purchase_order_id AND school_id=p_school)) THEN
      RAISE EXCEPTION 'Asset reference outside school';
    END IF;
    IF next_asset.current_location_id<>a.current_location_id THEN
      INSERT INTO asset_movements(school_id,asset_id,from_location_id,to_location_id,from_building,to_building,
        from_room,to_room,from_user_id,to_user_id,movement_date,reason,condition,moved_by)
      VALUES(p_school,a.id,a.current_location_id,next_asset.current_location_id,a.building,next_asset.building,
        coalesce(a.room_number,a.room),coalesce(next_asset.room_number,next_asset.room),a.current_custodian_user_id,
        next_asset.current_custodian_user_id,current_date,'Location updated via Asset Master edit',next_asset.condition,
        next_asset.updated_by);
    END IF;
    UPDATE assets SET asset_code=next_asset.asset_code,asset_name=next_asset.asset_name,category_id=next_asset.category_id,
      subcategory_id=next_asset.subcategory_id,brand=next_asset.brand,model=next_asset.model,
      serial_number=next_asset.serial_number,barcode=next_asset.barcode,asset_tag=next_asset.asset_tag,
      description=next_asset.description,purchase_date=next_asset.purchase_date,purchase_price=next_asset.purchase_price,
      vendor_id=next_asset.vendor_id,purchase_order_id=next_asset.purchase_order_id,invoice_number=next_asset.invoice_number,
      invoice_date=next_asset.invoice_date,warranty_start_date=next_asset.warranty_start_date,
      warranty_end_date=next_asset.warranty_end_date,current_location_id=next_asset.current_location_id,
      building=next_asset.building,floor=next_asset.floor,room=next_asset.room,room_number=next_asset.room_number,
      area=next_asset.area,rack=next_asset.rack,seat_desk=next_asset.seat_desk,
      current_custodian_user_id=next_asset.current_custodian_user_id,condition=next_asset.condition,status=next_asset.status,
      remarks=next_asset.remarks,useful_life_years=next_asset.useful_life_years,salvage_value=next_asset.salvage_value,
      updated_by=next_asset.updated_by,updated_at=now() WHERE id=a.id RETURNING * INTO a;
    RETURN to_jsonb(a);
  ELSIF p_action='ASSIGN' THEN
    IF a.status IN ('ASSIGNED','UNDER_MAINTENANCE','DISPOSED','RETIRED') THEN RAISE EXCEPTION 'Asset unavailable for assignment'; END IF;
    v_location:=coalesce((p_payload->>'location_id')::uuid,a.current_location_id);
    v_user:=(p_payload->>'assigned_to_user_id')::uuid;
    IF NOT EXISTS(SELECT 1 FROM locations WHERE id=v_location AND school_id=p_school)
      OR NOT EXISTS(SELECT 1 FROM users WHERE id=v_user AND school_id=p_school) THEN RAISE EXCEPTION 'Assignment outside school'; END IF;
    v_condition:=coalesce(p_payload->>'condition_at_assignment',a.condition);
    INSERT INTO asset_assignments(school_id,asset_id,assigned_to_user_id,location_id,assignment_date,
      expected_return_date,condition_at_assignment,remarks,assigned_by,is_active)
    VALUES(p_school,a.id,v_user,v_location,coalesce((p_payload->>'assignment_date')::date,current_date),
      (p_payload->>'expected_return_date')::date,v_condition,p_payload->>'remarks',(p_payload->>'assigned_by')::uuid,true)
    RETURNING * INTO assign;
    UPDATE assets SET status='ASSIGNED',current_custodian_user_id=v_user,condition=v_condition,
      updated_by=(p_payload->>'assigned_by')::uuid,updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(assign);
  ELSIF p_action='RETURN' THEN
    v_condition:=p_payload->>'condition_at_return';
    IF v_condition IS NULL THEN RAISE EXCEPTION 'Return condition required'; END IF;
    UPDATE asset_assignments SET actual_return_date=coalesce((p_payload->>'actual_return_date')::date,current_date),
      condition_at_return=v_condition,returned_by=(p_payload->>'returned_by')::uuid,
      remarks=coalesce(p_payload->>'remarks',remarks),is_active=false,updated_at=now()
      WHERE id=assign.id RETURNING * INTO assign;
    v_status:=CASE WHEN v_condition IN ('DAMAGED','CRITICAL') THEN 'DAMAGED' ELSE 'AVAILABLE' END;
    UPDATE assets SET status=v_status,condition=v_condition,current_custodian_user_id=NULL,
      updated_by=(p_payload->>'returned_by')::uuid,updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(assign);
  ELSIF p_action='TRANSFER' THEN
    v_location:=(p_payload->>'to_location_id')::uuid;
    v_user:=coalesce((p_payload->>'to_user_id')::uuid,a.current_custodian_user_id);
    IF NOT EXISTS(SELECT 1 FROM locations WHERE id=v_location AND school_id=p_school)
      OR (v_user IS NOT NULL AND NOT EXISTS(SELECT 1 FROM users WHERE id=v_user AND school_id=p_school)) THEN
      RAISE EXCEPTION 'Transfer outside school'; END IF;
    v_condition:=coalesce(p_payload->>'condition',a.condition);
    INSERT INTO asset_movements(school_id,asset_id,from_location_id,to_location_id,from_building,to_building,
      from_room,to_room,from_user_id,to_user_id,movement_date,reason,condition,remarks,moved_by)
    VALUES(p_school,a.id,a.current_location_id,v_location,a.building,p_payload->>'to_building',coalesce(a.room_number,a.room),
      p_payload->>'to_room',a.current_custodian_user_id,(p_payload->>'to_user_id')::uuid,
      coalesce((p_payload->>'movement_date')::date,current_date),p_payload->>'reason',v_condition,
      p_payload->>'remarks',(p_payload->>'moved_by')::uuid) RETURNING * INTO move;
    UPDATE assets SET current_location_id=v_location,building=coalesce(nullif(p_payload->>'to_building',''),a.building),
      room_number=coalesce(nullif(p_payload->>'to_room',''),a.room_number),
      room=coalesce(nullif(p_payload->>'to_room',''),a.room),condition=v_condition,
      current_custodian_user_id=CASE WHEN p_payload ? 'to_user_id' THEN (p_payload->>'to_user_id')::uuid ELSE a.current_custodian_user_id END,
      updated_by=(p_payload->>'moved_by')::uuid,updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(move);
  ELSIF p_action='MAINTAIN_START' THEN
    IF a.status='UNDER_MAINTENANCE' THEN RAISE EXCEPTION 'Maintenance already active'; END IF;
    IF nullif(p_payload->>'vendor_id','') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM inventory_vendors WHERE id=(p_payload->>'vendor_id')::uuid AND school_id=p_school) THEN
      RAISE EXCEPTION 'Maintenance vendor outside school';
    END IF;
    INSERT INTO asset_maintenance(school_id,asset_id,maintenance_type,service_date,vendor_id,service_provider,
      issue_description,cost,warranty_claim,status,previous_asset_status,remarks,created_by)
    VALUES(p_school,a.id,p_payload->>'maintenance_type',coalesce((p_payload->>'service_date')::date,current_date),
      (p_payload->>'vendor_id')::uuid,p_payload->>'service_provider',p_payload->>'issue_description',
      coalesce((p_payload->>'cost')::numeric,0),coalesce((p_payload->>'warranty_claim')::boolean,false),
      'IN_PROGRESS',a.status,p_payload->>'remarks',(p_payload->>'created_by')::uuid) RETURNING * INTO maint;
    UPDATE assets SET status='UNDER_MAINTENANCE',updated_by=(p_payload->>'created_by')::uuid,
      updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(maint);
  ELSIF p_action='MAINTAIN_COMPLETE' THEN
    UPDATE asset_maintenance SET status='COMPLETED',work_performed=p_payload->>'work_performed',
      cost=coalesce((p_payload->>'cost')::numeric,maint.cost),next_service_date=(p_payload->>'next_service_date')::date,
      remarks=coalesce(p_payload->>'remarks',maint.remarks),updated_at=now()
      WHERE id=maint.id RETURNING * INTO maint;
    v_status:=CASE WHEN coalesce(maint.previous_asset_status,'AVAILABLE')='UNDER_MAINTENANCE'
      THEN 'AVAILABLE' ELSE coalesce(maint.previous_asset_status,'AVAILABLE') END;
    UPDATE assets SET status=v_status,condition=coalesce(p_payload->>'final_condition','GOOD'),
      updated_by=(p_payload->>'updated_by')::uuid,updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(maint);
  ELSIF p_action='DISPOSE' THEN
    IF a.status IN ('ASSIGNED','UNDER_MAINTENANCE','DISPOSED') THEN RAISE EXCEPTION 'Asset unavailable for disposal'; END IF;
    IF nullif(p_payload->>'approved_by','') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM users WHERE id=(p_payload->>'approved_by')::uuid AND school_id=p_school) THEN
      RAISE EXCEPTION 'Approver outside school';
    END IF;
    INSERT INTO asset_disposals(school_id,asset_id,disposal_date,disposal_reason,disposal_method,
      disposal_value,approved_by,document_url,remarks,created_by)
    VALUES(p_school,a.id,coalesce((p_payload->>'disposal_date')::date,current_date),p_payload->>'disposal_reason',
      p_payload->>'disposal_method',coalesce((p_payload->>'disposal_value')::numeric,0),
      (p_payload->>'approved_by')::uuid,p_payload->>'document_url',p_payload->>'remarks',
      (p_payload->>'created_by')::uuid) RETURNING * INTO disposal;
    UPDATE assets SET status='DISPOSED',condition='CRITICAL',current_custodian_user_id=NULL,
      updated_by=(p_payload->>'created_by')::uuid,updated_at=now() WHERE id=a.id;
    RETURN to_jsonb(disposal);
  ELSIF p_action='DELETE' THEN
    IF a.status IN ('ASSIGNED','UNDER_MAINTENANCE') THEN RAISE EXCEPTION 'Asset cannot be archived while active'; END IF;
    UPDATE assets SET deleted_at=now(),status='RETIRED',updated_at=now() WHERE id=a.id;
    RETURN 'true'::jsonb;
  END IF;
  RAISE EXCEPTION 'Invalid asset operation';
END $$;
REVOKE ALL ON FUNCTION asset_lifecycle_atomic(text,uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION asset_lifecycle_atomic(text,uuid,uuid,jsonb) TO service_role;
END IF; END $$;

CREATE OR REPLACE FUNCTION asset_create_atomic(p_school uuid,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE a assets%ROWTYPE;
BEGIN
  IF (p_payload->>'school_id')::uuid<>p_school THEN RAISE EXCEPTION 'Asset school mismatch'; END IF;
  IF NOT EXISTS(SELECT 1 FROM asset_categories WHERE id=(p_payload->>'category_id')::uuid AND school_id=p_school)
    OR NOT EXISTS(SELECT 1 FROM locations WHERE id=(p_payload->>'current_location_id')::uuid AND school_id=p_school) THEN
    RAISE EXCEPTION 'Asset reference outside school';
  END IF;
  IF nullif(p_payload->>'subcategory_id','') IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM asset_subcategories WHERE id=(p_payload->>'subcategory_id')::uuid AND school_id=p_school) THEN
    RAISE EXCEPTION 'Asset subcategory outside school';
  END IF;
  IF nullif(p_payload->>'current_custodian_user_id','') IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM users WHERE id=(p_payload->>'current_custodian_user_id')::uuid AND school_id=p_school) THEN
    RAISE EXCEPTION 'Asset custodian outside school';
  END IF;
  IF (nullif(p_payload->>'vendor_id','') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM inventory_vendors WHERE id=(p_payload->>'vendor_id')::uuid AND school_id=p_school))
    OR (nullif(p_payload->>'purchase_order_id','') IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM purchase_orders WHERE id=(p_payload->>'purchase_order_id')::uuid AND school_id=p_school)) THEN
    RAISE EXCEPTION 'Asset reference outside school';
  END IF;
  INSERT INTO assets SELECT (jsonb_populate_record(NULL::assets,p_payload)).* RETURNING * INTO a;
  RETURN to_jsonb(a);
END $$;
REVOKE ALL ON FUNCTION asset_create_atomic(uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION asset_create_atomic(uuid,jsonb) TO service_role;
END IF; END $$;
