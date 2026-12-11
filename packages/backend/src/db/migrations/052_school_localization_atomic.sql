-- Backend-only atomic localization update for Supabase RPC and PostgreSQL.
CREATE OR REPLACE FUNCTION school_update_localization_atomic(
  p_school_id uuid, p_actor_user_id uuid, p_updates jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  old_school schools%ROWTYPE;
  new_school schools%ROWTYPE;
  v_setting_key text;
  v_setting_value text;
BEGIN
  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' OR p_updates = '{}'::jsonb THEN
    RAISE EXCEPTION 'Localization update is empty';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_updates) AS k(key)
             WHERE k.key NOT IN ('currency','currency_symbol','currency_position','decimal_places','date_format','time_format','timezone','locale')) THEN
    RAISE EXCEPTION 'Unsupported localization field';
  END IF;
  SELECT * INTO old_school FROM schools WHERE id=p_school_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id=p_actor_user_id AND deleted_at IS NULL
                 AND (school_id=p_school_id OR (school_id IS NULL AND is_platform_owner=true))) THEN
    RAISE EXCEPTION 'Actor does not belong to school';
  END IF;
  UPDATE schools SET
    currency=CASE WHEN p_updates ? 'currency' THEN p_updates->>'currency' ELSE currency END,
    currency_symbol=CASE WHEN p_updates ? 'currency_symbol' THEN p_updates->>'currency_symbol' ELSE currency_symbol END,
    currency_position=CASE WHEN p_updates ? 'currency_position' THEN p_updates->>'currency_position' ELSE currency_position END,
    decimal_places=CASE WHEN p_updates ? 'decimal_places' THEN (p_updates->>'decimal_places')::integer ELSE decimal_places END,
    date_format=CASE WHEN p_updates ? 'date_format' THEN p_updates->>'date_format' ELSE date_format END,
    time_format=CASE WHEN p_updates ? 'time_format' THEN p_updates->>'time_format' ELSE time_format END,
    timezone=CASE WHEN p_updates ? 'timezone' THEN p_updates->>'timezone' ELSE timezone END,
    locale=CASE WHEN p_updates ? 'locale' THEN p_updates->>'locale' ELSE locale END,
    updated_at=NOW()
  WHERE id=p_school_id RETURNING * INTO new_school;
  FOR v_setting_key, v_setting_value IN SELECT key, value FROM jsonb_each_text(p_updates) LOOP
    INSERT INTO school_settings(school_id,setting_key,setting_value,category,data_type)
    VALUES(p_school_id,CASE WHEN v_setting_key='currency' THEN 'currency_code' ELSE v_setting_key END,
           v_setting_value,'GENERAL',CASE WHEN v_setting_key='decimal_places' THEN 'NUMBER' ELSE 'STRING' END)
    ON CONFLICT(school_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=NOW();
  END LOOP;
  INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,old_values,new_values)
  VALUES(p_school_id,p_actor_user_id,'UPDATE_LOCALIZATION','CONFIG','school_localization',p_school_id::text,
         jsonb_build_object('currency',old_school.currency,'currency_symbol',old_school.currency_symbol,
           'currency_position',old_school.currency_position,'decimal_places',old_school.decimal_places,
           'timezone',old_school.timezone),p_updates);
  RETURN to_jsonb(new_school);
END $$;

REVOKE ALL ON FUNCTION school_update_localization_atomic(uuid,uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION school_update_localization_atomic(uuid,uuid,jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION school_update_localization_atomic(uuid,uuid,jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION school_update_localization_atomic(uuid,uuid,jsonb) TO service_role;
  END IF;
END $$;
