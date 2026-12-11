-- Backend-only taxonomy replacement for the Supabase adapter.
CREATE OR REPLACE FUNCTION user_taxonomy_sync_atomic(p_user_id uuid, p_taxonomy jsonb, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_school_id uuid;
  v_key text;
  v_assignment_table text;
  v_target_table text;
  v_target_column text;
  v_ids uuid[];
  v_count integer;
BEGIN
  IF p_taxonomy IS NULL OR jsonb_typeof(p_taxonomy) <> 'object' THEN
    RAISE EXCEPTION 'Invalid taxonomy payload';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_taxonomy) AS k(key)
             WHERE k.key NOT IN ('categoryIds','subcategoryIds','tagIds','labelIds')) THEN
    RAISE EXCEPTION 'Unsupported taxonomy field';
  END IF;
  SELECT school_id INTO v_school_id FROM users WHERE id=p_user_id AND deleted_at IS NULL FOR UPDATE;
  IF v_school_id IS NULL THEN RAISE EXCEPTION 'Taxonomy user must belong to an active school'; END IF;

  FOR v_key,v_assignment_table,v_target_table,v_target_column IN
    SELECT * FROM (VALUES
      ('categoryIds','user_category_assignments','user_categories','category_id'),
      ('subcategoryIds','user_subcategory_assignments','user_subcategories','subcategory_id'),
      ('tagIds','user_tag_assignments','user_tags','tag_id'),
      ('labelIds','user_label_assignments','user_labels','label_id')
    ) AS t(k,a,tt,c)
  LOOP
    IF NOT p_taxonomy ? v_key THEN CONTINUE; END IF;
    IF jsonb_typeof(p_taxonomy->v_key) <> 'array' THEN RAISE EXCEPTION 'Invalid taxonomy ID list'; END IF;
    SELECT COALESCE(array_agg(DISTINCT x::uuid),ARRAY[]::uuid[]) INTO v_ids
      FROM jsonb_array_elements_text(p_taxonomy->v_key) AS e(x);
    IF cardinality(v_ids) > 0 THEN
      EXECUTE format('SELECT id FROM %I WHERE id=ANY($1) FOR SHARE',v_target_table) USING v_ids;
      EXECUTE format('SELECT count(*) FROM %I WHERE id=ANY($1) AND school_id=$2%s',
        v_target_table,
        CASE WHEN v_target_table IN ('user_categories','user_subcategories') THEN ' AND deleted_at IS NULL' ELSE '' END)
      INTO STRICT v_count USING v_ids,v_school_id;
      IF v_count <> cardinality(v_ids) THEN
        RAISE EXCEPTION 'Taxonomy target outside user tenant or unavailable';
      END IF;
    END IF;
    EXECUTE format('DELETE FROM %I WHERE user_id=$1',v_assignment_table) USING p_user_id;
    EXECUTE format('INSERT INTO %I(user_id,%I) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING',
      v_assignment_table,v_target_column) USING p_user_id,v_ids;
  END LOOP;
  IF p_actor_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id=p_actor_id AND deleted_at IS NULL
      AND (school_id=v_school_id OR (school_id IS NULL AND is_platform_owner=true))) THEN
      RAISE EXCEPTION 'Taxonomy actor outside user tenant';
    END IF;
    INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
    VALUES(v_school_id,p_actor_id,'UPDATE','TAXONOMY','user_taxonomy_sync',p_user_id::text,p_taxonomy);
  END IF;
END $$;

REVOKE ALL ON FUNCTION user_taxonomy_sync_atomic(uuid,jsonb,uuid) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION user_taxonomy_sync_atomic(uuid,jsonb,uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION user_taxonomy_sync_atomic(uuid,jsonb,uuid) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT EXECUTE ON FUNCTION user_taxonomy_sync_atomic(uuid,jsonb,uuid) TO service_role;
  END IF;
END $$;
