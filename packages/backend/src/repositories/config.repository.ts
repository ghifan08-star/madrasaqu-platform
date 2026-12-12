// ========================================================================
// Configuration Repository
// ZERO hardcoded business rules - dynamic settings and feature flags
// ========================================================================

import { getMemoryDbClient, getDatabaseClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';
import {
  PlatformSetting,
  PlatformFeature,
  SchoolFeature,
  SchoolSetting,
  School,
} from '../types/index.js';

export class ConfigRepository {
  private mem = getMemoryDbClient();
  private get pg(): PostgresDatabaseClient | null {
    const db = getDatabaseClient();
    return isPostgresDatabaseActive() && db instanceof PostgresDatabaseClient ? db : null;
  }

  // ----------------------------------------------------------------------
  // Platform Settings & Features (SaaS Level)
  // ----------------------------------------------------------------------
  async getPlatformSettings(): Promise<PlatformSetting[]> {
    if (this.pg) return (await this.pg.query<PlatformSetting>('SELECT * FROM platform_settings')).rows;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('platform_settings').select('*');
      if (error) throw new Error(error.message);
      return data as PlatformSetting[];
    }
    return this.mem.findAll('platform_settings');
  }

  async getPlatformSetting(key: string): Promise<PlatformSetting | null> {
    if (this.pg) return this.pg.queryOne<PlatformSetting>('SELECT * FROM platform_settings WHERE key=$1', [key]);
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('platform_settings').select('*').eq('key', key).maybeSingle();
      if (error) throw new Error(error.message);
      return data as PlatformSetting | null;
    }
    const list = this.mem.findAll('platform_settings', (row: PlatformSetting) => row.key === key);
    return list[0] || null;
  }

  async setPlatformSetting(key: string, value: string): Promise<PlatformSetting> {
    if (this.pg) return (await this.pg.queryOne<PlatformSetting>(
      `INSERT INTO platform_settings(key,value,data_type,is_public) VALUES($1,$2,'STRING',false)
       ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW() RETURNING *`, [key, value]))!;
    if (isSupabaseDatabaseActive()) {
      const existing = await this.getPlatformSetting(key);
      const query = existing
        ? getSupabaseClient()!.from('platform_settings').update({ value }).eq('key', key)
        : getSupabaseClient()!.from('platform_settings').insert({ key, value, data_type: 'STRING', is_public: false });
      const { data, error } = await query.select().single();
      if (error || !data) throw new Error(error?.message || 'Pengaturan platform gagal disimpan');
      return data as PlatformSetting;
    }
    const existing = await this.getPlatformSetting(key);
    if (existing) {
      return this.mem.update('platform_settings', existing.id, { value }) as PlatformSetting;
    }
    return this.mem.insert('platform_settings', {
      key,
      value,
      data_type: 'STRING',
      is_public: false,
    }) as PlatformSetting;
  }

  async getPlatformFeatures(): Promise<PlatformFeature[]> {
    if (this.pg) return (await this.pg.query<PlatformFeature>('SELECT * FROM platform_features ORDER BY feature_key')).rows;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('platform_features').select('*').order('feature_key');
      if (error) throw new Error(error.message);
      return data as PlatformFeature[];
    }
    return this.mem.findAll('platform_features');
  }

  // ----------------------------------------------------------------------
  // School Features (Module Toggles per Tenant)
  // ----------------------------------------------------------------------
  async getSchoolFeatures(schoolId: string): Promise<SchoolFeature[]> {
    if (this.pg) return (await this.pg.query<SchoolFeature>('SELECT * FROM school_features WHERE school_id = $1', [schoolId])).rows;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_features').select('*').eq('school_id', schoolId);
      if (error) throw new Error(error.message);
      return data as SchoolFeature[];
    }
    return this.mem.findAll('school_features', (row: SchoolFeature) => row.school_id === schoolId);
  }

  async getSchoolFeature(schoolId: string, featureKey: string): Promise<SchoolFeature | null> {
    if (this.pg) return this.pg.queryOne<SchoolFeature>('SELECT * FROM school_features WHERE school_id = $1 AND feature_key = $2', [schoolId, featureKey]);
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_features').select('*').eq('school_id', schoolId).eq('feature_key', featureKey).maybeSingle();
      if (error) throw new Error(error.message);
      return data as SchoolFeature | null;
    }
    const list = this.mem.findAll(
      'school_features',
      (row: SchoolFeature) => row.school_id === schoolId && row.feature_key === featureKey
    );
    return list[0] || null;
  }

  async setSchoolFeature(
    schoolId: string,
    featureKey: string,
    isEnabled: boolean,
    configuration: Record<string, any> = {}
  ): Promise<SchoolFeature> {
    if (this.pg) {
      return (await this.pg.queryOne<SchoolFeature>('INSERT INTO school_features (school_id, feature_key, is_enabled, configuration) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (school_id, feature_key) DO UPDATE SET is_enabled = excluded.is_enabled, configuration = excluded.configuration, updated_at = now() RETURNING *', [schoolId, featureKey, isEnabled, JSON.stringify(configuration)]))!;
    }
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_features').upsert({ school_id: schoolId, feature_key: featureKey, is_enabled: isEnabled, configuration, updated_at: new Date().toISOString() }, { onConflict: 'school_id,feature_key' }).select().single();
      if (error) throw new Error(error.message);
      return data as SchoolFeature;
    }
    const existing = await this.getSchoolFeature(schoolId, featureKey);
    if (existing) {
      return this.mem.update('school_features', existing.id, {
        is_enabled: isEnabled,
        configuration,
      }) as SchoolFeature;
    }
    return this.mem.insert('school_features', {
      school_id: schoolId,
      feature_key: featureKey,
      is_enabled: isEnabled,
      configuration,
    }) as SchoolFeature;
  }

  // ----------------------------------------------------------------------
  // School Settings (Configurable Structured Settings)
  // ----------------------------------------------------------------------
  async getSchoolSettings(schoolId: string): Promise<SchoolSetting[]> {
    if (this.pg) return (await this.pg.query<SchoolSetting>('SELECT * FROM school_settings WHERE school_id = $1', [schoolId])).rows;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_settings').select('*').eq('school_id', schoolId);
      if (error) throw new Error(error.message);
      return data as SchoolSetting[];
    }
    return this.mem.findAll('school_settings', (row: SchoolSetting) => row.school_id === schoolId);
  }

  async getSchoolSetting(schoolId: string, settingKey: string): Promise<SchoolSetting | null> {
    if (this.pg) return this.pg.queryOne<SchoolSetting>('SELECT * FROM school_settings WHERE school_id = $1 AND setting_key = $2', [schoolId, settingKey]);
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_settings').select('*').eq('school_id', schoolId).eq('setting_key', settingKey).maybeSingle();
      if (error) throw new Error(error.message);
      return data as SchoolSetting | null;
    }
    const list = this.mem.findAll(
      'school_settings',
      (row: SchoolSetting) => row.school_id === schoolId && row.setting_key === settingKey
    );
    return list[0] || null;
  }

  async setAcademicSessionMonths(schoolId: string, startMonth: number, endMonth: number): Promise<void> {
    if (this.pg) {
      const client = await this.pg.getPool().connect();
      try {
        await client.query('BEGIN');
        for (const [key, value] of [['academic_session_start_month', startMonth], ['academic_session_end_month', endMonth]] as const) {
          await client.query(
            `INSERT INTO school_settings(school_id,setting_key,setting_value,category,data_type)
             VALUES($1,$2,$3,'ACADEMIC','NUMBER')
             ON CONFLICT(school_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=NOW()`,
            [schoolId, key, String(value)]
          );
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      return;
    }
    await this.setSchoolSetting(schoolId, 'academic_session_start_month', String(startMonth), 'ACADEMIC', 'NUMBER');
    await this.setSchoolSetting(schoolId, 'academic_session_end_month', String(endMonth), 'ACADEMIC', 'NUMBER');
  }

  async updateLocalizationAtomic(schoolId: string, updates: Partial<School>, audit?: { userId: string; oldValues: Record<string, unknown> }): Promise<School> {
    if (!this.pg) throw new Error('Atomic localization requires PostgreSQL');
    const allowed = ['currency', 'currency_symbol', 'currency_position', 'decimal_places', 'date_format', 'time_format', 'timezone', 'locale'] as const;
    const entries = allowed.filter(key => updates[key] !== undefined).map(key => [key, updates[key]] as const);
    if (entries.length === 0) throw new Error('Tidak ada pengaturan untuk disimpan');
    const client = await this.pg.getPool().connect();
    try {
      await client.query('BEGIN');
      const columns = entries.map(([key], index) => `"${key}"=$${index + 2}`).join(',');
      const result = await client.query<School>(`UPDATE schools SET ${columns},updated_at=NOW() WHERE id=$1 AND deleted_at IS NULL RETURNING *`,
        [schoolId, ...entries.map(([, value]) => value)]);
      if (!result.rows[0]) throw new Error('Sekolah tidak ditemukan');
      for (const [key, value] of entries) {
        const settingKey = key === 'currency' ? 'currency_code' : key;
        await client.query(
          `INSERT INTO school_settings(school_id,setting_key,setting_value,category,data_type)
           VALUES($1,$2,$3,'GENERAL',$4)
           ON CONFLICT(school_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=NOW()`,
          [schoolId, settingKey, String(value), key === 'decimal_places' ? 'NUMBER' : 'STRING']
        );
      }
      if (audit) {
        await client.query(
          `INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,old_values,new_values)
           VALUES($1::uuid,$2,'UPDATE_LOCALIZATION','CONFIG','school_localization',$1::text,$3::jsonb,$4::jsonb)`,
          [schoolId, audit.userId, JSON.stringify(audit.oldValues), JSON.stringify(updates)]
        );
      }
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async setSchoolSetting(
    schoolId: string,
    settingKey: string,
    settingValue: string,
    category = 'GENERAL',
    dataType: 'STRING' | 'BOOLEAN' | 'NUMBER' | 'JSON' = 'STRING'
  ): Promise<SchoolSetting> {
    if (this.pg) return (await this.pg.queryOne<SchoolSetting>('INSERT INTO school_settings (school_id, setting_key, setting_value, category, data_type) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (school_id, setting_key) DO UPDATE SET setting_value = excluded.setting_value, category = excluded.category, data_type = excluded.data_type, updated_at = now() RETURNING *', [schoolId, settingKey, settingValue, category, dataType]))!;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('school_settings').upsert({ school_id: schoolId, setting_key: settingKey, setting_value: settingValue, category, data_type: dataType, updated_at: new Date().toISOString() }, { onConflict: 'school_id,setting_key' }).select().single();
      if (error) throw new Error(error.message);
      return data as SchoolSetting;
    }
    const existing = await this.getSchoolSetting(schoolId, settingKey);
    if (existing) {
      return this.mem.update('school_settings', existing.id, {
        setting_value: settingValue,
        category,
        data_type: dataType,
      }) as SchoolSetting;
    }
    return this.mem.insert('school_settings', {
      school_id: schoolId,
      setting_key: settingKey,
      setting_value: settingValue,
      category,
      data_type: dataType,
    }) as SchoolSetting;
  }
}

export const configRepository = new ConfigRepository();
