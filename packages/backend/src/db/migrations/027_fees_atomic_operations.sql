-- Financial writes execute in one database transaction through PostgREST RPC or pg.
-- Apply only after 013; no changes to historical migrations.
CREATE TABLE IF NOT EXISTS fee_operation_requests (
  school_id uuid NOT NULL REFERENCES schools(id),
  kind text NOT NULL CHECK (kind IN ('PAYMENT','REFUND')),
  request_key text NOT NULL,
  payload_hash text NOT NULL,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, kind, request_key)
);

CREATE OR REPLACE FUNCTION fee_collect_atomic(p_school uuid, p_actor uuid, p_key text, p_hash text, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  saved fee_operation_requests%ROWTYPE;
  d student_fee_demands%ROWTYPE;
  pay fee_payments%ROWTYPE;
  receipt fee_receipts%ROWTYPE;
  item jsonb;
  amount numeric(12,2);
  total numeric(12,2) := 0;
  allocation_result jsonb := '[]'::jsonb;
  n integer;
BEGIN
  IF length(p_key) < 8 OR length(p_hash) < 32 OR jsonb_array_length(p_payload->'allocations') = 0 THEN
    RAISE EXCEPTION 'Invalid payment request';
  END IF;
  INSERT INTO fee_operation_requests(school_id,kind,request_key,payload_hash)
  VALUES(p_school,'PAYMENT',p_key,p_hash) ON CONFLICT DO NOTHING;
  SELECT * INTO saved FROM fee_operation_requests WHERE school_id=p_school AND kind='PAYMENT' AND request_key=p_key FOR UPDATE;
  IF saved.payload_hash <> p_hash THEN RAISE EXCEPTION 'Idempotency key reused with different payment'; END IF;
  IF saved.result IS NOT NULL THEN RETURN saved.result; END IF;
  -- School lock serializes document numbers and concurrent payment/refund writes.
  PERFORM 1 FROM schools WHERE id=p_school FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
  SELECT count(*) INTO n FROM jsonb_array_elements(p_payload->'allocations');
  IF n <> (SELECT count(DISTINCT x->>'demand_id') FROM jsonb_array_elements(p_payload->'allocations') x) THEN
    RAISE EXCEPTION 'Duplicate demand allocation';
  END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(p_payload->'allocations') LOOP
    amount := (item->>'amount')::numeric(12,2);
    IF amount <= 0 OR amount <> (item->>'amount')::numeric THEN RAISE EXCEPTION 'Invalid allocation amount'; END IF;
    SELECT * INTO d FROM student_fee_demands WHERE id=(item->>'demand_id')::uuid AND school_id=p_school FOR UPDATE;
    IF NOT FOUND OR d.deleted_at IS NOT NULL OR d.status='CANCELLED' OR
       d.student_user_id <> (p_payload->>'student_user_id')::uuid OR
       d.location_id <> (p_payload->>'location_id')::uuid OR
       d.academic_session_id <> (p_payload->>'academic_session_id')::uuid THEN
      RAISE EXCEPTION 'Demand outside payment context';
    END IF;
    IF amount > greatest(0,d.net_amount-d.paid_amount)+0.01 THEN RAISE EXCEPTION 'Overpayment rejected'; END IF;
    total := total+amount;
  END LOOP;
  INSERT INTO fee_payments(payment_number,school_id,student_user_id,academic_session_id,location_id,payment_date,total_amount,payment_mode,transaction_reference,remarks,status,created_by)
  VALUES('PAY-'||extract(year from now())::int||'-'||lpad((1+(SELECT count(*) FROM fee_payments WHERE school_id=p_school))::text,5,'0'),p_school,
    (p_payload->>'student_user_id')::uuid,(p_payload->>'academic_session_id')::uuid,(p_payload->>'location_id')::uuid,
    (p_payload->>'payment_date')::date,total,p_payload->>'payment_mode',nullif(trim(p_payload->>'transaction_reference'),''),
    nullif(trim(p_payload->>'remarks'),''),'SUCCESS',p_actor) RETURNING * INTO pay;
  FOR item IN SELECT * FROM jsonb_array_elements(p_payload->'allocations') LOOP
    amount := (item->>'amount')::numeric(12,2);
    SELECT * INTO d FROM student_fee_demands WHERE id=(item->>'demand_id')::uuid AND school_id=p_school FOR UPDATE;
    INSERT INTO fee_payment_allocations(school_id,payment_id,student_fee_demand_id,allocated_amount)
    VALUES(p_school,pay.id,d.id,amount);
    UPDATE student_fee_demands SET paid_amount=round(paid_amount+amount,2),
      status=CASE WHEN round(paid_amount+amount,2)>=net_amount AND net_amount>0 THEN 'PAID' ELSE 'PARTIALLY_PAID' END,
      updated_by=p_actor,updated_at=now() WHERE id=d.id;
    allocation_result := allocation_result || jsonb_build_array(jsonb_build_object('demand_number',d.demand_number,'allocated_amount',amount));
  END LOOP;
  INSERT INTO fee_receipts(receipt_number,school_id,payment_id,student_user_id,academic_session_id,location_id,receipt_date,total_amount,status,created_by)
  VALUES('REC-'||extract(year from now())::int||'-'||lpad((1+(SELECT count(*) FROM fee_receipts WHERE school_id=p_school))::text,5,'0'),
    p_school,pay.id,pay.student_user_id,pay.academic_session_id,pay.location_id,pay.payment_date,total,'ACTIVE',p_actor) RETURNING * INTO receipt;
  saved.result := jsonb_build_object('payment',to_jsonb(pay),'receipt',to_jsonb(receipt),'allocations',allocation_result);
  UPDATE fee_operation_requests SET result=saved.result WHERE school_id=p_school AND kind='PAYMENT' AND request_key=p_key;
  RETURN saved.result;
END $$;

CREATE OR REPLACE FUNCTION fee_refund_atomic(p_school uuid, p_actor uuid, p_key text, p_hash text, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  saved fee_operation_requests%ROWTYPE;
  pay fee_payments%ROWTYPE;
  refund fee_refunds%ROWTYPE;
  alloc fee_payment_allocations%ROWTYPE;
  d student_fee_demands%ROWTYPE;
  amount numeric(12,2);
  remaining numeric(12,2);
  deduction numeric(12,2);
  prior_remaining numeric(12,2);
  prior_in_allocation numeric(12,2);
BEGIN
  IF length(p_key)<8 OR length(p_hash)<32 THEN RAISE EXCEPTION 'Invalid refund request'; END IF;
  INSERT INTO fee_operation_requests(school_id,kind,request_key,payload_hash)
  VALUES(p_school,'REFUND',p_key,p_hash) ON CONFLICT DO NOTHING;
  SELECT * INTO saved FROM fee_operation_requests WHERE school_id=p_school AND kind='REFUND' AND request_key=p_key FOR UPDATE;
  IF saved.payload_hash<>p_hash THEN RAISE EXCEPTION 'Idempotency key reused with different refund'; END IF;
  IF saved.result IS NOT NULL THEN RETURN saved.result; END IF;
  PERFORM 1 FROM schools WHERE id=p_school FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
  SELECT * INTO pay FROM fee_payments WHERE id=(p_payload->>'payment_id')::uuid AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  amount := (p_payload->>'refund_amount')::numeric(12,2);
  IF amount<=0 OR amount<>(p_payload->>'refund_amount')::numeric OR amount>greatest(0,pay.total_amount-pay.refunded_amount)+0.01 THEN
    RAISE EXCEPTION 'Refund exceeds remaining balance';
  END IF;
  IF nullif(trim(p_payload->>'reason'),'') IS NULL THEN RAISE EXCEPTION 'Refund reason required'; END IF;
  INSERT INTO fee_refunds(refund_number,school_id,payment_id,student_user_id,refund_amount,refund_mode,reason,reference_no,approved_by,created_by)
  VALUES('REF-'||extract(year from now())::int||'-'||lpad((1+(SELECT count(*) FROM fee_refunds WHERE school_id=p_school))::text,5,'0'),
    p_school,pay.id,pay.student_user_id,amount,coalesce(nullif(p_payload->>'refund_mode',''),'BANK_TRANSFER'),
    trim(p_payload->>'reason'),nullif(trim(p_payload->>'reference_no'),''),p_actor,p_actor) RETURNING * INTO refund;
  UPDATE fee_payments SET refunded_amount=round(refunded_amount+amount,2),
    status=CASE WHEN round(refunded_amount+amount,2)>=total_amount THEN 'REFUNDED' ELSE 'PARTIALLY_REFUNDED' END,
    updated_at=now() WHERE id=pay.id RETURNING * INTO pay;
  remaining:=amount;
  SELECT coalesce(sum(refund_amount),0) INTO prior_remaining FROM fee_refunds WHERE payment_id=pay.id AND school_id=p_school AND id<>refund.id;
  FOR alloc IN SELECT * FROM fee_payment_allocations WHERE payment_id=pay.id AND school_id=p_school ORDER BY created_at,id LOOP
    EXIT WHEN remaining<=0;
    SELECT * INTO d FROM student_fee_demands WHERE id=alloc.student_fee_demand_id AND school_id=p_school FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Payment allocation demand missing'; END IF;
    prior_in_allocation:=least(prior_remaining,alloc.allocated_amount);
    prior_remaining:=prior_remaining-prior_in_allocation;
    deduction:=least(remaining,d.paid_amount,greatest(0,alloc.allocated_amount-prior_in_allocation));
    IF deduction>0 THEN
      UPDATE student_fee_demands SET paid_amount=greatest(0,round(paid_amount-deduction,2)),
        status=CASE WHEN round(paid_amount-deduction,2)>=net_amount AND net_amount>0 THEN 'PAID'
          WHEN round(paid_amount-deduction,2)>0 THEN 'PARTIALLY_PAID'
          WHEN due_date<current_date THEN 'OVERDUE' ELSE 'UNPAID' END,
        updated_by=p_actor,updated_at=now() WHERE id=d.id;
      remaining:=remaining-deduction;
    END IF;
  END LOOP;
  IF remaining>0.01 THEN RAISE EXCEPTION 'Refund allocation mismatch'; END IF;
  saved.result:=jsonb_build_object('refund',to_jsonb(refund),'updated_payment',to_jsonb(pay));
  UPDATE fee_operation_requests SET result=saved.result WHERE school_id=p_school AND kind='REFUND' AND request_key=p_key;
  RETURN saved.result;
END $$;

REVOKE ALL ON FUNCTION fee_collect_atomic(uuid,uuid,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION fee_refund_atomic(uuid,uuid,text,text,jsonb) FROM PUBLIC;

-- Supabase backend service role may invoke RPC; anon/authenticated cannot.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT SELECT, INSERT, UPDATE ON fee_operation_requests TO service_role;
    GRANT EXECUTE ON FUNCTION fee_collect_atomic(uuid,uuid,text,text,jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION fee_refund_atomic(uuid,uuid,text,text,jsonb) TO service_role;
  END IF;
END $$;
