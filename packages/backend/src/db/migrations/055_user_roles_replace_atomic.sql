-- Backend-only complete role assignment replacement with tenant guards and audit.
CREATE OR REPLACE FUNCTION user_roles_replace_atomic(
  p_user_id uuid, p_school_id uuid, p_actor_id uuid, p_role_ids jsonb
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user users%ROWTYPE;
  v_actor users%ROWTYPE;
  v_role roles%ROWTYPE;
  v_role_id uuid;
  v_seen uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_role_ids IS NULL OR jsonb_typeof(p_role_ids) <> 'array' THEN
    RAISE EXCEPTION 'Invalid role list';
  END IF;
  SELECT * INTO v_user FROM users WHERE id=p_user_id AND school_id=p_school_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found in tenant'; END IF;
  SELECT * INTO v_actor FROM users WHERE id=p_actor_id AND deleted_at IS NULL;
  IF NOT FOUND OR NOT (v_actor.school_id=p_school_id OR
    (v_actor.school_id IS NULL AND v_actor.is_platform_owner=true)) THEN
    RAISE EXCEPTION 'Actor outside user tenant';
  END IF;
  FOR v_role_id IN SELECT value::uuid FROM jsonb_array_elements_text(p_role_ids) LOOP
    IF v_role_id = ANY(v_seen) THEN RAISE EXCEPTION 'Duplicate role assignment'; END IF;
    v_seen := array_append(v_seen,v_role_id);
    SELECT * INTO v_role FROM roles WHERE id=v_role_id AND deleted_at IS NULL AND is_active=true FOR SHARE;
    IF NOT FOUND OR (v_role.school_id IS NOT NULL AND v_role.school_id<>p_school_id) OR
      (v_role.school_id IS NULL AND v_role.code='SUPER_ADMIN') THEN
      RAISE EXCEPTION 'Role unavailable for school account';
    END IF;
    IF EXISTS (SELECT 1 FROM role_permissions rp JOIN data_scopes ds ON ds.id=rp.data_scope_id
      WHERE rp.role_id=v_role_id AND ds.code='ALL_SCHOOLS') THEN
      RAISE EXCEPTION 'Platform-wide scope unavailable for school account';
    END IF;
  END LOOP;
  DELETE FROM user_roles WHERE user_id=p_user_id;
  FOREACH v_role_id IN ARRAY v_seen LOOP
    INSERT INTO user_roles(user_id,role_id,school_id,assigned_by)
    VALUES(p_user_id,v_role_id,p_school_id,p_actor_id);
  END LOOP;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
  VALUES(p_school_id,p_actor_id,'ASSIGN_USER_ROLES','RBAC','user_roles',p_user_id::text,
         jsonb_build_object('roleIds',to_jsonb(v_seen)));
  RETURN cardinality(v_seen);
END $$;

REVOKE ALL ON FUNCTION user_roles_replace_atomic(uuid,uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION user_roles_replace_atomic(uuid,uuid,uuid,jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION user_roles_replace_atomic(uuid,uuid,uuid,jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION user_roles_replace_atomic(uuid,uuid,uuid,jsonb) TO service_role;
  END IF;
END $$;
