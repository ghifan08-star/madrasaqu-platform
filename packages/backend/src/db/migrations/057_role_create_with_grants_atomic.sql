-- Backend-only role creation, initial grants, and audit in one transaction.
CREATE OR REPLACE FUNCTION role_create_with_grants_atomic(
  p_school_id uuid, p_actor_id uuid, p_code text, p_name text,
  p_description text, p_grants jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor users%ROWTYPE;
  v_role roles%ROWTYPE;
  v_grant jsonb;
  v_permission_id uuid;
  v_scope_id uuid;
  v_scope_code text;
  v_seen uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_code IS NULL OR btrim(p_code)='' OR p_name IS NULL OR btrim(p_name)='' OR
     p_grants IS NULL OR jsonb_typeof(p_grants)<>'array' THEN
    RAISE EXCEPTION 'Invalid role creation payload';
  END IF;
  SELECT * INTO v_actor FROM users WHERE id=p_actor_id AND deleted_at IS NULL;
  IF NOT FOUND OR NOT (
    (v_actor.school_id IS NULL AND v_actor.is_platform_owner=true) OR
    (p_school_id IS NOT NULL AND v_actor.school_id=p_school_id)
  ) THEN RAISE EXCEPTION 'Actor outside role tenant'; END IF;
  IF p_school_id IS NULL AND NOT (v_actor.school_id IS NULL AND v_actor.is_platform_owner=true) THEN
    RAISE EXCEPTION 'Only platform owner may create global role';
  END IF;
  FOR v_grant IN SELECT value FROM jsonb_array_elements(p_grants) LOOP
    IF jsonb_typeof(v_grant)<>'object' OR NOT (v_grant ? 'permissionId') OR NOT (v_grant ? 'dataScopeId') THEN
      RAISE EXCEPTION 'Invalid initial grant';
    END IF;
    v_permission_id := (v_grant->>'permissionId')::uuid;
    v_scope_id := (v_grant->>'dataScopeId')::uuid;
    IF v_permission_id = ANY(v_seen) THEN RAISE EXCEPTION 'Duplicate initial grant'; END IF;
    v_seen := array_append(v_seen,v_permission_id);
    IF NOT EXISTS (SELECT 1 FROM permissions WHERE id=v_permission_id) THEN RAISE EXCEPTION 'Permission not found'; END IF;
    SELECT code INTO v_scope_code FROM data_scopes WHERE id=v_scope_id;
    IF NOT FOUND OR (p_school_id IS NOT NULL AND v_scope_code='ALL_SCHOOLS') THEN
      RAISE EXCEPTION 'Role scope unavailable for tenant';
    END IF;
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtext(coalesce(p_school_id::text,'platform')||':'||upper(btrim(p_code))));
  IF EXISTS (SELECT 1 FROM roles WHERE school_id IS NOT DISTINCT FROM p_school_id
             AND upper(code)=upper(btrim(p_code)) AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Role code already exists';
  END IF;
  INSERT INTO roles(school_id,code,name,description,is_system,is_active)
  VALUES(p_school_id,upper(btrim(p_code)),btrim(p_name),p_description,false,true)
  RETURNING * INTO v_role;
  FOR v_grant IN SELECT value FROM jsonb_array_elements(p_grants) LOOP
    INSERT INTO role_permissions(role_id,permission_id,data_scope_id,school_id)
    VALUES(v_role.id,(v_grant->>'permissionId')::uuid,(v_grant->>'dataScopeId')::uuid,p_school_id);
  END LOOP;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
  VALUES(p_school_id,p_actor_id,'CREATE','RBAC','role',v_role.id::text,
    jsonb_build_object('code',v_role.code,'name',v_role.name,'permissionsCount',cardinality(v_seen)));
  RETURN to_jsonb(v_role);
END $$;

REVOKE ALL ON FUNCTION role_create_with_grants_atomic(uuid,uuid,text,text,text,jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION role_create_with_grants_atomic(uuid,uuid,text,text,text,jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION role_create_with_grants_atomic(uuid,uuid,text,text,text,jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION role_create_with_grants_atomic(uuid,uuid,text,text,text,jsonb) TO service_role;
  END IF;
END $$;
