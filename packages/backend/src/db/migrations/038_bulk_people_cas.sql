-- Program 04B: optimistic, tenant-scoped update of selected master fields.
CREATE OR REPLACE FUNCTION smart_people_bulk_update_atomic(p_school uuid,p_actor uuid,p_kind text,p_data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_user uuid; v_identifier text; v_before jsonb; v_changes jsonb; v_updated uuid;
BEGIN
  IF p_kind NOT IN ('students','staff') THEN RAISE EXCEPTION 'Unknown bulk kind'; END IF;
  IF NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND school_id=p_school AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Actor outside school'; END IF;
  v_identifier:=nullif(trim(p_data->>'identifier'),'');v_changes:=p_data->'changes';
  IF v_identifier IS NULL OR v_changes IS NULL OR v_changes='{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_object_keys(v_changes) key WHERE key NOT IN ('first_name','last_name','phone')) THEN RAISE EXCEPTION 'Invalid update fields'; END IF;
  IF v_changes ? 'first_name' AND (nullif(trim(v_changes->>'first_name'),'') IS NULL OR length(v_changes->>'first_name')>100) THEN RAISE EXCEPTION 'Invalid first name'; END IF;
  IF v_changes ? 'last_name' AND length(v_changes->>'last_name')>100 THEN RAISE EXCEPTION 'Invalid last name'; END IF;
  IF v_changes ? 'phone' AND length(v_changes->>'phone')>50 THEN RAISE EXCEPTION 'Invalid phone'; END IF;
  IF p_kind='students' THEN SELECT user_id INTO v_user FROM student_profiles WHERE school_id=p_school AND lower(admission_number)=lower(v_identifier);
  ELSE SELECT user_id INTO v_user FROM staff_profiles WHERE school_id=p_school AND lower(employee_code)=lower(v_identifier); END IF;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Data not found in school'; END IF;
  SELECT jsonb_build_object('first_name',first_name,'last_name',last_name,'phone',phone) INTO v_before FROM users WHERE id=v_user AND school_id=p_school AND deleted_at IS NULL;
  IF v_before IS NULL THEN RAISE EXCEPTION 'Data not found in school'; END IF;
  UPDATE users SET first_name=CASE WHEN v_changes ? 'first_name' THEN v_changes->>'first_name' ELSE first_name END,
    last_name=CASE WHEN v_changes ? 'last_name' THEN nullif(v_changes->>'last_name','') ELSE last_name END,
    phone=CASE WHEN v_changes ? 'phone' THEN nullif(v_changes->>'phone','') ELSE phone END,
    updated_at=clock_timestamp()
    WHERE id=v_user AND school_id=p_school AND updated_at=(p_data->>'expected_updated_at')::timestamptz RETURNING id INTO v_updated;
  IF v_updated IS NULL THEN RAISE EXCEPTION 'Data changed since preview'; END IF;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,old_values,new_values)
    VALUES(p_school,p_actor,'UPDATE',CASE WHEN p_kind='students' THEN 'STUDENTS' ELSE 'PEOPLE' END,p_kind,v_user::text,v_before,v_changes);
  RETURN v_user;
END $$;
REVOKE ALL ON FUNCTION smart_people_bulk_update_atomic(uuid,uuid,text,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION smart_people_bulk_update_atomic(uuid,uuid,text,jsonb) TO service_role;
END IF; END $$;
