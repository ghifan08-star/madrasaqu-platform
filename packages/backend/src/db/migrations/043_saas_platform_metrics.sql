-- Bounded, database-side governance metrics; no provider-specific telemetry.
CREATE OR REPLACE FUNCTION saas_platform_metrics()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT jsonb_build_object(
    'tenant_count', (SELECT count(*) FROM schools WHERE deleted_at IS NULL),
    'active_schools', (SELECT count(*) FROM schools WHERE deleted_at IS NULL AND status = 'ACTIVE'),
    'branch_count', (SELECT count(*) FROM locations WHERE deleted_at IS NULL),
    'user_count', (SELECT count(*) FROM users WHERE school_id IS NOT NULL AND deleted_at IS NULL),
    'student_count', (SELECT count(*) FROM student_profiles),
    'expiring_30d', (SELECT count(*) FROM school_subscriptions WHERE status = 'ACTIVE' AND ends_on BETWEEN current_date AND current_date + 30),
    'subscription_statuses', coalesce((SELECT jsonb_object_agg(status, total) FROM (SELECT status, count(*) AS total FROM school_subscriptions GROUP BY status) x), '{}'::jsonb),
    'plan_distribution', coalesce((SELECT jsonb_object_agg(plan_code, total) FROM (SELECT plan_code, count(*) AS total FROM school_subscriptions GROUP BY plan_code) x), '{}'::jsonb),
    'recent_actions', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT action, entity_name, record_id, created_at FROM audit_logs WHERE module = 'SAAS' ORDER BY created_at DESC LIMIT 10) x), '[]'::jsonb)
  );
$$;

DROP FUNCTION saas_tenant_overview(integer, integer);
CREATE FUNCTION saas_tenant_overview(p_limit integer, p_offset integer, p_search text, p_status varchar)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.school_name), '[]'::jsonb)
  FROM (
    SELECT s.id, s.school_code, s.school_name, s.legal_name, s.email, s.phone,
      s.city, s.state, s.status, s.created_at,
      coalesce(sub.plan_code, 'UNASSIGNED') AS package_plan,
      coalesce(sub.status, 'UNSPECIFIED') AS subscription_status,
      sub.starts_on, sub.ends_on,
      (SELECT count(*) FROM locations l WHERE l.school_id = s.id AND l.deleted_at IS NULL) AS branch_count,
      coalesce((SELECT jsonb_agg(l.location_name ORDER BY l.location_name) FROM
        (SELECT location_name FROM locations WHERE school_id = s.id AND deleted_at IS NULL ORDER BY location_name LIMIT 5) l), '[]'::jsonb) AS branch_names,
      (SELECT count(*) FROM users u WHERE u.school_id = s.id AND u.deleted_at IS NULL) AS user_count,
      (SELECT count(*) FROM student_profiles sp WHERE sp.school_id = s.id) AS active_students,
      coalesce(plan.feature_defaults, '{}'::jsonb) ||
        coalesce((SELECT jsonb_object_agg(sf.feature_key, sf.is_enabled) FROM school_features sf WHERE sf.school_id = s.id), '{}'::jsonb) AS module_features
    FROM schools s LEFT JOIN school_subscriptions sub ON sub.school_id = s.id
      LEFT JOIN subscription_plans plan ON plan.code = sub.plan_code
    WHERE s.deleted_at IS NULL
      AND (p_search = '' OR s.school_name ILIKE '%' || p_search || '%' OR s.school_code ILIKE '%' || p_search || '%' OR s.legal_name ILIKE '%' || p_search || '%' OR s.city ILIKE '%' || p_search || '%')
      AND (p_status = 'ALL' OR s.status = p_status OR (p_status = 'INACTIVE' AND s.status <> 'ACTIVE'))
    ORDER BY s.school_name LIMIT least(greatest(p_limit, 1), 100) OFFSET greatest(p_offset, 0)
  ) t;
$$;

REVOKE ALL ON FUNCTION saas_platform_metrics() FROM PUBLIC;
REVOKE ALL ON FUNCTION saas_tenant_overview(integer, integer, text, varchar) FROM PUBLIC;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION saas_platform_metrics() FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON FUNCTION saas_tenant_overview(integer, integer, text, varchar) FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION saas_platform_metrics() TO service_role;
    GRANT EXECUTE ON FUNCTION saas_tenant_overview(integer, integer, text, varchar) TO service_role;
  END IF;
END $$;
