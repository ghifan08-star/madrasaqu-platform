-- Additive financial demand operations. Requires 013 and 027.
ALTER TABLE fee_operation_requests DROP CONSTRAINT IF EXISTS fee_operation_requests_kind_check;
ALTER TABLE fee_operation_requests ADD CONSTRAINT fee_operation_requests_kind_check
 CHECK (kind IN ('PAYMENT','REFUND','DEMAND_GENERATION','ADJUSTMENT'));

CREATE OR REPLACE FUNCTION fee_adjust_atomic(p_school uuid,p_actor uuid,p_key text,p_hash text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE saved fee_operation_requests%ROWTYPE; d student_fee_demands%ROWTYPE; a fee_demand_adjustments%ROWTYPE;
 amt numeric(12,2); current_outstanding numeric(12,2); next_discount numeric(12,2); next_waiver numeric(12,2); next_late numeric(12,2); next_net numeric(12,2);
BEGIN
 IF length(p_key)<8 OR length(p_hash)<32 THEN RAISE EXCEPTION 'Invalid adjustment request'; END IF;
 INSERT INTO fee_operation_requests(school_id,kind,request_key,payload_hash) VALUES(p_school,'ADJUSTMENT',p_key,p_hash) ON CONFLICT DO NOTHING;
 SELECT * INTO saved FROM fee_operation_requests WHERE school_id=p_school AND kind='ADJUSTMENT' AND request_key=p_key FOR UPDATE;
 IF saved.payload_hash<>p_hash THEN RAISE EXCEPTION 'Idempotency key reused'; END IF;
 IF saved.result IS NOT NULL THEN RETURN saved.result; END IF;
 SELECT * INTO d FROM student_fee_demands WHERE id=(p_payload->>'demand_id')::uuid AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR d.status='CANCELLED' THEN RAISE EXCEPTION 'Demand not available'; END IF;
 amt:=(p_payload->>'amount')::numeric(12,2);
 current_outstanding:=d.net_amount-d.paid_amount;
 IF amt<=0 OR amt<>(p_payload->>'amount')::numeric OR amt>current_outstanding THEN RAISE EXCEPTION 'Adjustment exceeds outstanding balance'; END IF;
 IF nullif(trim(p_payload->>'reason'),'') IS NULL THEN RAISE EXCEPTION 'Reason required'; END IF;
 IF p_payload->>'adjustment_type' NOT IN ('WAIVER','DISCOUNT','LATE_FEE_OVERRIDE') THEN RAISE EXCEPTION 'Invalid adjustment type'; END IF;
 next_discount:=d.discount_amount+CASE WHEN p_payload->>'adjustment_type'='DISCOUNT' THEN amt ELSE 0 END;
 next_waiver:=d.waiver_amount+CASE WHEN p_payload->>'adjustment_type'='WAIVER' THEN amt ELSE 0 END;
 next_late:=greatest(0,d.late_fee_amount-CASE WHEN p_payload->>'adjustment_type'='LATE_FEE_OVERRIDE' THEN amt ELSE 0 END);
 next_net:=greatest(0,d.original_amount-next_discount-next_waiver+next_late);
 INSERT INTO fee_demand_adjustments(school_id,student_fee_demand_id,student_user_id,adjustment_type,discount_name,amount,reason,status,approved_by,created_by)
 VALUES(p_school,d.id,d.student_user_id,p_payload->>'adjustment_type',nullif(p_payload->>'discount_name',''),amt,trim(p_payload->>'reason'),'APPROVED',p_actor,p_actor) RETURNING * INTO a;
 UPDATE student_fee_demands SET discount_amount=next_discount,waiver_amount=next_waiver,late_fee_amount=next_late,net_amount=next_net,
 status=CASE WHEN paid_amount>=next_net AND next_net>0 THEN 'PAID' WHEN paid_amount>0 AND paid_amount<next_net THEN 'PARTIALLY_PAID'
  WHEN paid_amount=0 AND due_date<current_date THEN 'OVERDUE' ELSE 'UNPAID' END,updated_by=p_actor,updated_at=now()
 WHERE id=d.id RETURNING * INTO d;
 saved.result:=jsonb_build_object('adjustment',to_jsonb(a),'updated_demand',to_jsonb(d));
 UPDATE fee_operation_requests SET result=saved.result WHERE school_id=p_school AND kind='ADJUSTMENT' AND request_key=p_key;
 RETURN saved.result;
END $$;

CREATE OR REPLACE FUNCTION fee_cancel_demand_atomic(p_school uuid,p_actor uuid,p_demand uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE d student_fee_demands%ROWTYPE;
BEGIN
 IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'Cancellation reason required'; END IF;
 SELECT * INTO d FROM student_fee_demands WHERE school_id=p_school AND id=p_demand AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Demand not found'; END IF;
 IF d.status='CANCELLED' THEN RETURN to_jsonb(d); END IF;
 IF d.paid_amount>0 THEN RAISE EXCEPTION 'Paid demand cannot be cancelled'; END IF;
 UPDATE student_fee_demands SET status='CANCELLED',cancellation_reason=trim(p_reason),cancelled_by=p_actor,cancelled_at=now(),updated_by=p_actor,updated_at=now()
 WHERE id=p_demand RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;

REVOKE ALL ON FUNCTION fee_adjust_atomic(uuid,uuid,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION fee_cancel_demand_atomic(uuid,uuid,uuid,text) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION fee_adjust_atomic(uuid,uuid,text,text,jsonb) TO service_role;
  GRANT EXECUTE ON FUNCTION fee_cancel_demand_atomic(uuid,uuid,uuid,text) TO service_role;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION fee_generate_demands_atomic(p_school uuid,p_actor uuid,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE e student_academic_enrollments%ROWTYPE; s fee_structures%ROWTYPE; d student_fee_demands%ROWTYPE;
 generated jsonb:='[]'::jsonb; generated_count integer:=0; skipped_count integer:=0; billing text; serial integer;
BEGIN
 billing:=nullif(trim(p_payload->>'billing_period'),'');
 IF billing IS NULL OR nullif(p_payload->>'issue_date','') IS NULL OR nullif(p_payload->>'due_date','') IS NULL THEN RAISE EXCEPTION 'Incomplete demand request'; END IF;
 PERFORM 1 FROM schools WHERE id=p_school FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
 SELECT count(*) INTO serial FROM student_fee_demands WHERE school_id=p_school;
 FOR e IN SELECT * FROM student_academic_enrollments WHERE school_id=p_school AND enrollment_status='ENROLLED' AND deleted_at IS NULL
  AND academic_session_id=(p_payload->>'academic_session_id')::uuid AND class_id=(p_payload->>'class_id')::uuid
  AND (p_payload->>'location_id' IS NULL OR location_id=(p_payload->>'location_id')::uuid)
  AND (p_payload->>'section_id' IS NULL OR section_id=(p_payload->>'section_id')::uuid)
  AND (jsonb_array_length(coalesce(p_payload->'student_user_ids','[]'::jsonb))=0 OR student_user_id IN
   (SELECT value::uuid FROM jsonb_array_elements_text(p_payload->'student_user_ids'))) LOOP
  FOR s IN SELECT * FROM fee_structures WHERE school_id=p_school AND academic_session_id=e.academic_session_id
   AND class_id=e.class_id AND status='ACTIVE' AND deleted_at IS NULL
   AND (section_id IS NULL OR section_id=e.section_id)
   AND (location_id IS NULL OR location_id=e.location_id)
   AND (jsonb_array_length(coalesce(p_payload->'fee_structure_ids','[]'::jsonb))=0 OR id IN
    (SELECT value::uuid FROM jsonb_array_elements_text(p_payload->'fee_structure_ids'))) LOOP
    IF EXISTS(SELECT 1 FROM student_fee_demands WHERE school_id=p_school AND student_user_id=e.student_user_id
      AND academic_session_id=e.academic_session_id AND fee_head_id=s.fee_head_id AND billing_period=billing) THEN
      skipped_count:=skipped_count+1; CONTINUE;
    END IF;
    serial:=serial+1;
    INSERT INTO student_fee_demands(demand_number,school_id,student_user_id,student_enrollment_id,academic_session_id,location_id,class_id,section_id,fee_structure_id,fee_head_id,billing_period,issue_date,due_date,original_amount,net_amount,created_by)
    VALUES('DEM-'||extract(year from now())::int||'-'||lpad(serial::text,5,'0'),p_school,e.student_user_id,e.id,e.academic_session_id,e.location_id,e.class_id,e.section_id,s.id,s.fee_head_id,billing,(p_payload->>'issue_date')::date,(p_payload->>'due_date')::date,s.amount,s.amount,p_actor)
    RETURNING * INTO d;
    generated:=generated||jsonb_build_array(to_jsonb(d)); generated_count:=generated_count+1;
  END LOOP;
 END LOOP;
 IF generated_count=0 AND skipped_count=0 THEN RAISE EXCEPTION 'No active enrolled students or structures matched'; END IF;
 RETURN jsonb_build_object('message',format('Demand generation completed: %s demands generated, %s duplicate/existing demands skipped.',generated_count,skipped_count),
  'generated_count',generated_count,'skipped_count',skipped_count,'demands',generated);
END $$;
REVOKE ALL ON FUNCTION fee_generate_demands_atomic(uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
 GRANT EXECUTE ON FUNCTION fee_generate_demands_atomic(uuid,uuid,jsonb) TO service_role;
END IF; END $$;
