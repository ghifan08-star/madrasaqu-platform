-- Serialize first assignment per school and include subscription changes in platform activity.
CREATE OR REPLACE FUNCTION saas_set_subscription(
  p_school_id uuid, p_actor_user_id uuid, p_plan_code varchar,
  p_status varchar, p_starts_on date, p_ends_on date,
  p_expected_status varchar, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_row school_subscriptions%ROWTYPE; new_row school_subscriptions%ROWTYPE;
BEGIN
  IF length(trim(coalesce(p_reason, ''))) < 5 THEN
    RAISE EXCEPTION 'A reason of at least five characters is required';
  END IF;
  -- Lock the parent even when no subscription row exists yet.
  PERFORM 1 FROM schools WHERE id = p_school_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
  SELECT * INTO old_row FROM school_subscriptions WHERE school_id = p_school_id FOR UPDATE;
  IF coalesce(old_row.status, 'UNSPECIFIED') <> p_expected_status THEN
    RAISE EXCEPTION 'Subscription changed; refresh preview';
  END IF;
  INSERT INTO school_subscriptions (school_id, plan_code, status, starts_on, ends_on)
  VALUES (p_school_id, p_plan_code, p_status, p_starts_on, p_ends_on)
  ON CONFLICT (school_id) DO UPDATE SET plan_code = excluded.plan_code,
    status = excluded.status, starts_on = excluded.starts_on,
    ends_on = excluded.ends_on, updated_at = now()
  RETURNING * INTO new_row;
  INSERT INTO subscription_history (school_id, actor_user_id, old_values, new_values, reason)
  VALUES (p_school_id, p_actor_user_id, to_jsonb(old_row), to_jsonb(new_row), trim(p_reason));
  INSERT INTO audit_logs (school_id, user_id, action, module, entity_name, record_id, old_values, new_values)
  VALUES (p_school_id, p_actor_user_id, 'UPDATE_SUBSCRIPTION', 'SAAS', 'school_subscription', p_school_id::text,
    to_jsonb(old_row), to_jsonb(new_row));
  RETURN to_jsonb(new_row);
END $$;

REVOKE ALL ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) TO service_role;
  END IF;
END $$;
