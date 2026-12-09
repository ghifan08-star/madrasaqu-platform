-- Program 06C: atomic configuration and audit for backend-only SaaS operations.
CREATE OR REPLACE FUNCTION saas_set_feature(
  p_school_id uuid, p_actor_user_id uuid, p_feature_key varchar,
  p_enabled boolean, p_configuration jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_row school_features%ROWTYPE; new_row school_features%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM schools WHERE id = p_school_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'School not found';
  END IF;
  SELECT * INTO old_row FROM school_features WHERE school_id = p_school_id AND feature_key = p_feature_key FOR UPDATE;
  INSERT INTO school_features (school_id, feature_key, is_enabled, configuration)
  VALUES (p_school_id, p_feature_key, p_enabled, coalesce(p_configuration, '{}'::jsonb))
  ON CONFLICT (school_id, feature_key) DO UPDATE SET is_enabled = excluded.is_enabled,
    configuration = excluded.configuration, updated_at = now()
  RETURNING * INTO new_row;
  INSERT INTO audit_logs (school_id, user_id, action, module, entity_name, record_id, old_values, new_values)
  VALUES (p_school_id, p_actor_user_id, 'UPDATE_FEATURE', 'SAAS', 'school_feature', p_feature_key,
    to_jsonb(old_row), to_jsonb(new_row));
  RETURN to_jsonb(new_row);
END $$;

CREATE OR REPLACE FUNCTION saas_set_plan(
  p_actor_user_id uuid, p_code varchar, p_feature_defaults jsonb,
  p_limits jsonb, p_is_active boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_row subscription_plans%ROWTYPE; new_row subscription_plans%ROWTYPE;
BEGIN
  SELECT * INTO old_row FROM subscription_plans WHERE code = p_code FOR UPDATE;
  IF old_row.code IS NULL THEN RAISE EXCEPTION 'Plan not found'; END IF;
  UPDATE subscription_plans SET feature_defaults = p_feature_defaults,
    limits = p_limits, is_active = p_is_active, updated_at = now()
  WHERE code = p_code RETURNING * INTO new_row;
  INSERT INTO audit_logs (school_id, user_id, action, module, entity_name, record_id, old_values, new_values)
  VALUES (NULL, p_actor_user_id, 'UPDATE_PLAN', 'SAAS', 'subscription_plan', p_code,
    to_jsonb(old_row), to_jsonb(new_row));
  RETURN to_jsonb(new_row);
END $$;

REVOKE ALL ON FUNCTION saas_set_feature(uuid, uuid, varchar, boolean, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION saas_set_plan(uuid, varchar, jsonb, jsonb, boolean) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION saas_set_feature(uuid, uuid, varchar, boolean, jsonb) FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON FUNCTION saas_set_plan(uuid, varchar, jsonb, jsonb, boolean) FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION saas_set_feature(uuid, uuid, varchar, boolean, jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION saas_set_plan(uuid, varchar, jsonb, jsonb, boolean) TO service_role;
  END IF;
END $$;
