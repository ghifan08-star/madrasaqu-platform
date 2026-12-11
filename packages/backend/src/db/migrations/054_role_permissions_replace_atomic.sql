-- Backend-only replacement of a role's complete grant set and audit record.
CREATE OR REPLACE FUNCTION role_permissions_replace_atomic(
  p_role_id uuid, p_actor_id uuid, p_grants jsonb
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role roles%ROWTYPE;
  v_actor users%ROWTYPE;
  v_grant jsonb;
  v_permission_id uuid;
  v_scope_id uuid;
  v_scope_code text;
  v_seen uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_grants IS NULL OR jsonb_typeof(p_grants) <> 'array' THEN
    RAISE EXCEPTION 'Invalid role grant list';
  END IF;
  SELECT * INTO v_role FROM roles WHERE id=p_role_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
  SELECT * INTO v_actor FROM users WHERE id=p_actor_id AND deleted_at IS NULL;
  IF NOT FOUND OR NOT (
    (v_actor.school_id IS NULL AND v_actor.is_platform_owner=true) OR
    (v_role.school_id IS NOT NULL AND v_actor.school_id=v_role.school_id)
  ) THEN RAISE EXCEPTION 'Actor outside role tenant'; END IF;
  FOR v_grant IN SELECT value FROM jsonb_array_elements(p_grants) LOOP
    IF jsonb_typeof(v_grant) <> 'object' OR NOT (v_grant ? 'permissionId') OR NOT (v_grant ? 'dataScopeId') THEN
      RAISE EXCEPTION 'Invalid role grant';
    END IF;
    v_permission_id := (v_grant->>'permissionId')::uuid;
    v_scope_id := (v_grant->>'dataScopeId')::uuid;
    IF v_permission_id = ANY(v_seen) THEN RAISE EXCEPTION 'Duplicate role permission'; END IF;
    v_seen := array_append(v_seen,v_permission_id);
    IF NOT EXISTS (SELECT 1 FROM permissions WHERE id=v_permission_id) THEN RAISE EXCEPTION 'Permission not found'; END IF;
    SELECT code INTO v_scope_code FROM data_scopes WHERE id=v_scope_id;
    IF NOT FOUND OR (v_role.school_id IS NOT NULL AND v_scope_code='ALL_SCHOOLS') THEN
      RAISE EXCEPTION 'Role scope unavailable for tenant';
    END IF;
  END LOOP;
  DELETE FROM role_permissions WHERE role_id=p_role_id;
  FOR v_grant IN SELECT value FROM jsonb_array_elements(p_grants) LOOP
    INSERT INTO role_permissions(role_id,permission_id,data_scope_id,school_id)
    VALUES(p_role_id,(v_grant->>'permissionId')::uuid,(v_grant->>'dataScopeId')::uuid,v_role.school_id);
  END LOOP;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
  VALUES(v_role.school_id,p_actor_id,'UPDATE_ROLE_PERMISSIONS','RBAC','role_rights',p_role_id::text,
         jsonb_build_object('count',cardinality(v_seen),'permissionIds',to_jsonb(v_seen)));
  RETURN cardinality(v_seen);
END $$;

REVOKE ALL ON FUNCTION role_permissions_replace_atomic(uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION role_permissions_replace_atomic(uuid,uuid,jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION role_permissions_replace_atomic(uuid,uuid,jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION role_permissions_replace_atomic(uuid,uuid,jsonb) TO service_role;
  END IF;
END $$;
