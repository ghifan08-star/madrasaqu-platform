// ========================================================================
// Asset Repository
// Multi-Tenant PostgREST (Supabase) + In-Memory Fallback Data Access Layer
// Complete Persistence for Asset Master, Categories, Assignments, Movements,
// Maintenance, Disposals, and Dashboard Aggregations
// ========================================================================

import crypto from 'crypto';
import {
  Asset,
  AssetCategory,
  AssetSubcategory,
  AssetAssignment,
  AssetMovement,
  AssetMaintenance,
  AssetDisposal,
  AssetDocument,
  AssetDashboardMetrics,
  AssetStatus,
  AssetCondition,
  Location,
  User,
  InventoryVendor,
} from '../types/index.js';
import {
  getDatabaseClient,
  getMemoryDbClient,
  getSupabaseClient,
  isPostgresDatabaseActive,
  isSupabaseDatabaseActive,
  PostgresDatabaseClient,
} from '../db/client.js';

function pickAssetCols(record: Record<string, any>, allowed: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const col of allowed) {
    if (record[col] !== undefined) out[col] = record[col];
  }
  return out;
}

export class AssetRepository {
  private mem = getMemoryDbClient();

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  async executeLifecycle(action: 'EDIT' | 'DELETE' | 'ASSIGN' | 'RETURN' | 'TRANSFER' | 'MAINTAIN_START' | 'MAINTAIN_COMPLETE' | 'DISPOSE', schoolId: string, id: string, payload: unknown): Promise<any> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ result: any }>(
        'SELECT asset_lifecycle_atomic($1::text, $2::uuid, $3::uuid, $4::jsonb) AS result',
        [action, schoolId, id, JSON.stringify(payload ?? {})]
      );
      const data = row?.result;
      if (data === null || data === undefined) throw new Error('Asset transaction rejected');
      if (action === 'EDIT') return (await this.getAssetById(data.id, schoolId)) || data;
      if (action === 'ASSIGN' || action === 'RETURN') return (await this.getAssignmentById(data.id, schoolId)) || data;
      if (action === 'TRANSFER') {
        const list = await this.getMovements(schoolId, data.asset_id);
        return list.find((m) => m.id === data.id) || data;
      }
      if (action === 'MAINTAIN_START' || action === 'MAINTAIN_COMPLETE') {
        return (await this.getMaintenanceById(data.id, schoolId)) || data;
      }
      if (action === 'DISPOSE') return (await this.getDisposalForAsset(data.asset_id, schoolId)) || data;
      return data;
    }
    const client = getSupabaseClient();
    if (!isSupabaseDatabaseActive() || !client) throw new Error('Asset database unavailable');
    const { data, error } = await client.rpc('asset_lifecycle_atomic', {
      p_action: action, p_school: schoolId, p_id: id, p_payload: payload,
    });
    if (error || data === null) throw new Error('Asset transaction rejected');
    if (action === 'EDIT') return this.hydrateAsset(data);
    if (action === 'ASSIGN' || action === 'RETURN') return this.hydrateAssignment(data);
    if (action === 'TRANSFER') return this.hydrateMovement(data);
    if (action === 'MAINTAIN_START' || action === 'MAINTAIN_COMPLETE') return this.hydrateMaintenance(data);
    if (action === 'DISPOSE') return this.hydrateDisposal(data);
    return data;
  }

  // ======================================================================
  // 1. Categories & Subcategories
  // ======================================================================

  async getCategories(schoolId: string): Promise<AssetCategory[]> {
    if (this.pg) {
      const res = await this.pg.query<AssetCategory>(
        'SELECT * FROM asset_categories WHERE school_id = $1 AND deleted_at IS NULL ORDER BY name ASC',
        [schoolId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_categories')
          .select('*')
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .order('name');
        if (!error && data && data.length > 0) return data as AssetCategory[];
      } catch (err) {
        console.warn('[AssetRepository.getCategories] Supabase fallback:', err);
      }
    }
    return this.mem.findAll('asset_categories', (c: AssetCategory) =>
      c.school_id === schoolId && !c.deleted_at
    ).sort((a: AssetCategory, b: AssetCategory) => a.name.localeCompare(b.name));
  }

  async getCategoryById(id: string, schoolId: string): Promise<AssetCategory | null> {
    if (this.pg) {
      return this.pg.queryOne<AssetCategory>(
        'SELECT * FROM asset_categories WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL LIMIT 1',
        [id, schoolId]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_categories')
          .select('*')
          .eq('id', id)
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .single();
        if (!error && data) return data as AssetCategory;
      } catch (err) {
        console.warn('[AssetRepository.getCategoryById] Supabase fallback:', err);
      }
    }
    return this.mem.findOne('asset_categories', (c: AssetCategory) =>
      c.id === id && c.school_id === schoolId && !c.deleted_at
    ) || null;
  }

  async createCategory(cat: Omit<AssetCategory, 'id' | 'created_at' | 'updated_at'>): Promise<AssetCategory> {
    if (this.pg) {
      return this.pg.insert<AssetCategory>(
        'asset_categories',
        pickAssetCols(cat as Record<string, any>, ['school_id', 'code', 'name', 'description', 'is_active'])
      );
    }
    const record: AssetCategory = {
      ...cat,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_categories')
          .insert(record)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_categories', data);
          return data as AssetCategory;
        }
      } catch (err) {
        console.warn('[AssetRepository.createCategory] Supabase fallback:', err);
      }
    }
    this.mem.insert('asset_categories', record);
    return record;
  }

  async updateCategory(id: string, schoolId: string, updates: Partial<AssetCategory>): Promise<AssetCategory | null> {
    if (this.pg) {
      const payload = pickAssetCols(updates as Record<string, any>, ['code', 'name', 'description', 'is_active']);
      if (Object.keys(payload).length === 0) return this.getCategoryById(id, schoolId);
      return this.pg.updateWhere<AssetCategory>('asset_categories', payload, 'id = $1 AND school_id = $2 AND deleted_at IS NULL', [id, schoolId]);
    }
    const updatedRecord = { ...updates, updated_at: new Date().toISOString() };
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_categories')
          .update(updatedRecord)
          .eq('id', id)
          .eq('school_id', schoolId)
          .select()
          .single();
        if (!error && data) {
          this.mem.update('asset_categories', id, data);
          return data as AssetCategory;
        }
      } catch (err) {
        console.warn('[AssetRepository.updateCategory] Supabase fallback:', err);
      }
    }
    const current = this.mem.findOne('asset_categories', (c: AssetCategory) => c.id === id && c.school_id === schoolId);
    if (!current) return null;
    return this.mem.update('asset_categories', id, updatedRecord);
  }

  async deleteCategory(id: string, schoolId: string): Promise<boolean> {
    if (this.pg) {
      return (await this.pg.execute(
        'UPDATE asset_categories SET deleted_at = NOW(), is_active = false, updated_at = NOW() WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL',
        [id, schoolId]
      )) > 0;
    }
    const now = new Date().toISOString();
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { error } = await getSupabaseClient()!
          .from('asset_categories')
          .update({ deleted_at: now, is_active: false })
          .eq('id', id)
          .eq('school_id', schoolId);
        if (!error) {
          this.mem.update('asset_categories', id, { deleted_at: now, is_active: false });
          return true;
        }
      } catch (err) {
        console.warn('[AssetRepository.deleteCategory] Supabase fallback:', err);
      }
    }
    const res = this.mem.update('asset_categories', id, { deleted_at: now, is_active: false });
    return !!res;
  }

  async getSubcategories(schoolId: string, categoryId?: string): Promise<AssetSubcategory[]> {
    if (this.pg) {
      const params: any[] = [schoolId];
      let where = 'school_id = $1 AND deleted_at IS NULL';
      if (categoryId) {
        params.push(categoryId);
        where += ` AND category_id = $${params.length}`;
      }
      const res = await this.pg.query<AssetSubcategory>(`SELECT * FROM asset_subcategories WHERE ${where} ORDER BY name ASC`, params);
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('asset_subcategories')
          .select('*')
          .eq('school_id', schoolId)
          .is('deleted_at', null);
        if (categoryId) query = query.eq('category_id', categoryId);
        const { data, error } = await query.order('name');
        if (!error && data && data.length > 0) return data as AssetSubcategory[];
      } catch (err) {
        console.warn('[AssetRepository.getSubcategories] Supabase fallback:', err);
      }
    }
    return this.mem.findAll('asset_subcategories', (s: AssetSubcategory) => {
      if (s.school_id !== schoolId || s.deleted_at) return false;
      if (categoryId && s.category_id !== categoryId) return false;
      return true;
    }).sort((a: AssetSubcategory, b: AssetSubcategory) => a.name.localeCompare(b.name));
  }

  async createSubcategory(subcat: Omit<AssetSubcategory, 'id' | 'created_at' | 'updated_at'>): Promise<AssetSubcategory> {
    if (this.pg) {
      return this.pg.insert<AssetSubcategory>(
        'asset_subcategories',
        pickAssetCols(subcat as Record<string, any>, ['school_id', 'category_id', 'code', 'name', 'description', 'is_active'])
      );
    }
    const record: AssetSubcategory = {
      ...subcat,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_subcategories')
          .insert(record)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_subcategories', data);
          return data as AssetSubcategory;
        }
      } catch (err) {
        console.warn('[AssetRepository.createSubcategory] Supabase fallback:', err);
      }
    }
    this.mem.insert('asset_subcategories', record);
    return record;
  }

  async updateSubcategory(id: string, schoolId: string, updates: Partial<AssetSubcategory>): Promise<AssetSubcategory | null> {
    if (this.pg) {
      const payload = pickAssetCols(updates as Record<string, any>, ['category_id', 'code', 'name', 'description', 'is_active']);
      return this.pg.updateWhere<AssetSubcategory>('asset_subcategories', payload, 'id = $1 AND school_id = $2 AND deleted_at IS NULL', [id, schoolId]);
    }
    const updatedRecord = { ...updates, updated_at: new Date().toISOString() };
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_subcategories')
          .update(updatedRecord)
          .eq('id', id)
          .eq('school_id', schoolId)
          .select()
          .single();
        if (!error && data) {
          this.mem.update('asset_subcategories', id, data);
          return data as AssetSubcategory;
        }
      } catch (err) {
        console.warn('[AssetRepository.updateSubcategory] Supabase fallback:', err);
      }
    }
    const current = this.mem.findOne('asset_subcategories', (s: AssetSubcategory) => s.id === id && s.school_id === schoolId);
    if (!current) return null;
    return this.mem.update('asset_subcategories', id, updatedRecord);
  }

  async deleteSubcategory(id: string, schoolId: string): Promise<boolean> {
    if (this.pg) {
      return (await this.pg.execute(
        'UPDATE asset_subcategories SET deleted_at = NOW(), is_active = false, updated_at = NOW() WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL',
        [id, schoolId]
      )) > 0;
    }
    const now = new Date().toISOString();
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { error } = await getSupabaseClient()!
          .from('asset_subcategories')
          .update({ deleted_at: now, is_active: false })
          .eq('id', id)
          .eq('school_id', schoolId);
        if (!error) {
          this.mem.update('asset_subcategories', id, { deleted_at: now, is_active: false });
          return true;
        }
      } catch (err) {
        console.warn('[AssetRepository.deleteSubcategory] Supabase fallback:', err);
      }
    }
    const res = this.mem.update('asset_subcategories', id, { deleted_at: now, is_active: false });
    return !!res;
  }

  // ======================================================================
  // 2. Assets Master
  // ======================================================================

  async getAssets(
    schoolId: string,
    filters?: {
      location_id?: string;
      category_id?: string;
      subcategory_id?: string;
      status?: AssetStatus;
      condition?: AssetCondition;
      custodian_id?: string;
      search?: string;
    }
  ): Promise<Asset[]> {
    if (this.pg) {
      const params: any[] = [schoolId];
      let where = 'a.school_id = $1 AND a.deleted_at IS NULL';
      if (filters?.location_id) {
        params.push(filters.location_id);
        where += ` AND a.current_location_id = $${params.length}`;
      }
      if (filters?.category_id) {
        params.push(filters.category_id);
        where += ` AND a.category_id = $${params.length}`;
      }
      if (filters?.subcategory_id) {
        params.push(filters.subcategory_id);
        where += ` AND a.subcategory_id = $${params.length}`;
      }
      if (filters?.status) {
        params.push(filters.status);
        where += ` AND a.status = $${params.length}`;
      }
      if (filters?.condition) {
        params.push(filters.condition);
        where += ` AND a.condition = $${params.length}`;
      }
      if (filters?.custodian_id) {
        params.push(filters.custodian_id);
        where += ` AND a.current_custodian_user_id = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.trim()}%`);
        const idx = params.length;
        where += ` AND (COALESCE(a.asset_name,'') ILIKE $${idx} OR COALESCE(a.asset_code,'') ILIKE $${idx} OR COALESCE(a.serial_number,'') ILIKE $${idx} OR COALESCE(a.barcode,'') ILIKE $${idx} OR COALESCE(a.model,'') ILIKE $${idx} OR COALESCE(a.brand,'') ILIKE $${idx})`;
      }
      const res = await this.pg.query<Asset>(
        `SELECT a.id, a.school_id, a.asset_code, a.asset_name, a.category_id, a.subcategory_id,
                a.brand, a.model, a.serial_number, a.barcode, a.asset_tag, a.description,
                TO_CHAR(a.purchase_date, 'YYYY-MM-DD') AS purchase_date,
                COALESCE(a.purchase_price, 0)::float8 AS purchase_price,
                a.vendor_id, a.purchase_order_id, a.invoice_number,
                TO_CHAR(a.invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(a.warranty_start_date, 'YYYY-MM-DD') AS warranty_start_date,
                TO_CHAR(a.warranty_end_date, 'YYYY-MM-DD') AS warranty_end_date,
                a.current_location_id, a.building, a.floor, a.room, a.room_number, a.area, a.rack, a.seat_desk,
                a.current_custodian_user_id, a.condition, a.status, a.remarks,
                a.useful_life_years::float8 AS useful_life_years,
                COALESCE(a.salvage_value, 0)::float8 AS salvage_value,
                a.created_by, a.updated_by, a.created_at, a.updated_at, a.deleted_at,
                row_to_json(c.*) AS category,
                row_to_json(sc.*) AS subcategory,
                row_to_json(l.*) AS location,
                CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'email', u.email) ELSE NULL END AS custodian,
                row_to_json(v.*) AS vendor
         FROM assets a
         LEFT JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN asset_subcategories sc ON sc.id = a.subcategory_id
         LEFT JOIN locations l ON l.id = a.current_location_id
         LEFT JOIN users u ON u.id = a.current_custodian_user_id
         LEFT JOIN inventory_vendors v ON v.id = a.vendor_id
         WHERE ${where}
         ORDER BY a.created_at DESC`,
        params
      );
      return res.rows;
    }

    let rawAssets: Asset[] = [];

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('assets')
          .select(`
            *,
            category:asset_categories(*),
            subcategory:asset_subcategories(*),
            location:locations(*),
            custodian:users!assets_current_custodian_user_id_fkey(*),
            vendor:inventory_vendors(*)
          `)
          .eq('school_id', schoolId)
          .is('deleted_at', null);

        if (filters?.location_id) query = query.eq('current_location_id', filters.location_id);
        if (filters?.category_id) query = query.eq('category_id', filters.category_id);
        if (filters?.subcategory_id) query = query.eq('subcategory_id', filters.subcategory_id);
        if (filters?.status) query = query.eq('status', filters.status);
        if (filters?.condition) query = query.eq('condition', filters.condition);
        if (filters?.custodian_id) query = query.eq('current_custodian_user_id', filters.custodian_id);

        const { data, error } = await query.order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          rawAssets = data as Asset[];
        }
      } catch (err) {
        console.warn('[AssetRepository.getAssets] Supabase fallback:', err);
      }
    }

    if (rawAssets.length === 0) {
      const items = this.mem.findAll('assets', (a: any) => {
        if (a.school_id !== schoolId || a.deleted_at) return false;
        const locId = a.current_location_id || a.location_id;
        if (filters?.location_id && locId !== filters.location_id) return false;
        if (filters?.category_id && a.category_id !== filters.category_id) return false;
        if (filters?.subcategory_id && a.subcategory_id !== filters.subcategory_id) return false;
        if (filters?.status && a.status !== filters.status) return false;
        if (filters?.condition && a.condition !== filters.condition) return false;
        const custId = a.current_custodian_user_id || a.custodian_id;
        if (filters?.custodian_id && custId !== filters.custodian_id) return false;
        return true;
      });

      rawAssets = items.map((a: any) => this.hydrateAsset(a));
    }

    // Apply client-side / memory text search if provided
    if (filters?.search) {
      const term = filters.search.toLowerCase().trim();
      rawAssets = rawAssets.filter(a => {
        const name = (a.asset_name || (a as any).name || '').toLowerCase();
        const code = (a.asset_code || '').toLowerCase();
        const serial = (a.serial_number || '').toLowerCase();
        const barcode = (a.barcode || '').toLowerCase();
        const model = (a.model || (a as any).model_number || '').toLowerCase();
        const brand = (a.brand || '').toLowerCase();
        return name.includes(term) || code.includes(term) || serial.includes(term) || barcode.includes(term) || model.includes(term) || brand.includes(term);
      });
    }

    return rawAssets;
  }

  async getAssetById(id: string, schoolId: string): Promise<Asset | null> {
    if (this.pg) {
      const asset = await this.pg.queryOne<Asset>(
        `SELECT a.id, a.school_id, a.asset_code, a.asset_name, a.category_id, a.subcategory_id,
                a.brand, a.model, a.serial_number, a.barcode, a.asset_tag, a.description,
                TO_CHAR(a.purchase_date, 'YYYY-MM-DD') AS purchase_date,
                COALESCE(a.purchase_price, 0)::float8 AS purchase_price,
                a.vendor_id, a.purchase_order_id, a.invoice_number,
                TO_CHAR(a.invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(a.warranty_start_date, 'YYYY-MM-DD') AS warranty_start_date,
                TO_CHAR(a.warranty_end_date, 'YYYY-MM-DD') AS warranty_end_date,
                a.current_location_id, a.building, a.floor, a.room, a.room_number, a.area, a.rack, a.seat_desk,
                a.current_custodian_user_id, a.condition, a.status, a.remarks,
                a.useful_life_years::float8 AS useful_life_years,
                COALESCE(a.salvage_value, 0)::float8 AS salvage_value,
                a.created_by, a.updated_by, a.created_at, a.updated_at, a.deleted_at,
                row_to_json(c.*) AS category,
                row_to_json(sc.*) AS subcategory,
                row_to_json(l.*) AS location,
                CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'email', u.email) ELSE NULL END AS custodian,
                row_to_json(v.*) AS vendor
         FROM assets a
         LEFT JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN asset_subcategories sc ON sc.id = a.subcategory_id
         LEFT JOIN locations l ON l.id = a.current_location_id
         LEFT JOIN users u ON u.id = a.current_custodian_user_id
         LEFT JOIN inventory_vendors v ON v.id = a.vendor_id
         WHERE a.id = $1 AND a.school_id = $2 AND a.deleted_at IS NULL
         LIMIT 1`,
        [id, schoolId]
      );
      if (!asset) return null;
      const [assignments, movements, maintenance, disposal] = await Promise.all([
        this.getAssignments(schoolId, asset.id),
        this.getMovements(schoolId, asset.id),
        this.getMaintenanceRecords(schoolId, asset.id),
        this.getDisposalForAsset(asset.id, schoolId),
      ]);
      asset.assignments = assignments;
      asset.active_assignment = assignments.find((a) => a.is_active || !a.actual_return_date);
      asset.movements = movements;
      asset.maintenance_records = maintenance;
      asset.disposal = disposal || undefined;
      return asset;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('assets')
          .select(`
            *,
            category:asset_categories(*),
            subcategory:asset_subcategories(*),
            location:locations(*),
            custodian:users!assets_current_custodian_user_id_fkey(*),
            vendor:inventory_vendors(*)
          `)
          .eq('id', id)
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .single();

        if (!error && data) {
          const asset = data as Asset;
          // Hydrate assignments, movements, maintenance, disposal
          const [assignments, movements, maintenance, disposal] = await Promise.all([
            this.getAssignments(schoolId, asset.id),
            this.getMovements(schoolId, asset.id),
            this.getMaintenanceRecords(schoolId, asset.id),
            this.getDisposalForAsset(asset.id, schoolId),
          ]);
          asset.assignments = assignments;
          asset.active_assignment = assignments.find(a => a.is_active || !a.actual_return_date);
          asset.movements = movements;
          asset.maintenance_records = maintenance;
          asset.disposal = disposal || undefined;
          return asset;
        }
      } catch (err) {
        console.warn('[AssetRepository.getAssetById] Supabase fallback:', err);
      }
    }

    const raw = this.mem.findOne('assets', (a: any) => a.id === id && a.school_id === schoolId && !a.deleted_at);
    if (!raw) return null;
    const asset = this.hydrateAsset(raw);

    const [assignments, movements, maintenance, disposal] = await Promise.all([
      this.getAssignments(schoolId, asset.id),
      this.getMovements(schoolId, asset.id),
      this.getMaintenanceRecords(schoolId, asset.id),
      this.getDisposalForAsset(asset.id, schoolId),
    ]);
    asset.assignments = assignments;
    asset.active_assignment = assignments.find(a => a.is_active || !a.actual_return_date);
    asset.movements = movements;
    asset.maintenance_records = maintenance;
    asset.disposal = disposal || undefined;
    return asset;
  }

  async getAssetByCode(assetCode: string, schoolId: string): Promise<Asset | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ id: string }>(
        'SELECT id FROM assets WHERE asset_code = $1 AND school_id = $2 AND deleted_at IS NULL LIMIT 1',
        [assetCode, schoolId]
      );
      return row ? this.getAssetById(row.id, schoolId) : null;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('assets')
          .select('*')
          .eq('asset_code', assetCode)
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .single();
        if (!error && data) return this.hydrateAsset(data);
      } catch (err) {
        console.warn('[AssetRepository.getAssetByCode] Supabase fallback:', err);
      }
    }
    const raw = this.mem.findOne('assets', (a: any) => a.asset_code === assetCode && a.school_id === schoolId && !a.deleted_at);
    return raw ? this.hydrateAsset(raw) : null;
  }

  async countAssets(schoolId: string): Promise<number> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ cnt: number }>(
        'SELECT COUNT(*)::int AS cnt FROM assets WHERE school_id = $1',
        [schoolId]
      );
      return row?.cnt || 0;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { count, error } = await getSupabaseClient()!
          .from('assets')
          .select('*', { count: 'exact', head: true })
          .eq('school_id', schoolId);
        if (!error && count !== null) return count;
      } catch (err) {
        console.warn('[AssetRepository.countAssets] Supabase fallback:', err);
      }
    }
    return this.mem.findAll('assets', (a: any) => a.school_id === schoolId).length;
  }

  async createAsset(asset: Omit<Asset, 'id' | 'created_at' | 'updated_at'>): Promise<Asset> {
    const record: Asset = {
      ...asset,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (this.pg) {
      const { category, subcategory, location, custodian, vendor, active_assignment, assignments, movements, maintenance_records, disposal, documents, ...dbRecord } = record as any;
      const row = await this.pg.queryOne<{ result: Asset }>(
        'SELECT asset_create_atomic($1::uuid, $2::jsonb) AS result',
        [record.school_id, JSON.stringify(dbRecord)]
      );
      if (!row?.result) throw new Error('Asset creation rejected');
      return (await this.getAssetById(row.result.id, record.school_id)) || row.result;
    }

    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Asset database unavailable');
      const { category, subcategory, location, custodian, vendor, active_assignment, assignments, movements, maintenance_records, disposal, documents, ...dbRecord } = record as any;
      const { data, error } = await client.rpc('asset_create_atomic', { p_school: record.school_id, p_payload: dbRecord });
      if (error || !data) throw new Error('Asset creation rejected');
      return this.hydrateAsset(data);
    }

    this.mem.insert('assets', record);
    return this.hydrateAsset(record);
  }

  async updateAsset(id: string, schoolId: string, updates: Partial<Asset>): Promise<Asset | null> {
    const updatedRecord = { ...updates, updated_at: new Date().toISOString() };
    const { category, subcategory, location, custodian, vendor, active_assignment, assignments, movements, maintenance_records, disposal, documents, ...dbUpdates } = updatedRecord as any;

    if (this.pg) {
      const payload = pickAssetCols(dbUpdates as Record<string, any>, [
        'asset_name', 'category_id', 'subcategory_id', 'brand', 'model', 'serial_number', 'barcode', 'asset_tag',
        'description', 'purchase_date', 'purchase_price', 'vendor_id', 'purchase_order_id', 'invoice_number', 'invoice_date',
        'warranty_start_date', 'warranty_end_date', 'current_location_id', 'building', 'floor', 'room', 'room_number',
        'area', 'rack', 'seat_desk', 'current_custodian_user_id', 'condition', 'status', 'remarks', 'useful_life_years',
        'salvage_value', 'updated_by',
      ]);
      const row = await this.pg.updateWhere<Asset>('assets', payload, 'id = $1 AND school_id = $2', [id, schoolId]);
      if (!row) return null;
      return this.getAssetById(id, schoolId);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('assets')
          .update(dbUpdates)
          .eq('id', id)
          .eq('school_id', schoolId)
          .select()
          .single();
        if (!error && data) {
          this.mem.update('assets', id, data);
          return this.hydrateAsset(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.updateAsset] Supabase fallback:', err);
      }
    }

    const current = this.mem.findOne('assets', (a: any) => a.id === id && a.school_id === schoolId);
    if (!current) return null;
    const res = this.mem.update('assets', id, dbUpdates);
    return this.hydrateAsset(res);
  }

  async deleteAsset(id: string, schoolId: string): Promise<boolean> {
    if (this.pg) {
      return (await this.pg.execute(
        "UPDATE assets SET deleted_at = NOW(), status = 'RETIRED', updated_at = NOW() WHERE id = $1 AND school_id = $2",
        [id, schoolId]
      )) > 0;
    }
    const now = new Date().toISOString();
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { error } = await getSupabaseClient()!
          .from('assets')
          .update({ deleted_at: now, status: 'RETIRED' })
          .eq('id', id)
          .eq('school_id', schoolId);
        if (!error) {
          this.mem.update('assets', id, { deleted_at: now, status: 'RETIRED' });
          return true;
        }
      } catch (err) {
        console.warn('[AssetRepository.deleteAsset] Supabase fallback:', err);
      }
    }
    const res = this.mem.update('assets', id, { deleted_at: now, status: 'RETIRED' });
    return !!res;
  }

  // ======================================================================
  // 3. Asset Assignments
  // ======================================================================

  async getAssignments(schoolId: string, assetId?: string, userId?: string): Promise<AssetAssignment[]> {
    if (this.pg) {
      const params: any[] = [schoolId];
      let where = 'aa.school_id = $1';
      if (assetId) {
        params.push(assetId);
        where += ` AND aa.asset_id = $${params.length}`;
      }
      if (userId) {
        params.push(userId);
        where += ` AND aa.assigned_to_user_id = $${params.length}`;
      }
      const res = await this.pg.query<AssetAssignment>(
        `SELECT aa.id, aa.school_id, aa.asset_id, aa.assigned_to_user_id, aa.location_id,
                TO_CHAR(aa.assignment_date, 'YYYY-MM-DD') AS assignment_date,
                TO_CHAR(aa.expected_return_date, 'YYYY-MM-DD') AS expected_return_date,
                TO_CHAR(aa.actual_return_date, 'YYYY-MM-DD') AS actual_return_date,
                aa.condition_at_assignment, aa.condition_at_return, aa.remarks,
                aa.assigned_by, aa.returned_by, aa.is_active, aa.created_at, aa.updated_at,
                row_to_json(ast.*) AS asset,
                CASE WHEN u_to.id IS NOT NULL THEN json_build_object('id', u_to.id, 'first_name', u_to.first_name, 'last_name', u_to.last_name, 'email', u_to.email) ELSE NULL END AS assigned_to_user,
                CASE WHEN u_by.id IS NOT NULL THEN json_build_object('id', u_by.id, 'first_name', u_by.first_name, 'last_name', u_by.last_name, 'email', u_by.email) ELSE NULL END AS assigned_by_user,
                CASE WHEN u_ret.id IS NOT NULL THEN json_build_object('id', u_ret.id, 'first_name', u_ret.first_name, 'last_name', u_ret.last_name, 'email', u_ret.email) ELSE NULL END AS returned_by_user,
                row_to_json(l.*) AS location
         FROM asset_assignments aa
         LEFT JOIN assets ast ON ast.id = aa.asset_id
         LEFT JOIN users u_to ON u_to.id = aa.assigned_to_user_id
         LEFT JOIN users u_by ON u_by.id = aa.assigned_by
         LEFT JOIN users u_ret ON u_ret.id = aa.returned_by
         LEFT JOIN locations l ON l.id = aa.location_id
         WHERE ${where}
         ORDER BY aa.assignment_date DESC, aa.created_at DESC`,
        params
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('asset_assignments')
          .select(`
            *,
            asset:assets(*),
            assigned_to_user:users!asset_assignments_assigned_to_user_id_fkey(*),
            assigned_by_user:users!asset_assignments_assigned_by_fkey(*),
            returned_by_user:users!asset_assignments_returned_by_fkey(*),
            location:locations(*)
          `)
          .eq('school_id', schoolId);
        if (assetId) query = query.eq('asset_id', assetId);
        if (userId) query = query.eq('assigned_to_user_id', userId);
        const { data, error } = await query.order('assignment_date', { ascending: false });
        if (!error && data && data.length > 0) return data as AssetAssignment[];
      } catch (err) {
        console.warn('[AssetRepository.getAssignments] Supabase fallback:', err);
      }
    }

    return this.mem.findAll('asset_assignments', (a: any) => {
      if (a.school_id !== schoolId) return false;
      if (assetId && a.asset_id !== assetId) return false;
      const uid = a.assigned_to_user_id || a.user_id;
      if (userId && uid !== userId) return false;
      return true;
    }).map((a: any) => this.hydrateAssignment(a)).sort((a: AssetAssignment, b: AssetAssignment) =>
      new Date(b.assignment_date).getTime() - new Date(a.assignment_date).getTime()
    );
  }

  async getAssignmentById(id: string, schoolId: string): Promise<AssetAssignment | null> {
    if (this.pg) {
      return this.pg.queryOne<AssetAssignment>(
        `SELECT aa.id, aa.school_id, aa.asset_id, aa.assigned_to_user_id, aa.location_id,
                TO_CHAR(aa.assignment_date, 'YYYY-MM-DD') AS assignment_date,
                TO_CHAR(aa.expected_return_date, 'YYYY-MM-DD') AS expected_return_date,
                TO_CHAR(aa.actual_return_date, 'YYYY-MM-DD') AS actual_return_date,
                aa.condition_at_assignment, aa.condition_at_return, aa.remarks,
                aa.assigned_by, aa.returned_by, aa.is_active, aa.created_at, aa.updated_at,
                row_to_json(ast.*) AS asset,
                CASE WHEN u_to.id IS NOT NULL THEN json_build_object('id', u_to.id, 'first_name', u_to.first_name, 'last_name', u_to.last_name, 'email', u_to.email) ELSE NULL END AS assigned_to_user,
                CASE WHEN u_by.id IS NOT NULL THEN json_build_object('id', u_by.id, 'first_name', u_by.first_name, 'last_name', u_by.last_name, 'email', u_by.email) ELSE NULL END AS assigned_by_user,
                CASE WHEN u_ret.id IS NOT NULL THEN json_build_object('id', u_ret.id, 'first_name', u_ret.first_name, 'last_name', u_ret.last_name, 'email', u_ret.email) ELSE NULL END AS returned_by_user,
                row_to_json(l.*) AS location
         FROM asset_assignments aa
         LEFT JOIN assets ast ON ast.id = aa.asset_id
         LEFT JOIN users u_to ON u_to.id = aa.assigned_to_user_id
         LEFT JOIN users u_by ON u_by.id = aa.assigned_by
         LEFT JOIN users u_ret ON u_ret.id = aa.returned_by
         LEFT JOIN locations l ON l.id = aa.location_id
         WHERE aa.id = $1 AND aa.school_id = $2
         LIMIT 1`,
        [id, schoolId]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_assignments')
          .select('*')
          .eq('id', id)
          .eq('school_id', schoolId)
          .single();
        if (!error && data) return this.hydrateAssignment(data);
      } catch (err) {
        console.warn('[AssetRepository.getAssignmentById] Supabase fallback:', err);
      }
    }
    const raw = this.mem.findOne('asset_assignments', (a: any) => a.id === id && a.school_id === schoolId);
    return raw ? this.hydrateAssignment(raw) : null;
  }

  async createAssignment(assignment: Omit<AssetAssignment, 'id' | 'created_at' | 'updated_at'>): Promise<AssetAssignment> {
    if (this.pg) {
      const payload = pickAssetCols(assignment as Record<string, any>, [
        'school_id', 'asset_id', 'assigned_to_user_id', 'location_id', 'assignment_date',
        'expected_return_date', 'actual_return_date', 'condition_at_assignment', 'condition_at_return',
        'remarks', 'assigned_by', 'returned_by', 'is_active',
      ]);
      const inserted = await this.pg.insert<AssetAssignment>('asset_assignments', payload);
      return (await this.getAssignmentById(inserted.id, assignment.school_id)) || inserted;
    }

    const record: AssetAssignment = {
      ...assignment,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { asset, assigned_to_user, assigned_by_user, returned_by_user, location, ...dbRecord } = record as any;
        const { data, error } = await getSupabaseClient()!
          .from('asset_assignments')
          .insert(dbRecord)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_assignments', data);
          return this.hydrateAssignment(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.createAssignment] Supabase fallback:', err);
      }
    }

    this.mem.insert('asset_assignments', record);
    return this.hydrateAssignment(record);
  }

  async returnAssignment(
    id: string,
    schoolId: string,
    returnData: {
      actual_return_date: string;
      condition_at_return: AssetCondition;
      returned_by?: string;
      remarks?: string;
    }
  ): Promise<AssetAssignment | null> {
    if (this.pg) {
      const payload = pickAssetCols(returnData as Record<string, any>, ['actual_return_date', 'condition_at_return', 'returned_by', 'remarks']);
      payload.is_active = false;
      const row = await this.pg.updateWhere<AssetAssignment>('asset_assignments', payload, 'id = $1 AND school_id = $2', [id, schoolId]);
      return row ? this.getAssignmentById(id, schoolId) : null;
    }

    const updates = {
      ...returnData,
      is_active: false,
      status: 'RETURNED',
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_assignments')
          .update(updates)
          .eq('id', id)
          .eq('school_id', schoolId)
          .select()
          .single();
        if (!error && data) {
          this.mem.update('asset_assignments', id, data);
          return this.hydrateAssignment(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.returnAssignment] Supabase fallback:', err);
      }
    }

    const current = this.mem.findOne('asset_assignments', (a: any) => a.id === id && a.school_id === schoolId);
    if (!current) return null;
    const res = this.mem.update('asset_assignments', id, updates);
    return this.hydrateAssignment(res);
  }

  // ======================================================================
  // 4. Asset Movements
  // ======================================================================

  async getMovements(schoolId: string, assetId?: string): Promise<AssetMovement[]> {
    if (this.pg) {
      const params: any[] = [schoolId];
      let where = 'am.school_id = $1';
      if (assetId) {
        params.push(assetId);
        where += ` AND am.asset_id = $${params.length}`;
      }
      const res = await this.pg.query<AssetMovement>(
        `SELECT am.id, am.school_id, am.asset_id, am.from_location_id, am.to_location_id,
                am.from_building, am.to_building, am.from_room, am.to_room,
                am.from_user_id, am.to_user_id,
                TO_CHAR(am.movement_date, 'YYYY-MM-DD') AS movement_date,
                am.reason, am.condition, am.remarks, am.moved_by, am.created_at,
                row_to_json(ast.*) AS asset,
                row_to_json(fl.*) AS from_location,
                row_to_json(tl.*) AS to_location,
                CASE WHEN fu.id IS NOT NULL THEN json_build_object('id', fu.id, 'first_name', fu.first_name, 'last_name', fu.last_name, 'email', fu.email) ELSE NULL END AS from_user,
                CASE WHEN tu.id IS NOT NULL THEN json_build_object('id', tu.id, 'first_name', tu.first_name, 'last_name', tu.last_name, 'email', tu.email) ELSE NULL END AS to_user,
                CASE WHEN mu.id IS NOT NULL THEN json_build_object('id', mu.id, 'first_name', mu.first_name, 'last_name', mu.last_name, 'email', mu.email) ELSE NULL END AS moved_by_user
         FROM asset_movements am
         LEFT JOIN assets ast ON ast.id = am.asset_id
         LEFT JOIN locations fl ON fl.id = am.from_location_id
         LEFT JOIN locations tl ON tl.id = am.to_location_id
         LEFT JOIN users fu ON fu.id = am.from_user_id
         LEFT JOIN users tu ON tu.id = am.to_user_id
         LEFT JOIN users mu ON mu.id = am.moved_by
         WHERE ${where}
         ORDER BY am.movement_date DESC, am.created_at DESC`,
        params
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('asset_movements')
          .select(`
            *,
            asset:assets(*),
            from_location:locations!asset_movements_from_location_id_fkey(*),
            to_location:locations!asset_movements_to_location_id_fkey(*),
            from_user:users!asset_movements_from_user_id_fkey(*),
            to_user:users!asset_movements_to_user_id_fkey(*),
            moved_by_user:users!asset_movements_moved_by_fkey(*)
          `)
          .eq('school_id', schoolId);
        if (assetId) query = query.eq('asset_id', assetId);
        const { data, error } = await query.order('movement_date', { ascending: false });
        if (!error && data && data.length > 0) return data as AssetMovement[];
      } catch (err) {
        console.warn('[AssetRepository.getMovements] Supabase fallback:', err);
      }
    }

    return this.mem.findAll('asset_movements', (m: any) => {
      if (m.school_id !== schoolId) return false;
      if (assetId && m.asset_id !== assetId) return false;
      return true;
    }).map((m: any) => this.hydrateMovement(m)).sort((a: AssetMovement, b: AssetMovement) =>
      new Date(b.movement_date).getTime() - new Date(a.movement_date).getTime()
    );
  }

  async createMovement(movement: Omit<AssetMovement, 'id' | 'created_at'>): Promise<AssetMovement> {
    if (this.pg) {
      const payload = pickAssetCols(movement as Record<string, any>, [
        'school_id', 'asset_id', 'from_location_id', 'to_location_id', 'from_building', 'to_building',
        'from_room', 'to_room', 'from_user_id', 'to_user_id', 'movement_date', 'reason', 'condition', 'remarks', 'moved_by',
      ]);
      const inserted = await this.pg.insert<AssetMovement>('asset_movements', payload);
      const list = await this.getMovements(movement.school_id, movement.asset_id);
      return list.find((m) => m.id === inserted.id) || inserted;
    }

    const record: AssetMovement = {
      ...movement,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { asset, from_location, to_location, from_user, to_user, moved_by_user, ...dbRecord } = record as any;
        const { data, error } = await getSupabaseClient()!
          .from('asset_movements')
          .insert(dbRecord)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_movements', data);
          return this.hydrateMovement(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.createMovement] Supabase fallback:', err);
      }
    }

    this.mem.insert('asset_movements', record);
    return this.hydrateMovement(record);
  }

  // ======================================================================
  // 5. Asset Maintenance
  // ======================================================================

  async getMaintenanceRecords(schoolId: string, assetId?: string, status?: string): Promise<AssetMaintenance[]> {
    if (this.pg) {
      const params: any[] = [schoolId];
      let where = 'am.school_id = $1';
      if (assetId) {
        params.push(assetId);
        where += ` AND am.asset_id = $${params.length}`;
      }
      if (status) {
        params.push(status);
        where += ` AND am.status = $${params.length}`;
      }
      const res = await this.pg.query<AssetMaintenance>(
        `SELECT am.id, am.school_id, am.asset_id, am.maintenance_type,
                TO_CHAR(am.service_date, 'YYYY-MM-DD') AS service_date,
                am.vendor_id, am.service_provider, am.issue_description, am.work_performed,
                COALESCE(am.cost, 0)::float8 AS cost,
                TO_CHAR(am.next_service_date, 'YYYY-MM-DD') AS next_service_date,
                am.warranty_claim, am.status, am.previous_asset_status, am.remarks,
                am.created_by, am.created_at, am.updated_at,
                row_to_json(ast.*) AS asset,
                row_to_json(v.*) AS vendor,
                CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'email', u.email) ELSE NULL END AS created_by_user
         FROM asset_maintenance am
         LEFT JOIN assets ast ON ast.id = am.asset_id
         LEFT JOIN inventory_vendors v ON v.id = am.vendor_id
         LEFT JOIN users u ON u.id = am.created_by
         WHERE ${where}
         ORDER BY am.service_date DESC, am.created_at DESC`,
        params
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('asset_maintenance')
          .select(`
            *,
            asset:assets(*),
            vendor:inventory_vendors(*),
            created_by_user:users!asset_maintenance_created_by_fkey(*)
          `)
          .eq('school_id', schoolId);
        if (assetId) query = query.eq('asset_id', assetId);
        if (status) query = query.eq('status', status);
        const { data, error } = await query.order('service_date', { ascending: false });
        if (!error && data && data.length > 0) return data as AssetMaintenance[];
      } catch (err) {
        console.warn('[AssetRepository.getMaintenanceRecords] Supabase fallback:', err);
      }
    }

    return this.mem.findAll('asset_maintenance', (m: any) => {
      if (m.school_id !== schoolId) return false;
      if (assetId && m.asset_id !== assetId) return false;
      if (status && m.status !== status) return false;
      return true;
    }).map((m: any) => this.hydrateMaintenance(m)).sort((a: AssetMaintenance, b: AssetMaintenance) =>
      new Date(b.service_date).getTime() - new Date(a.service_date).getTime()
    );
  }

  async getMaintenanceById(id: string, schoolId: string): Promise<AssetMaintenance | null> {
    if (this.pg) {
      return this.pg.queryOne<AssetMaintenance>(
        `SELECT am.id, am.school_id, am.asset_id, am.maintenance_type,
                TO_CHAR(am.service_date, 'YYYY-MM-DD') AS service_date,
                am.vendor_id, am.service_provider, am.issue_description, am.work_performed,
                COALESCE(am.cost, 0)::float8 AS cost,
                TO_CHAR(am.next_service_date, 'YYYY-MM-DD') AS next_service_date,
                am.warranty_claim, am.status, am.previous_asset_status, am.remarks,
                am.created_by, am.created_at, am.updated_at,
                row_to_json(ast.*) AS asset,
                row_to_json(v.*) AS vendor,
                CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'email', u.email) ELSE NULL END AS created_by_user
         FROM asset_maintenance am
         LEFT JOIN assets ast ON ast.id = am.asset_id
         LEFT JOIN inventory_vendors v ON v.id = am.vendor_id
         LEFT JOIN users u ON u.id = am.created_by
         WHERE am.id = $1 AND am.school_id = $2
         LIMIT 1`,
        [id, schoolId]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_maintenance')
          .select('*')
          .eq('id', id)
          .eq('school_id', schoolId)
          .single();
        if (!error && data) return this.hydrateMaintenance(data);
      } catch (err) {
        console.warn('[AssetRepository.getMaintenanceById] Supabase fallback:', err);
      }
    }
    const raw = this.mem.findOne('asset_maintenance', (m: any) => m.id === id && m.school_id === schoolId);
    return raw ? this.hydrateMaintenance(raw) : null;
  }

  async createMaintenanceRecord(maint: Omit<AssetMaintenance, 'id' | 'created_at' | 'updated_at'>): Promise<AssetMaintenance> {
    if (this.pg) {
      const payload = pickAssetCols(maint as Record<string, any>, [
        'school_id', 'asset_id', 'maintenance_type', 'service_date', 'vendor_id', 'service_provider',
        'issue_description', 'work_performed', 'cost', 'next_service_date', 'warranty_claim', 'status',
        'previous_asset_status', 'remarks', 'created_by',
      ]);
      const inserted = await this.pg.insert<AssetMaintenance>('asset_maintenance', payload);
      return (await this.getMaintenanceById(inserted.id, maint.school_id)) || inserted;
    }

    const record: AssetMaintenance = {
      ...maint,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { asset, vendor, created_by_user, ...dbRecord } = record as any;
        const { data, error } = await getSupabaseClient()!
          .from('asset_maintenance')
          .insert(dbRecord)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_maintenance', data);
          return this.hydrateMaintenance(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.createMaintenanceRecord] Supabase fallback:', err);
      }
    }

    this.mem.insert('asset_maintenance', record);
    return this.hydrateMaintenance(record);
  }

  async updateMaintenanceRecord(id: string, schoolId: string, updates: Partial<AssetMaintenance>): Promise<AssetMaintenance | null> {
    const updatedRecord = { ...updates, updated_at: new Date().toISOString() };
    const { asset, vendor, created_by_user, ...dbUpdates } = updatedRecord as any;

    if (this.pg) {
      const payload = pickAssetCols(dbUpdates as Record<string, any>, [
        'maintenance_type', 'service_date', 'vendor_id', 'service_provider', 'issue_description',
        'work_performed', 'cost', 'next_service_date', 'warranty_claim', 'status', 'remarks',
      ]);
      const row = await this.pg.updateWhere<AssetMaintenance>('asset_maintenance', payload, 'id = $1 AND school_id = $2', [id, schoolId]);
      return row ? this.getMaintenanceById(id, schoolId) : null;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_maintenance')
          .update(dbUpdates)
          .eq('id', id)
          .eq('school_id', schoolId)
          .select()
          .single();
        if (!error && data) {
          this.mem.update('asset_maintenance', id, data);
          return this.hydrateMaintenance(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.updateMaintenanceRecord] Supabase fallback:', err);
      }
    }

    const current = this.mem.findOne('asset_maintenance', (m: any) => m.id === id && m.school_id === schoolId);
    if (!current) return null;
    const res = this.mem.update('asset_maintenance', id, dbUpdates);
    return this.hydrateMaintenance(res);
  }

  // ======================================================================
  // 6. Asset Disposals
  // ======================================================================

  async getDisposals(schoolId: string): Promise<AssetDisposal[]> {
    if (this.pg) {
      const res = await this.pg.query<AssetDisposal>(
        `SELECT ad.id, ad.school_id, ad.asset_id,
                TO_CHAR(ad.disposal_date, 'YYYY-MM-DD') AS disposal_date,
                ad.disposal_reason, ad.disposal_method,
                COALESCE(ad.disposal_value, 0)::float8 AS disposal_value,
                ad.approved_by, ad.document_url, ad.remarks, ad.created_by, ad.created_at,
                row_to_json(ast.*) AS asset,
                CASE WHEN u_app.id IS NOT NULL THEN json_build_object('id', u_app.id, 'first_name', u_app.first_name, 'last_name', u_app.last_name, 'email', u_app.email) ELSE NULL END AS approved_by_user,
                CASE WHEN u_cre.id IS NOT NULL THEN json_build_object('id', u_cre.id, 'first_name', u_cre.first_name, 'last_name', u_cre.last_name, 'email', u_cre.email) ELSE NULL END AS created_by_user
         FROM asset_disposals ad
         LEFT JOIN assets ast ON ast.id = ad.asset_id
         LEFT JOIN users u_app ON u_app.id = ad.approved_by
         LEFT JOIN users u_cre ON u_cre.id = ad.created_by
         WHERE ad.school_id = $1
         ORDER BY ad.disposal_date DESC`,
        [schoolId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_disposals')
          .select(`
            *,
            asset:assets(*),
            approved_by_user:users!asset_disposals_approved_by_fkey(*),
            created_by_user:users!asset_disposals_created_by_fkey(*)
          `)
          .eq('school_id', schoolId)
          .order('disposal_date', { ascending: false });
        if (!error && data && data.length > 0) return data as AssetDisposal[];
      } catch (err) {
        console.warn('[AssetRepository.getDisposals] Supabase fallback:', err);
      }
    }

    return this.mem.findAll('asset_disposals', (d: any) => d.school_id === schoolId)
      .map((d: any) => this.hydrateDisposal(d))
      .sort((a: AssetDisposal, b: AssetDisposal) =>
        new Date(b.disposal_date).getTime() - new Date(a.disposal_date).getTime()
      );
  }

  async getDisposalForAsset(assetId: string, schoolId: string): Promise<AssetDisposal | null> {
    if (this.pg) {
      return this.pg.queryOne<AssetDisposal>(
        `SELECT ad.id, ad.school_id, ad.asset_id,
                TO_CHAR(ad.disposal_date, 'YYYY-MM-DD') AS disposal_date,
                ad.disposal_reason, ad.disposal_method,
                COALESCE(ad.disposal_value, 0)::float8 AS disposal_value,
                ad.approved_by, ad.document_url, ad.remarks, ad.created_by, ad.created_at,
                row_to_json(ast.*) AS asset,
                CASE WHEN u_app.id IS NOT NULL THEN json_build_object('id', u_app.id, 'first_name', u_app.first_name, 'last_name', u_app.last_name, 'email', u_app.email) ELSE NULL END AS approved_by_user,
                CASE WHEN u_cre.id IS NOT NULL THEN json_build_object('id', u_cre.id, 'first_name', u_cre.first_name, 'last_name', u_cre.last_name, 'email', u_cre.email) ELSE NULL END AS created_by_user
         FROM asset_disposals ad
         LEFT JOIN assets ast ON ast.id = ad.asset_id
         LEFT JOIN users u_app ON u_app.id = ad.approved_by
         LEFT JOIN users u_cre ON u_cre.id = ad.created_by
         WHERE ad.asset_id = $1 AND ad.school_id = $2
         LIMIT 1`,
        [assetId, schoolId]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('asset_disposals')
          .select('*')
          .eq('asset_id', assetId)
          .eq('school_id', schoolId)
          .single();
        if (!error && data) return this.hydrateDisposal(data);
      } catch (err) {
        console.warn('[AssetRepository.getDisposalForAsset] Supabase fallback:', err);
      }
    }
    const raw = this.mem.findOne('asset_disposals', (d: any) => d.asset_id === assetId && d.school_id === schoolId);
    return raw ? this.hydrateDisposal(raw) : null;
  }

  async createDisposal(disposal: Omit<AssetDisposal, 'id' | 'created_at'>): Promise<AssetDisposal> {
    if (this.pg) {
      const payload = pickAssetCols(disposal as Record<string, any>, [
        'school_id', 'asset_id', 'disposal_date', 'disposal_reason', 'disposal_method',
        'disposal_value', 'approved_by', 'document_url', 'remarks', 'created_by',
      ]);
      const inserted = await this.pg.insert<AssetDisposal>('asset_disposals', payload);
      return (await this.getDisposalForAsset(disposal.asset_id, disposal.school_id)) || inserted;
    }

    const record: AssetDisposal = {
      ...disposal,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { asset, approved_by_user, created_by_user, ...dbRecord } = record as any;
        const { data, error } = await getSupabaseClient()!
          .from('asset_disposals')
          .insert(dbRecord)
          .select()
          .single();
        if (!error && data) {
          this.mem.insert('asset_disposals', data);
          return this.hydrateDisposal(data);
        }
      } catch (err) {
        console.warn('[AssetRepository.createDisposal] Supabase fallback:', err);
      }
    }

    this.mem.insert('asset_disposals', record);
    return this.hydrateDisposal(record);
  }

  // ======================================================================
  // 7. Dashboard Metrics
  // ======================================================================

  async getDashboardMetrics(schoolId: string, locationId?: string): Promise<AssetDashboardMetrics> {
    const allAssets = await this.getAssets(schoolId, { location_id: locationId });
    const allCategories = await this.getCategories(schoolId);
    const maintenanceRecords = await this.getMaintenanceRecords(schoolId);

    const now = new Date();
    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    let active_assets = 0;
    let assigned_assets = 0;
    let available_assets = 0;
    let under_maintenance = 0;
    let damaged_assets = 0;
    let lost_assets = 0;
    let disposed_assets = 0;
    let warranty_expiring_soon = 0;
    let total_acquisition_value = 0;

    const catMap = new Map<string, { category_name: string; count: number; value: number }>();
    const locMap = new Map<string, { location_name: string; count: number; value: number }>();
    const statusMap = new Map<AssetStatus, number>();
    const conditionMap = new Map<AssetCondition, number>();

    allCategories.forEach(c => catMap.set(c.id, { category_name: c.name, count: 0, value: 0 }));

    for (const a of allAssets) {
      const price = Number(a.purchase_price) || 0;
      total_acquisition_value += price;

      // Status aggregation
      statusMap.set(a.status, (statusMap.get(a.status) || 0) + 1);
      conditionMap.set(a.condition, (conditionMap.get(a.condition) || 0) + 1);

      if (a.status === 'AVAILABLE') available_assets++;
      if (a.status === 'ASSIGNED') assigned_assets++;
      if (a.status === 'UNDER_MAINTENANCE') under_maintenance++;
      if (a.status === 'DAMAGED') damaged_assets++;
      if (a.status === 'LOST') lost_assets++;
      if (a.status === 'DISPOSED') disposed_assets++;
      if (a.status !== 'DISPOSED' && a.status !== 'RETIRED' && a.status !== 'LOST') active_assets++;

      // Warranty check
      const expiry = a.warranty_end_date || (a as any).warranty_expiry;
      if (expiry) {
        const expDate = new Date(expiry);
        if (expDate >= now && expDate <= thirtyDaysAhead) {
          warranty_expiring_soon++;
        }
      }

      // Category breakdown
      if (a.category_id) {
        const entry = catMap.get(a.category_id);
        if (entry) {
          entry.count += 1;
          entry.value += price;
        } else {
          catMap.set(a.category_id, {
            category_name: a.category?.name || 'Uncategorized',
            count: 1,
            value: price,
          });
        }
      }

      // Location breakdown
      const locId = a.current_location_id || (a as any).location_id;
      if (locId) {
        const entry = locMap.get(locId);
        if (entry) {
          entry.count += 1;
          entry.value += price;
        } else {
          locMap.set(locId, {
            location_name: a.location?.location_name || 'Branch',
            count: 1,
            value: price,
          });
        }
      }
    }

    const maintenance_due = maintenanceRecords.filter(m => m.status === 'OPEN' || m.status === 'IN_PROGRESS').length;

    return {
      total_assets: allAssets.length,
      active_assets,
      assigned_assets,
      available_assets,
      under_maintenance,
      damaged_assets,
      lost_assets,
      disposed_assets,
      warranty_expiring_soon,
      maintenance_due,
      total_acquisition_value,
      by_category: Array.from(catMap.entries()).map(([k, v]) => ({
        category_id: k,
        category_name: v.category_name,
        count: v.count,
        value: v.value,
      })),
      by_location: Array.from(locMap.entries()).map(([k, v]) => ({
        location_id: k,
        location_name: v.location_name,
        count: v.count,
        value: v.value,
      })),
      by_status: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      by_condition: Array.from(conditionMap.entries()).map(([condition, count]) => ({ condition, count })),
    };
  }

  // ======================================================================
  // Private In-Memory Hydration Helpers
  // ======================================================================

  private hydrateAsset(a: any): Asset {
    const locId = a.current_location_id !== undefined ? a.current_location_id : (a.location_id || null);
    const custId = a.current_custodian_user_id !== undefined ? a.current_custodian_user_id : (a.custodian_id || null);

    const category = a.category || this.mem.findOne('asset_categories', (c: any) => c.id === a.category_id);
    const subcategory = a.subcategory || (a.subcategory_id ? this.mem.findOne('asset_subcategories', (s: any) => s.id === a.subcategory_id) : undefined);
    const location = a.location || (locId ? this.mem.findOne('locations', (l: any) => l.id === locId) : undefined);
    const custodian = a.custodian || (custId ? this.mem.findOne('users', (u: any) => u.id === custId) : undefined);
    const vendor = a.vendor || (a.vendor_id ? this.mem.findOne('inventory_vendors', (v: any) => v.id === a.vendor_id) : undefined);

    return {
      ...a,
      asset_name: a.asset_name || a.name || 'Untitled Asset',
      current_location_id: locId,
      current_custodian_user_id: custId,
      purchase_price: Number(a.purchase_price) || 0,
      salvage_value: Number(a.salvage_value) || 0,
      category,
      subcategory,
      location,
      custodian,
      vendor,
    };
  }

  private hydrateAssignment(a: any): AssetAssignment {
    const uid = a.assigned_to_user_id || a.user_id;
    const assigned_to_user = a.assigned_to_user || (uid ? this.mem.findOne('users', (u: any) => u.id === uid) : undefined);
    const assigned_by_user = a.assigned_by_user || (a.assigned_by ? this.mem.findOne('users', (u: any) => u.id === a.assigned_by) : undefined);
    const returned_by_user = a.returned_by_user || (a.returned_by ? this.mem.findOne('users', (u: any) => u.id === a.returned_by) : undefined);
    const location = a.location || (a.location_id ? this.mem.findOne('locations', (l: any) => l.id === a.location_id) : undefined);
    const asset = a.asset || (a.asset_id ? this.mem.findOne('assets', (x: any) => x.id === a.asset_id) : undefined);

    return {
      ...a,
      assigned_to_user_id: uid,
      is_active: a.is_active !== undefined ? a.is_active : !a.actual_return_date,
      asset: asset ? this.hydrateAsset(asset) : undefined,
      assigned_to_user,
      assigned_by_user,
      returned_by_user,
      location,
    };
  }

  private hydrateMovement(m: any): AssetMovement {
    const from_location = m.from_location || (m.from_location_id ? this.mem.findOne('locations', (l: any) => l.id === m.from_location_id) : undefined);
    const to_location = m.to_location || (m.to_location_id ? this.mem.findOne('locations', (l: any) => l.id === m.to_location_id) : undefined);
    const from_user = m.from_user || (m.from_user_id ? this.mem.findOne('users', (u: any) => u.id === m.from_user_id) : undefined);
    const to_user = m.to_user || (m.to_user_id ? this.mem.findOne('users', (u: any) => u.id === m.to_user_id) : undefined);
    const moved_by_user = m.moved_by_user || (m.moved_by ? this.mem.findOne('users', (u: any) => u.id === m.moved_by) : undefined);
    const asset = m.asset || (m.asset_id ? this.mem.findOne('assets', (x: any) => x.id === m.asset_id) : undefined);

    return {
      ...m,
      asset: asset ? this.hydrateAsset(asset) : undefined,
      from_location,
      to_location,
      from_user,
      to_user,
      moved_by_user,
    };
  }

  private hydrateMaintenance(m: any): AssetMaintenance {
    const vendor = m.vendor || (m.vendor_id ? this.mem.findOne('inventory_vendors', (v: any) => v.id === m.vendor_id) : undefined);
    const created_by_user = m.created_by_user || (m.created_by ? this.mem.findOne('users', (u: any) => u.id === m.created_by) : undefined);
    const asset = m.asset || (m.asset_id ? this.mem.findOne('assets', (x: any) => x.id === m.asset_id) : undefined);

    return {
      ...m,
      service_date: m.service_date || m.scheduled_date || new Date().toISOString().split('T')[0],
      issue_description: m.issue_description || m.description || m.title || '',
      cost: Number(m.cost) || 0,
      warranty_claim: !!m.warranty_claim,
      asset: asset ? this.hydrateAsset(asset) : undefined,
      vendor,
      created_by_user,
    };
  }

  private hydrateDisposal(d: any): AssetDisposal {
    const approved_by_user = d.approved_by_user || (d.approved_by ? this.mem.findOne('users', (u: any) => u.id === d.approved_by) : undefined);
    const created_by_user = d.created_by_user || (d.created_by ? this.mem.findOne('users', (u: any) => u.id === d.created_by) : undefined);
    const asset = d.asset || (d.asset_id ? this.mem.findOne('assets', (x: any) => x.id === d.asset_id) : undefined);

    return {
      ...d,
      disposal_value: Number(d.disposal_value) || 0,
      asset: asset ? this.hydrateAsset(asset) : undefined,
      approved_by_user,
      created_by_user,
    };
  }
}

export const assetRepository = new AssetRepository();
