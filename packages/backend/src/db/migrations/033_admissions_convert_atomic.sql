-- PPDB conversion: identity, profile, enrollment, application and audit commit together.
CREATE OR REPLACE FUNCTION admissions_convert_atomic(
  p_school uuid,p_application uuid,p_actor uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE app admission_applications%ROWTYPE; student users%ROWTYPE; updated admission_applications%ROWTYPE;
  v_location uuid; v_section uuid; v_class_section uuid; v_type uuid; v_role uuid;
  v_session_name text; v_class_name text; v_section_name text; v_school_code text;
  v_admission text; v_username text; v_email text; v_suffix text; v_first text; v_last text;
  v_login boolean; v_hash text; v_try integer:=0;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM users u JOIN user_types t ON t.id=u.user_type_id
    WHERE u.id=p_actor AND u.deleted_at IS NULL AND (u.school_id=p_school OR
      (t.code='SUPER_ADMIN' AND EXISTS(SELECT 1 FROM user_credentials c
        WHERE c.user_id=u.id AND c.is_super_admin AND c.login_status='ACTIVE')))) THEN
    RAISE EXCEPTION 'Conversion actor outside school';
  END IF;
  PERFORM 1 FROM schools WHERE id=p_school FOR UPDATE;
  SELECT * INTO app FROM admission_applications WHERE id=p_application AND school_id=p_school AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
  IF app.converted_student_id IS NOT NULL THEN
    SELECT * INTO student FROM users WHERE id=app.converted_student_id AND school_id=p_school;
    IF NOT FOUND THEN RAISE EXCEPTION 'Converted student missing'; END IF;
    RETURN jsonb_build_object('application',to_jsonb(app),'student',to_jsonb(student),
      'admission_number',(SELECT admission_number FROM student_profiles WHERE user_id=student.id));
  END IF;
  IF app.status='ADMITTED' THEN RAISE EXCEPTION 'Application already admitted without student'; END IF;
  v_location:=nullif(p_data->>'location_id','')::uuid;
  v_section:=coalesce(nullif(p_data->>'section_id','')::uuid,app.section_id);
  IF v_location IS NULL THEN RAISE EXCEPTION 'Branch required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM locations WHERE id=v_location AND school_id=p_school)
    OR NOT EXISTS(SELECT 1 FROM classes WHERE id=app.class_id AND school_id=p_school)
    OR (v_section IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sections WHERE id=v_section AND school_id=p_school))
    OR NOT EXISTS(SELECT 1 FROM academic_sessions WHERE id=app.academic_session_id AND school_id=p_school) THEN
    RAISE EXCEPTION 'Academic placement outside school';
  END IF;
  SELECT name INTO v_session_name FROM academic_sessions WHERE id=app.academic_session_id;
  SELECT name INTO v_class_name FROM classes WHERE id=app.class_id;
  SELECT name INTO v_section_name FROM sections WHERE id=v_section;
  IF v_section IS NOT NULL THEN
  SELECT id INTO v_class_section FROM academic_class_sections
    WHERE school_id=p_school AND academic_session_id=app.academic_session_id
      AND class_id=app.class_id AND section_id=v_section AND deleted_at IS NULL;
  IF v_class_section IS NULL THEN
    INSERT INTO academic_class_sections(school_id,academic_session_id,class_id,section_id,capacity,status)
      VALUES(p_school,app.academic_session_id,app.class_id,v_section,40,'ACTIVE')
      ON CONFLICT(school_id,academic_session_id,class_id,section_id) DO NOTHING;
    SELECT id INTO v_class_section FROM academic_class_sections WHERE school_id=p_school
      AND academic_session_id=app.academic_session_id AND class_id=app.class_id AND section_id=v_section
      AND deleted_at IS NULL;
    IF v_class_section IS NULL THEN RAISE EXCEPTION 'Class-section offering unavailable'; END IF;
  END IF;
  END IF;
  SELECT id INTO v_type FROM user_types WHERE code='STUDENT' AND is_active
    AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
  IF v_type IS NULL THEN RAISE EXCEPTION 'Student user type missing'; END IF;
  SELECT id INTO v_role FROM roles WHERE code='STUDENT' AND is_active AND deleted_at IS NULL
    AND (school_id=p_school OR school_id IS NULL) ORDER BY (school_id=p_school) DESC LIMIT 1;
  v_login:=coalesce((p_data->>'create_login_access')::boolean,false);
  v_hash:=nullif(p_data->>'password_hash','');
  IF v_login AND v_hash IS NULL THEN RAISE EXCEPTION 'Secure student credential required'; END IF;
  v_admission:=nullif(trim(p_data->>'admission_number'),'');
  IF v_admission IS NULL THEN
    v_admission:='ADM-'||extract(year from current_date)::int||'-'||lpad((floor(random()*9000)+1000)::int::text,4,'0');
  END IF;
  IF EXISTS(SELECT 1 FROM student_profiles WHERE school_id=p_school AND admission_number=v_admission) THEN
    RAISE EXCEPTION 'Admission number already exists';
  END IF;
  v_first:=regexp_replace(lower(app.student_first_name),'[^a-z0-9]','','g');
  v_last:=regexp_replace(lower(coalesce(app.student_last_name,'std')),'[^a-z0-9]','','g');
  LOOP
    v_try:=v_try+1;
    v_suffix:=lpad((floor(random()*9000)+1000)::int::text,4,'0');
    v_username:=left(v_first||'.'||v_last||'.'||v_suffix,100);
    EXIT WHEN NOT EXISTS(SELECT 1 FROM users WHERE school_id=p_school AND username=v_username AND deleted_at IS NULL);
    IF v_try>=20 THEN RAISE EXCEPTION 'Unable to allocate student username'; END IF;
  END LOOP;
  v_email:=coalesce(nullif(app.primary_contact_email,''),v_username||'@school.internal');
  IF EXISTS(SELECT 1 FROM users WHERE lower(email)=lower(v_email) AND deleted_at IS NULL) THEN
    IF v_login THEN RAISE EXCEPTION 'Student email already in use'; END IF;
    v_email:=v_username||'@student.sms.internal';
  END IF;
  INSERT INTO users(school_id,user_type_id,username,email,phone,first_name,middle_name,last_name,status)
    VALUES(p_school,v_type,v_username,v_email,app.primary_contact_phone,app.student_first_name,
      app.student_middle_name,coalesce(app.student_last_name,''),'ACTIVE') RETURNING * INTO student;
  IF v_role IS NOT NULL THEN
    INSERT INTO user_roles(user_id,role_id,school_id,assigned_by) VALUES(student.id,v_role,p_school,p_actor);
  END IF;
  IF v_login THEN
    SELECT coalesce(school_id_code,'DEFAULT') INTO v_school_code FROM locations WHERE id=v_location;
    INSERT INTO user_credentials(user_id,school_id,location_id,school_id_code,username,password_hash,login_status,is_super_admin)
      VALUES(student.id,p_school,v_location,v_school_code,v_username,v_hash,'ACTIVE',false);
  END IF;
  INSERT INTO student_profiles(user_id,school_id,admission_number,admission_date,roll_number,
    academic_session,class_name,section_name,blood_group)
    VALUES(student.id,p_school,v_admission,current_date,nullif(p_data->>'roll_number',''),
      v_session_name,v_class_name,v_section_name,app.blood_group);
  IF v_section IS NOT NULL THEN
  INSERT INTO student_academic_enrollments(school_id,student_user_id,academic_session_id,location_id,
    class_id,section_id,academic_class_section_id,admission_number,roll_number,enrollment_status,start_date,created_by)
    VALUES(p_school,student.id,app.academic_session_id,v_location,app.class_id,v_section,v_class_section,
      v_admission,nullif(p_data->>'roll_number',''),'ENROLLED',current_date,p_actor);
  END IF;
  UPDATE admission_applications SET status='ADMITTED',converted_student_id=student.id,
    converted_at=now(),section_id=v_section,updated_at=now()
    WHERE id=app.id RETURNING * INTO updated;
  IF app.enquiry_id IS NOT NULL THEN
    UPDATE admission_enquiries SET status='ADMITTED',updated_at=now()
      WHERE id=app.enquiry_id AND school_id=p_school;
  END IF;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
    VALUES(p_school,p_actor,'CONVERT_APPLICATION_TO_STUDENT','ADMISSIONS','admission_application',
      app.id::text,jsonb_build_object('converted_student_id',student.id,'admission_number',v_admission));
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
    VALUES(p_school,p_actor,'CREATE','STUDENTS','student',student.id::text,
      jsonb_build_object('admission_number',v_admission));
  RETURN jsonb_build_object('application',to_jsonb(updated),'student',to_jsonb(student),'admission_number',v_admission);
END $$;
REVOKE ALL ON FUNCTION admissions_convert_atomic(uuid,uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  GRANT EXECUTE ON FUNCTION admissions_convert_atomic(uuid,uuid,uuid,jsonb) TO service_role;
END IF; END $$;
