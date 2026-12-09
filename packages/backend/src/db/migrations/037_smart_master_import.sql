-- Program 04B: each master record is an independent atomic unit. No credentials are created.
CREATE OR REPLACE FUNCTION smart_master_import_atomic(p_school uuid,p_actor uuid,p_kind text,p_data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_id uuid; v_code text; v_name text; v_type uuid; v_role uuid; v_location uuid; v_user_type text; v_username text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND school_id=p_school AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Import actor outside school';
  END IF;
  IF p_kind NOT IN ('staff','classes','sections','subjects') THEN RAISE EXCEPTION 'Unknown import kind'; END IF;
  v_code:=nullif(trim(CASE WHEN p_kind='staff' THEN p_data->>'employee_code' ELSE p_data->>'code' END),'');
  v_name:=nullif(trim(CASE WHEN p_kind='staff' THEN p_data->>'first_name' ELSE p_data->>'name' END),'');
  IF v_code IS NULL OR length(v_code)>50 OR v_name IS NULL OR length(v_name)>100 THEN RAISE EXCEPTION 'Required field invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text||':'||p_kind||':'||lower(v_code),0));
  IF p_kind='staff' THEN
    v_user_type:=upper(p_data->>'user_type_code');
    IF v_user_type NOT IN ('TEACHER','STAFF') THEN RAISE EXCEPTION 'Invalid staff type'; END IF;
    v_location:=nullif(p_data->>'location_id','')::uuid;
    IF NOT EXISTS(SELECT 1 FROM locations WHERE id=v_location AND school_id=p_school AND status='ACTIVE' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Branch outside school'; END IF;
    IF EXISTS(SELECT 1 FROM staff_profiles WHERE school_id=p_school AND lower(employee_code)=lower(v_code)) THEN RAISE EXCEPTION 'Kode Pegawai sudah terdaftar'; END IF;
    SELECT id INTO v_type FROM user_types WHERE code=v_user_type AND is_active AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
    IF v_type IS NULL THEN RAISE EXCEPTION 'Staff user type missing'; END IF;
    v_username:='imp.'||left(encode(sha256((p_school::text||':'||v_code)::bytea),'hex'),24);
    INSERT INTO users(school_id,user_type_id,username,email,phone,first_name,last_name,status)
      VALUES(p_school,v_type,v_username,coalesce(nullif(p_data->>'email',''),v_username||'@staff.sms.internal'),nullif(p_data->>'phone',''),v_name,nullif(p_data->>'last_name',''),'ACTIVE') RETURNING id INTO v_id;
    SELECT id INTO v_role FROM roles WHERE code=v_user_type AND deleted_at IS NULL AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
    IF v_role IS NOT NULL THEN INSERT INTO user_roles(user_id,role_id,school_id,assigned_by) VALUES(v_id,v_role,p_school,p_actor); END IF;
    INSERT INTO user_location_access(user_id,location_id,school_id,is_primary,assigned_by) VALUES(v_id,v_location,p_school,true,p_actor);
    INSERT INTO staff_profiles(user_id,school_id,employee_code,department,joining_date)
      VALUES(v_id,p_school,v_code,nullif(p_data->>'department',''),coalesce(nullif(p_data->>'joining_date','')::date,current_date));
  ELSIF p_kind='classes' THEN
    IF EXISTS(SELECT 1 FROM classes WHERE school_id=p_school AND lower(code)=lower(v_code)) THEN RAISE EXCEPTION 'Kode Kelas sudah terdaftar'; END IF;
    INSERT INTO classes(school_id,code,name,display_name,numeric_order,status) VALUES(p_school,v_code,v_name,coalesce(nullif(p_data->>'display_name',''),v_name),coalesce(nullif(p_data->>'numeric_order','')::int,0),'ACTIVE') RETURNING id INTO v_id;
  ELSIF p_kind='sections' THEN
    IF EXISTS(SELECT 1 FROM sections WHERE school_id=p_school AND lower(code)=lower(v_code)) THEN RAISE EXCEPTION 'Kode Rombel sudah terdaftar'; END IF;
    INSERT INTO sections(school_id,code,name,status) VALUES(p_school,v_code,v_name,'ACTIVE') RETURNING id INTO v_id;
  ELSE
    IF EXISTS(SELECT 1 FROM subjects WHERE school_id=p_school AND lower(code)=lower(v_code)) THEN RAISE EXCEPTION 'Kode Mapel sudah terdaftar'; END IF;
    INSERT INTO subjects(school_id,code,name,short_name,description,status) VALUES(p_school,v_code,v_name,nullif(p_data->>'short_name',''),nullif(p_data->>'description',''),'ACTIVE') RETURNING id INTO v_id;
  END IF;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
    VALUES(p_school,p_actor,'CREATE',CASE WHEN p_kind='staff' THEN 'PEOPLE' ELSE 'ACADEMICS' END,p_kind,v_id::text,jsonb_build_object('code',v_code,'source','IMPORT'));
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION smart_master_import_atomic(uuid,uuid,text,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION smart_master_import_atomic(uuid,uuid,text,jsonb) TO service_role;
END IF; END $$;
