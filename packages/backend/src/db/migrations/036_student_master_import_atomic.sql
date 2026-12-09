-- Program 04A: one student and its explicit existing academic placement per transaction.
CREATE OR REPLACE FUNCTION student_master_import_atomic(p_school uuid, p_actor uuid, p_data jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_type uuid; v_role uuid; v_user uuid; v_session uuid; v_class uuid; v_section uuid; v_class_section uuid;
  v_location uuid; v_admission text; v_username text; v_first text; v_email text;
  v_session_name text; v_class_name text; v_section_name text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM users u WHERE u.id=p_actor AND u.deleted_at IS NULL AND u.school_id=p_school) THEN
    RAISE EXCEPTION 'Import actor outside school';
  END IF;
  v_admission:=nullif(trim(p_data->>'admission_number'),'');
  v_first:=nullif(trim(p_data->>'first_name'),'');
  v_username:=nullif(trim(p_data->>'username'),'');
  v_email:=nullif(trim(p_data->>'email'),'');
  IF v_admission IS NULL OR length(v_admission)>50 OR v_first IS NULL OR length(v_first)>100 OR v_username IS NULL THEN
    RAISE EXCEPTION 'Required student field invalid';
  END IF;
  v_location:=nullif(p_data->>'location_id','')::uuid;
  IF NOT EXISTS(SELECT 1 FROM locations WHERE id=v_location AND school_id=p_school AND status='ACTIVE' AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Branch outside school';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text||':'||lower(v_admission),0));
  SELECT id,name INTO v_session,v_session_name FROM academic_sessions WHERE school_id=p_school AND lower(name)=lower(p_data->>'academic_session') AND deleted_at IS NULL AND status='ACTIVE' LIMIT 1;
  SELECT id,name INTO v_class,v_class_name FROM classes WHERE school_id=p_school AND lower(name)=lower(p_data->>'class_name') AND deleted_at IS NULL AND status='ACTIVE' LIMIT 1;
  SELECT id,name INTO v_section,v_section_name FROM sections WHERE school_id=p_school AND lower(name)=lower(p_data->>'section_name') AND deleted_at IS NULL AND status='ACTIVE' LIMIT 1;
  SELECT id INTO v_class_section FROM academic_class_sections WHERE school_id=p_school AND academic_session_id=v_session
    AND class_id=v_class AND section_id=v_section AND status='ACTIVE' AND deleted_at IS NULL;
  IF v_session IS NULL OR v_class IS NULL OR v_section IS NULL OR v_class_section IS NULL THEN
    RAISE EXCEPTION 'Academic relation invalid';
  END IF;
  IF EXISTS(SELECT 1 FROM student_profiles WHERE school_id=p_school AND lower(admission_number)=lower(v_admission)) THEN
    RAISE EXCEPTION 'Nomor Induk sudah terdaftar';
  END IF;
  SELECT id INTO v_type FROM user_types WHERE code='STUDENT' AND is_active
    AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
  IF v_type IS NULL THEN RAISE EXCEPTION 'Student user type missing'; END IF;
  INSERT INTO users(school_id,user_type_id,username,email,phone,first_name,last_name,status)
    VALUES(p_school,v_type,v_username,coalesce(v_email,v_username||'@student.sms.internal'),
      nullif(p_data->>'phone',''),v_first,nullif(p_data->>'last_name',''),'ACTIVE') RETURNING id INTO v_user;
  SELECT id INTO v_role FROM roles WHERE code='STUDENT' AND deleted_at IS NULL
    AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
  IF v_role IS NOT NULL THEN
    INSERT INTO user_roles(user_id,role_id,school_id,assigned_by) VALUES(v_user,v_role,p_school,p_actor);
  END IF;
  INSERT INTO student_profiles(user_id,school_id,admission_number,academic_session,class_name,section_name,admission_date)
    VALUES(v_user,p_school,v_admission,v_session_name,v_class_name,v_section_name,
      coalesce(nullif(p_data->>'admission_date','')::date,current_date));
  INSERT INTO student_academic_enrollments(school_id,student_user_id,academic_session_id,location_id,
    class_id,section_id,academic_class_section_id,admission_number,enrollment_status,start_date,created_by)
    VALUES(p_school,v_user,v_session,v_location,v_class,v_section,v_class_section,v_admission,'ENROLLED',
      coalesce(nullif(p_data->>'admission_date','')::date,current_date),p_actor);
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
    VALUES(p_school,p_actor,'CREATE','STUDENTS','student',v_user::text,
      jsonb_build_object('admission_number',v_admission,'source','IMPORT'));
  RETURN v_user;
END $$;
REVOKE ALL ON FUNCTION student_master_import_atomic(uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION student_master_import_atomic(uuid,uuid,jsonb) TO service_role;
END IF; END $$;
