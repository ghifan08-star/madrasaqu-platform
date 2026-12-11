-- Backend-only complete branch access replacement with tenant guards and audit.
CREATE OR REPLACE FUNCTION user_location_access_replace_atomic(
  p_user_id uuid, p_school_id uuid, p_actor_id uuid, p_location_ids jsonb
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user users%ROWTYPE;
  v_actor users%ROWTYPE;
  v_location_id uuid;
  v_seen uuid[] := ARRAY[]::uuid[];
  v_position integer := 0;
BEGIN
  IF p_location_ids IS NULL OR jsonb_typeof(p_location_ids) <> 'array' THEN
    RAISE EXCEPTION 'Invalid location list';
  END IF;
  SELECT * INTO v_user FROM users WHERE id=p_user_id AND school_id=p_school_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found in tenant'; END IF;
  SELECT * INTO v_actor FROM users WHERE id=p_actor_id AND deleted_at IS NULL;
  IF NOT FOUND OR NOT (v_actor.school_id=p_school_id OR
    (v_actor.school_id IS NULL AND v_actor.is_platform_owner=true)) THEN
    RAISE EXCEPTION 'Actor outside user tenant';
  END IF;
  FOR v_location_id IN SELECT value::uuid FROM jsonb_array_elements_text(p_location_ids) LOOP
    IF v_location_id = ANY(v_seen) THEN RAISE EXCEPTION 'Duplicate location assignment'; END IF;
    v_seen := array_append(v_seen,v_location_id);
    PERFORM id FROM locations WHERE id=v_location_id AND school_id=p_school_id AND deleted_at IS NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable in tenant'; END IF;
  END LOOP;
  DELETE FROM user_location_access WHERE user_id=p_user_id;
  FOREACH v_location_id IN ARRAY v_seen LOOP
    v_position := v_position + 1;
    INSERT INTO user_location_access(user_id,location_id,school_id,is_primary,assigned_by)
    VALUES(p_user_id,v_location_id,p_school_id,v_position=1,p_actor_id);
  END LOOP;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
  VALUES(p_school_id,p_actor_id,'UPDATE_LOCATION_ACCESS','RBAC','user_location_access',p_user_id::text,
         jsonb_build_object('locationIds',to_jsonb(v_seen)));
  RETURN cardinality(v_seen);
END $$;

REVOKE ALL ON FUNCTION user_location_access_replace_atomic(uuid,uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION user_location_access_replace_atomic(uuid,uuid,uuid,jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION user_location_access_replace_atomic(uuid,uuid,uuid,jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION user_location_access_replace_atomic(uuid,uuid,uuid,jsonb) TO service_role;
  END IF;
END $$;
