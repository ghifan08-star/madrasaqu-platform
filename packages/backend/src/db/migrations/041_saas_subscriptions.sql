-- Program 06: subscription records are advisory until the owner approves an access policy.
CREATE TABLE IF NOT EXISTS subscription_plans (
  code varchar(50) PRIMARY KEY,
  name varchar(100) NOT NULL,
  feature_defaults jsonb NOT NULL DEFAULT '{}'::jsonb,
  limits jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO subscription_plans (code, name) VALUES
  ('Basic', 'Basic'), ('Pro', 'Pro'), ('Enterprise', 'Enterprise')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS school_subscriptions (
  school_id uuid PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
  plan_code varchar(50) NOT NULL REFERENCES subscription_plans(code),
  status varchar(20) NOT NULL DEFAULT 'UNSPECIFIED'
    CHECK (status IN ('UNSPECIFIED', 'ACTIVE', 'EXPIRED', 'CANCELLED')),
  starts_on date,
  ends_on date,
  limits jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_period_valid CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS subscription_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  old_values jsonb,
  new_values jsonb NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subscription_history_school_created
  ON subscription_history (school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_school_subscriptions_ends_on
  ON school_subscriptions (ends_on) WHERE status = 'ACTIVE';

ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON subscription_plans, school_subscriptions, subscription_history FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON subscription_plans, school_subscriptions, subscription_history FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON subscription_plans, school_subscriptions, subscription_history TO service_role;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION saas_activate_school(
  p_school_id uuid, p_actor_user_id uuid, p_expected_status varchar,
  p_confirm_school_code varchar, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_row schools%ROWTYPE; new_row schools%ROWTYPE;
BEGIN
  SELECT * INTO old_row FROM schools WHERE id = p_school_id AND deleted_at IS NULL FOR UPDATE;
  IF old_row.id IS NULL THEN RAISE EXCEPTION 'School not found'; END IF;
  IF old_row.school_code <> p_confirm_school_code OR old_row.status <> p_expected_status THEN
    RAISE EXCEPTION 'School changed; refresh preview';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Reason required'; END IF;
  UPDATE schools SET status = 'ACTIVE', updated_at = now() WHERE id = p_school_id RETURNING * INTO new_row;
  INSERT INTO audit_logs (school_id, user_id, action, module, entity_name, record_id, old_values, new_values)
  VALUES (p_school_id, p_actor_user_id, 'ACTIVATE', 'SAAS', 'school', p_school_id::text,
    jsonb_build_object('status', old_row.status, 'reason', p_reason), jsonb_build_object('status', new_row.status));
  RETURN to_jsonb(new_row);
END $$;

REVOKE ALL ON FUNCTION saas_activate_school(uuid, uuid, varchar, varchar, text) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION saas_activate_school(uuid, uuid, varchar, varchar, text) FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION saas_activate_school(uuid, uuid, varchar, varchar, text) TO service_role;
  END IF;
END $$;

-- One database transaction for subscription change and immutable history.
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
  IF NOT EXISTS (SELECT 1 FROM schools WHERE id = p_school_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'School not found';
  END IF;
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
  RETURN to_jsonb(new_row);
END $$;

CREATE OR REPLACE FUNCTION saas_tenant_overview(p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.school_name), '[]'::jsonb)
  FROM (
    SELECT s.id, s.school_code, s.school_name, s.legal_name, s.email, s.phone,
      s.city, s.state, s.status, s.created_at,
      coalesce(sub.plan_code, 'UNASSIGNED') AS package_plan,
      coalesce(sub.status, 'UNSPECIFIED') AS subscription_status,
      sub.starts_on, sub.ends_on,
      (SELECT count(*) FROM locations l WHERE l.school_id = s.id AND l.deleted_at IS NULL) AS branch_count,
      (SELECT count(*) FROM users u WHERE u.school_id = s.id AND u.deleted_at IS NULL) AS user_count,
      (SELECT count(*) FROM student_profiles sp WHERE sp.school_id = s.id) AS active_students,
      coalesce((SELECT jsonb_object_agg(sf.feature_key, sf.is_enabled)
        FROM school_features sf WHERE sf.school_id = s.id), '{}'::jsonb) AS module_features
    FROM schools s LEFT JOIN school_subscriptions sub ON sub.school_id = s.id
    WHERE s.deleted_at IS NULL
    ORDER BY s.school_name LIMIT least(greatest(p_limit, 1), 100) OFFSET greatest(p_offset, 0)
  ) t;
$$;

REVOKE ALL ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION saas_tenant_overview(integer, integer) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON FUNCTION saas_tenant_overview(integer, integer) FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION saas_set_subscription(uuid, uuid, varchar, varchar, date, date, varchar, text) TO service_role;
    GRANT EXECUTE ON FUNCTION saas_tenant_overview(integer, integer) TO service_role;
  END IF;
END $$;
