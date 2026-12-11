// ========================================================================
// Taxonomy Repository
// Designations, Categories, Subcategories, Tags, and Labels Data Access
// All entities are strictly tenant-scoped (school_id)
// ========================================================================

import {
  getDatabaseClient,
  getMemoryDbClient,
  getSupabaseClient,
  isPostgresDatabaseActive,
  isSupabaseDatabaseActive,
  PostgresDatabaseClient,
} from '../db/client.js';
import {
  Designation,
  UserCategory,
  UserSubcategory,
  UserTag,
  UserLabel,
} from '../types/index.js';

const DESIGNATION_COLS = ['school_id', 'code', 'name', 'description', 'status'];
const CATEGORY_COLS = ['school_id', 'code', 'name', 'description', 'status'];
const SUBCATEGORY_COLS = ['school_id', 'category_id', 'code', 'name', 'description', 'status'];
const TAG_COLS = ['school_id', 'name', 'code', 'color', 'status'];
const LABEL_COLS = ['school_id', 'name', 'code', 'color', 'status'];

function pickPgColumns(record: Record<string, any>, allowed: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const col of allowed) {
    if (record[col] !== undefined) out[col] = record[col];
  }
  if (allowed.includes('status') && out.status === undefined && record.is_active !== undefined) {
    out.status = record.is_active ? 'ACTIVE' : 'INACTIVE';
  }
  return out;
}

function withActiveFlag<T extends { status?: string; is_active?: boolean }>(row: T): T {
  if (row && row.status !== undefined && row.is_active === undefined) {
    return { ...row, is_active: row.status !== 'INACTIVE' };
  }
  return row;
}

export class TaxonomyRepository {
  private mem = getMemoryDbClient();

  private get cloud() {
    if (!isSupabaseDatabaseActive()) return null;
    const client = getSupabaseClient();
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    return client;
  }

  private async cloudList<T>(table: string, filters: Record<string, string>, softDelete = false): Promise<T[]> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    let query = client.from(table).select('*');
    for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
    if (softDelete) query = query.is('deleted_at', null);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw new Error(`Taxonomy ${table} lookup failed: ${error.message}`);
    return (data || []) as T[];
  }

  private async cloudOne<T>(table: string, filters: Record<string, string>, softDelete = false): Promise<T | null> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    let query = client.from(table).select('*');
    for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
    if (softDelete) query = query.is('deleted_at', null);
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(`Taxonomy ${table} lookup failed: ${error.message}`);
    return data as T | null;
  }

  private async cloudByCode<T>(table: string, schoolId: string, code: string): Promise<T | null> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    const pattern = code.replace(/[\\%_]/g, '\\$&');
    const { data, error } = await client.from(table).select('*').eq('school_id', schoolId)
      .ilike('code', pattern).is('deleted_at', null).limit(1).maybeSingle();
    if (error) throw new Error(`Taxonomy ${table} code lookup failed: ${error.message}`);
    return data as T | null;
  }

  private async cloudInsert<T>(table: string, record: Record<string, any>, columns: string[]): Promise<T> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    const { data, error } = await client.from(table).insert(pickPgColumns(record, columns)).select().single();
    if (error || !data) throw new Error(`Taxonomy ${table} save failed: ${error?.message || 'no row returned'}`);
    return data as T;
  }

  private async cloudUpdate<T>(table: string, id: string, updates: Record<string, any>, columns: string[]): Promise<T | null> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    const payload = pickPgColumns(updates, columns);
    if (Object.keys(payload).length === 0) return this.cloudOne<T>(table, { id });
    const { data, error } = await client.from(table).update({ ...payload, updated_at: new Date().toISOString() }).eq('id', id).select().maybeSingle();
    if (error) throw new Error(`Taxonomy ${table} update failed: ${error.message}`);
    return data as T | null;
  }

  private async cloudDelete(table: string, id: string, softDelete: boolean): Promise<boolean> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    const query = softDelete
      ? client.from(table).update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      : client.from(table).delete();
    const { data, error } = await query.eq('id', id).select('id');
    if (error) throw new Error(`Taxonomy ${table} delete failed: ${error.message}`);
    return (data?.length || 0) > 0;
  }

  private async cloudUserMappings<T>(userId: string, assignmentTable: string, targetColumn: string, targetTable: string, softDelete = false): Promise<T[]> {
    const client = this.cloud;
    if (!client) throw new Error('Taxonomy cloud storage unavailable');
    const user = await this.cloudOne<{ school_id: string | null }>('users', { id: userId }, true);
    if (!user?.school_id) return [];
    const { data: mappings, error: mappingError } = await client.from(assignmentTable).select(targetColumn).eq('user_id', userId);
    if (mappingError) throw new Error(`Taxonomy ${assignmentTable} lookup failed: ${mappingError.message}`);
    const ids = (mappings || []).map((row: any) => row[targetColumn]);
    if (ids.length === 0) return [];
    let query = client.from(targetTable).select('*').in('id', ids).eq('school_id', user.school_id);
    if (softDelete) query = query.is('deleted_at', null);
    const { data, error } = await query;
    if (error) throw new Error(`Taxonomy ${targetTable} lookup failed: ${error.message}`);
    return (data || []) as T[];
  }

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  // ----------------------------------------------------------------------
  // Designations Master
  // ----------------------------------------------------------------------
  async findDesignations(schoolId: string, options?: { includeInactive?: boolean }): Promise<Designation[]> {
    if (this.pg) {
      const sql = options?.includeInactive
        ? 'SELECT * FROM designations WHERE school_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC'
        : "SELECT * FROM designations WHERE school_id = $1 AND deleted_at IS NULL AND status = 'ACTIVE' ORDER BY created_at DESC";
      const res = await this.pg.query<Designation>(sql, [schoolId]);
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) {
      const rows = await this.cloudList<Designation>('designations', { school_id: schoolId }, true);
      return rows.filter(row => options?.includeInactive || row.status === 'ACTIVE').map(withActiveFlag);
    }
    return (this.mem.findAll('designations', (row: Designation) => {
      if (row.school_id !== schoolId) return false;
      if (row.deleted_at) return false;
      if (!options?.includeInactive && row.status !== 'ACTIVE') return false;
      return true;
    }) as Designation[]).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  }

  async findDesignationById(id: string, schoolId?: string): Promise<Designation | null> {
    if (this.pg) {
      const row = schoolId
        ? await this.pg.queryOne<Designation>(
            'SELECT * FROM designations WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL LIMIT 1',
            [id, schoolId]
          )
        : await this.pg.queryOne<Designation>(
            'SELECT * FROM designations WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
            [id]
          );
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudOne<Designation>('designations', schoolId ? { id, school_id: schoolId } : { id }, true);
      return row ? withActiveFlag(row) : null;
    }
    const item = this.mem.findById('designations', id) as Designation | null;
    if (!item || item.deleted_at) return null;
    if (schoolId && item.school_id !== schoolId) return null;
    return item;
  }

  async findDesignationByCode(schoolId: string, code: string): Promise<Designation | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<Designation>(
        'SELECT * FROM designations WHERE school_id = $1 AND UPPER(code) = UPPER($2) AND deleted_at IS NULL LIMIT 1',
        [schoolId, code]
      );
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudByCode<Designation>('designations', schoolId, code);
      return row ? withActiveFlag(row) : null;
    }
    const list = this.mem.findAll('designations', (row: Designation) => 
      row.school_id === schoolId &&
      row.code.toUpperCase() === code.toUpperCase() &&
      !row.deleted_at
    );
    return list[0] || null;
  }

  async createDesignation(data: Omit<Designation, 'id' | 'created_at' | 'updated_at'>): Promise<Designation> {
    if (this.pg) {
      const payload = pickPgColumns({ ...data, code: data.code.toUpperCase(), status: data.status || 'ACTIVE' }, DESIGNATION_COLS);
      const inserted = await this.pg.insert<Designation>('designations', payload);
      return withActiveFlag(inserted);
    }
    if (isSupabaseDatabaseActive()) return withActiveFlag(await this.cloudInsert<Designation>('designations', { ...data, code: data.code.toUpperCase(), status: data.status || 'ACTIVE' }, DESIGNATION_COLS));
    return this.mem.insert('designations', {
      ...data,
      code: data.code.toUpperCase(),
    }) as Designation;
  }

  async updateDesignation(id: string, updates: Partial<Designation>): Promise<Designation | null> {
    if (this.pg) {
      const payload = pickPgColumns(
        updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates,
        ['code', 'name', 'description', 'status']
      );
      if (Object.keys(payload).length === 0) return this.findDesignationById(id);
      const updated = await this.pg.update<Designation>('designations', id, payload);
      return updated ? withActiveFlag(updated) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const updated = await this.cloudUpdate<Designation>('designations', id, updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates, ['code', 'name', 'description', 'status']);
      return updated ? withActiveFlag(updated) : null;
    }
    return this.mem.update('designations', id, updates) as Designation | null;
  }

  async deleteDesignation(id: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.softDelete('designations', id);
    }
    if (isSupabaseDatabaseActive()) return this.cloudDelete('designations', id, true);
    return this.mem.softDelete('designations', id);
  }

  // ----------------------------------------------------------------------
  // User Categories Master
  // ----------------------------------------------------------------------
  async findCategories(schoolId: string, userType?: string): Promise<UserCategory[]> {
    if (this.pg) {
      const res = await this.pg.query<UserCategory>(
        'SELECT * FROM user_categories WHERE school_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
        [schoolId]
      );
      const cats = res.rows.map(withActiveFlag);
      for (const cat of cats) {
        cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
      }
      return cats;
    }
    if (isSupabaseDatabaseActive()) {
      const cats = (await this.cloudList<UserCategory>('user_categories', { school_id: schoolId }, true)).map(withActiveFlag);
      for (const cat of cats) cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
      return cats;
    }
    const categories = this.mem.findAll('user_categories', (row: UserCategory) => {
      if (row.school_id !== schoolId) return false;
      if (row.deleted_at) return false;
      if (userType && row.applicable_user_type && row.applicable_user_type !== userType) return false;
      return true;
    }) as UserCategory[];

    // Hydrate subcategories
    for (const cat of categories) {
      cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
    }
    return categories.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  }

  async findCategoryById(id: string, schoolId?: string): Promise<UserCategory | null> {
    if (this.pg) {
      const row = schoolId
        ? await this.pg.queryOne<UserCategory>(
            'SELECT * FROM user_categories WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL LIMIT 1',
            [id, schoolId]
          )
        : await this.pg.queryOne<UserCategory>(
            'SELECT * FROM user_categories WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
            [id]
          );
      if (!row) return null;
      const cat = withActiveFlag(row);
      cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
      return cat;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudOne<UserCategory>('user_categories', schoolId ? { id, school_id: schoolId } : { id }, true);
      if (!row) return null;
      const cat = withActiveFlag(row);
      cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
      return cat;
    }
    const cat = this.mem.findById('user_categories', id) as UserCategory | null;
    if (!cat || cat.deleted_at) return null;
    if (schoolId && cat.school_id !== schoolId) return null;
    cat.subcategories = await this.findSubcategoriesByCategory(cat.id);
    return cat;
  }

  async findCategoryByCode(schoolId: string, code: string): Promise<UserCategory | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<UserCategory>(
        'SELECT * FROM user_categories WHERE school_id = $1 AND UPPER(code) = UPPER($2) AND deleted_at IS NULL LIMIT 1',
        [schoolId, code]
      );
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudByCode<UserCategory>('user_categories', schoolId, code);
      return row ? withActiveFlag(row) : null;
    }
    const list = this.mem.findAll('user_categories', (row: UserCategory) => 
      row.school_id === schoolId &&
      row.code.toUpperCase() === code.toUpperCase() &&
      !row.deleted_at
    );
    return list[0] || null;
  }

  async createCategory(data: Omit<UserCategory, 'id' | 'created_at' | 'updated_at'>): Promise<UserCategory> {
    if (this.pg) {
      const payload = pickPgColumns({ ...data, code: data.code.toUpperCase() }, CATEGORY_COLS);
      const inserted = await this.pg.insert<UserCategory>('user_categories', payload);
      return withActiveFlag(inserted);
    }
    if (isSupabaseDatabaseActive()) return withActiveFlag(await this.cloudInsert<UserCategory>('user_categories', { ...data, code: data.code.toUpperCase() }, CATEGORY_COLS));
    return this.mem.insert('user_categories', {
      ...data,
      code: data.code.toUpperCase(),
    }) as UserCategory;
  }

  async updateCategory(id: string, updates: Partial<UserCategory>): Promise<UserCategory | null> {
    if (this.pg) {
      const payload = pickPgColumns(
        updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates,
        ['code', 'name', 'description', 'status']
      );
      if (Object.keys(payload).length === 0) return this.findCategoryById(id);
      const updated = await this.pg.update<UserCategory>('user_categories', id, payload);
      return updated ? withActiveFlag(updated) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const updated = await this.cloudUpdate<UserCategory>('user_categories', id, updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates, ['code', 'name', 'description', 'status']);
      return updated ? withActiveFlag(updated) : null;
    }
    return this.mem.update('user_categories', id, updates) as UserCategory | null;
  }

  async deleteCategory(id: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.softDelete('user_categories', id);
    }
    if (isSupabaseDatabaseActive()) return this.cloudDelete('user_categories', id, true);
    return this.mem.softDelete('user_categories', id);
  }

  // ----------------------------------------------------------------------
  // User Subcategories Master
  // ----------------------------------------------------------------------
  async findSubcategories(schoolId: string, categoryId?: string): Promise<UserSubcategory[]> {
    if (this.pg) {
      const res = categoryId
        ? await this.pg.query<UserSubcategory>(
            'SELECT * FROM user_subcategories WHERE school_id = $1 AND category_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC',
            [schoolId, categoryId]
          )
        : await this.pg.query<UserSubcategory>(
            'SELECT * FROM user_subcategories WHERE school_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
            [schoolId]
          );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) {
      return (await this.cloudList<UserSubcategory>('user_subcategories', categoryId ? { school_id: schoolId, category_id: categoryId } : { school_id: schoolId }, true)).map(withActiveFlag);
    }
    return (this.mem.findAll('user_subcategories', (row: UserSubcategory) => {
      if (row.school_id !== schoolId) return false;
      if (row.deleted_at) return false;
      if (categoryId && row.category_id !== categoryId) return false;
      return true;
    }) as UserSubcategory[]).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  }

  async findSubcategoriesByCategory(categoryId: string): Promise<UserSubcategory[]> {
    if (this.pg) {
      const res = await this.pg.query<UserSubcategory>(
        'SELECT * FROM user_subcategories WHERE category_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
        [categoryId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudList<UserSubcategory>('user_subcategories', { category_id: categoryId }, true)).map(withActiveFlag);
    return this.mem.findAll('user_subcategories', (row: UserSubcategory) => {
      if (row.category_id !== categoryId) return false;
      if (row.deleted_at) return false;
      return true;
    }) as UserSubcategory[];
  }

  async findSubcategoryById(id: string, schoolId?: string): Promise<UserSubcategory | null> {
    if (this.pg) {
      const row = schoolId
        ? await this.pg.queryOne<UserSubcategory>(
            'SELECT * FROM user_subcategories WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL LIMIT 1',
            [id, schoolId]
          )
        : await this.pg.queryOne<UserSubcategory>(
            'SELECT * FROM user_subcategories WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
            [id]
          );
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudOne<UserSubcategory>('user_subcategories', schoolId ? { id, school_id: schoolId } : { id }, true);
      return row ? withActiveFlag(row) : null;
    }
    const sub = this.mem.findById('user_subcategories', id) as UserSubcategory | null;
    if (!sub || sub.deleted_at) return null;
    if (schoolId && sub.school_id !== schoolId) return null;
    return sub;
  }

  async createSubcategory(data: Omit<UserSubcategory, 'id' | 'created_at' | 'updated_at'>): Promise<UserSubcategory> {
    if (this.pg) {
      const payload = pickPgColumns({ ...data, code: data.code.toUpperCase() }, SUBCATEGORY_COLS);
      const inserted = await this.pg.insert<UserSubcategory>('user_subcategories', payload);
      return withActiveFlag(inserted);
    }
    if (isSupabaseDatabaseActive()) return withActiveFlag(await this.cloudInsert<UserSubcategory>('user_subcategories', { ...data, code: data.code.toUpperCase() }, SUBCATEGORY_COLS));
    return this.mem.insert('user_subcategories', {
      ...data,
      code: data.code.toUpperCase(),
    }) as UserSubcategory;
  }

  async updateSubcategory(id: string, updates: Partial<UserSubcategory>): Promise<UserSubcategory | null> {
    if (this.pg) {
      const payload = pickPgColumns(
        updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates,
        ['category_id', 'code', 'name', 'description', 'status']
      );
      if (Object.keys(payload).length === 0) return this.findSubcategoryById(id);
      const updated = await this.pg.update<UserSubcategory>('user_subcategories', id, payload);
      return updated ? withActiveFlag(updated) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const updated = await this.cloudUpdate<UserSubcategory>('user_subcategories', id, updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates, ['category_id', 'code', 'name', 'description', 'status']);
      return updated ? withActiveFlag(updated) : null;
    }
    return this.mem.update('user_subcategories', id, updates) as UserSubcategory | null;
  }

  async deleteSubcategory(id: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.softDelete('user_subcategories', id);
    }
    if (isSupabaseDatabaseActive()) return this.cloudDelete('user_subcategories', id, true);
    return this.mem.softDelete('user_subcategories', id);
  }

  // ----------------------------------------------------------------------
  // User Tags Master
  // ----------------------------------------------------------------------
  async findTags(schoolId: string): Promise<UserTag[]> {
    if (this.pg) {
      const res = await this.pg.query<UserTag>(
        'SELECT * FROM user_tags WHERE school_id = $1 ORDER BY created_at DESC',
        [schoolId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudList<UserTag>('user_tags', { school_id: schoolId })).map(withActiveFlag);
    return this.mem.findAll('user_tags', (row: UserTag) => row.school_id === schoolId);
  }

  async findTagById(id: string, schoolId?: string): Promise<UserTag | null> {
    if (this.pg) {
      const row = schoolId
        ? await this.pg.queryOne<UserTag>('SELECT * FROM user_tags WHERE id = $1 AND school_id = $2 LIMIT 1', [id, schoolId])
        : await this.pg.queryOne<UserTag>('SELECT * FROM user_tags WHERE id = $1 LIMIT 1', [id]);
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudOne<UserTag>('user_tags', schoolId ? { id, school_id: schoolId } : { id });
      return row ? withActiveFlag(row) : null;
    }
    const tag = this.mem.findById('user_tags', id) as UserTag | null;
    if (!tag) return null;
    if (schoolId && tag.school_id !== schoolId) return null;
    return tag;
  }

  async createTag(data: Omit<UserTag, 'id' | 'created_at' | 'updated_at'>): Promise<UserTag> {
    if (this.pg) {
      const payload = pickPgColumns({ ...data, code: data.code.toUpperCase() }, TAG_COLS);
      const inserted = await this.pg.insert<UserTag>('user_tags', payload);
      return withActiveFlag(inserted);
    }
    if (isSupabaseDatabaseActive()) return withActiveFlag(await this.cloudInsert<UserTag>('user_tags', { ...data, code: data.code.toUpperCase() }, TAG_COLS));
    return this.mem.insert('user_tags', {
      ...data,
      code: data.code.toUpperCase(),
    }) as UserTag;
  }

  async updateTag(id: string, updates: Partial<UserTag>): Promise<UserTag | null> {
    if (this.pg) {
      const payload = pickPgColumns(
        updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates,
        ['name', 'code', 'color', 'status']
      );
      if (Object.keys(payload).length === 0) return this.findTagById(id);
      const updated = await this.pg.update<UserTag>('user_tags', id, payload);
      return updated ? withActiveFlag(updated) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const updated = await this.cloudUpdate<UserTag>('user_tags', id, updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates, ['name', 'code', 'color', 'status']);
      return updated ? withActiveFlag(updated) : null;
    }
    return this.mem.update('user_tags', id, updates) as UserTag | null;
  }

  async deleteTag(id: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.delete('user_tags', id);
    }
    if (isSupabaseDatabaseActive()) return this.cloudDelete('user_tags', id, false);
    return this.mem.delete('user_tags', id);
  }

  // ----------------------------------------------------------------------
  // User Labels Master
  // ----------------------------------------------------------------------
  async findLabels(schoolId: string): Promise<UserLabel[]> {
    if (this.pg) {
      const res = await this.pg.query<UserLabel>(
        'SELECT * FROM user_labels WHERE school_id = $1 ORDER BY created_at DESC',
        [schoolId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudList<UserLabel>('user_labels', { school_id: schoolId })).map(withActiveFlag);
    return this.mem.findAll('user_labels', (row: UserLabel) => row.school_id === schoolId);
  }

  async findLabelById(id: string, schoolId?: string): Promise<UserLabel | null> {
    if (this.pg) {
      const row = schoolId
        ? await this.pg.queryOne<UserLabel>('SELECT * FROM user_labels WHERE id = $1 AND school_id = $2 LIMIT 1', [id, schoolId])
        : await this.pg.queryOne<UserLabel>('SELECT * FROM user_labels WHERE id = $1 LIMIT 1', [id]);
      return row ? withActiveFlag(row) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const row = await this.cloudOne<UserLabel>('user_labels', schoolId ? { id, school_id: schoolId } : { id });
      return row ? withActiveFlag(row) : null;
    }
    const label = this.mem.findById('user_labels', id) as UserLabel | null;
    if (!label) return null;
    if (schoolId && label.school_id !== schoolId) return null;
    return label;
  }

  async createLabel(data: Omit<UserLabel, 'id' | 'created_at' | 'updated_at'>): Promise<UserLabel> {
    if (this.pg) {
      const payload = pickPgColumns({ ...data, code: data.code.toUpperCase() }, LABEL_COLS);
      const inserted = await this.pg.insert<UserLabel>('user_labels', payload);
      return withActiveFlag(inserted);
    }
    if (isSupabaseDatabaseActive()) return withActiveFlag(await this.cloudInsert<UserLabel>('user_labels', { ...data, code: data.code.toUpperCase() }, LABEL_COLS));
    return this.mem.insert('user_labels', {
      ...data,
      code: data.code.toUpperCase(),
    }) as UserLabel;
  }

  async updateLabel(id: string, updates: Partial<UserLabel>): Promise<UserLabel | null> {
    if (this.pg) {
      const payload = pickPgColumns(
        updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates,
        ['name', 'code', 'color', 'status']
      );
      if (Object.keys(payload).length === 0) return this.findLabelById(id);
      const updated = await this.pg.update<UserLabel>('user_labels', id, payload);
      return updated ? withActiveFlag(updated) : null;
    }
    if (isSupabaseDatabaseActive()) {
      const updated = await this.cloudUpdate<UserLabel>('user_labels', id, updates.code ? { ...updates, code: updates.code.toUpperCase() } : updates, ['name', 'code', 'color', 'status']);
      return updated ? withActiveFlag(updated) : null;
    }
    return this.mem.update('user_labels', id, updates) as UserLabel | null;
  }

  async deleteLabel(id: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.delete('user_labels', id);
    }
    if (isSupabaseDatabaseActive()) return this.cloudDelete('user_labels', id, false);
    return this.mem.delete('user_labels', id);
  }

  // ----------------------------------------------------------------------
  // User Taxonomy Mappings (Many-to-Many)
  // ----------------------------------------------------------------------
  async getUserCategories(userId: string): Promise<UserCategory[]> {
    if (this.pg) {
      const res = await this.pg.query<UserCategory>(
        `SELECT uc.* FROM user_categories uc
         JOIN user_category_assignments uca ON uca.category_id = uc.id
         JOIN users u ON u.id = uca.user_id AND u.school_id = uc.school_id
         WHERE uca.user_id = $1 AND u.deleted_at IS NULL AND uc.deleted_at IS NULL`,
        [userId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudUserMappings<UserCategory>(userId, 'user_category_assignments', 'category_id', 'user_categories', true)).map(withActiveFlag);
    const mappings = this.mem.findAll('user_category_assignments', (row: any) => row.user_id === userId);
    const result: UserCategory[] = [];
    for (const m of mappings) {
      const cat = await this.findCategoryById(m.category_id);
      if (cat) result.push(cat);
    }
    return result;
  }

  async getUserSubcategories(userId: string): Promise<UserSubcategory[]> {
    if (this.pg) {
      const res = await this.pg.query<UserSubcategory>(
        `SELECT us.* FROM user_subcategories us
         JOIN user_subcategory_assignments usa ON usa.subcategory_id = us.id
         JOIN users u ON u.id = usa.user_id AND u.school_id = us.school_id
         WHERE usa.user_id = $1 AND u.deleted_at IS NULL AND us.deleted_at IS NULL`,
        [userId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudUserMappings<UserSubcategory>(userId, 'user_subcategory_assignments', 'subcategory_id', 'user_subcategories', true)).map(withActiveFlag);
    const mappings = this.mem.findAll('user_subcategory_assignments', (row: any) => row.user_id === userId);
    const result: UserSubcategory[] = [];
    for (const m of mappings) {
      const sub = await this.findSubcategoryById(m.subcategory_id);
      if (sub) result.push(sub);
    }
    return result;
  }

  async getUserTags(userId: string): Promise<UserTag[]> {
    if (this.pg) {
      const res = await this.pg.query<UserTag>(
        `SELECT ut.* FROM user_tags ut
         JOIN user_tag_assignments uta ON uta.tag_id = ut.id
         JOIN users u ON u.id = uta.user_id AND u.school_id = ut.school_id
         WHERE uta.user_id = $1 AND u.deleted_at IS NULL`,
        [userId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudUserMappings<UserTag>(userId, 'user_tag_assignments', 'tag_id', 'user_tags')).map(withActiveFlag);
    const mappings = this.mem.findAll('user_tag_assignments', (row: any) => row.user_id === userId);
    const result: UserTag[] = [];
    for (const m of mappings) {
      const tag = await this.findTagById(m.tag_id);
      if (tag) result.push(tag);
    }
    return result;
  }

  async getUserLabels(userId: string): Promise<UserLabel[]> {
    if (this.pg) {
      const res = await this.pg.query<UserLabel>(
        `SELECT ul.* FROM user_labels ul
         JOIN user_label_assignments ula ON ula.label_id = ul.id
         JOIN users u ON u.id = ula.user_id AND u.school_id = ul.school_id
         WHERE ula.user_id = $1 AND u.deleted_at IS NULL`,
        [userId]
      );
      return res.rows.map(withActiveFlag);
    }
    if (isSupabaseDatabaseActive()) return (await this.cloudUserMappings<UserLabel>(userId, 'user_label_assignments', 'label_id', 'user_labels')).map(withActiveFlag);
    const mappings = this.mem.findAll('user_label_assignments', (row: any) => row.user_id === userId);
    const result: UserLabel[] = [];
    for (const m of mappings) {
      const label = await this.findLabelById(m.label_id);
      if (label) result.push(label);
    }
    return result;
  }

  async syncUserTaxonomy(
    userId: string,
    taxonomy: {
      categoryIds?: string[];
      subcategoryIds?: string[];
      tagIds?: string[];
      labelIds?: string[];
    },
    auditActorId?: string
  ) {
    if (this.pg) {
      const pairs: Array<[string, string, string[] | undefined]> = [
        ['user_category_assignments', 'category_id', taxonomy.categoryIds],
        ['user_subcategory_assignments', 'subcategory_id', taxonomy.subcategoryIds],
        ['user_tag_assignments', 'tag_id', taxonomy.tagIds],
        ['user_label_assignments', 'label_id', taxonomy.labelIds],
      ];
      const client = await this.pg.getPool().connect();
      try {
        await client.query('BEGIN');
        const user = await client.query<{ school_id: string | null }>(
          'SELECT school_id FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [userId]
        );
        const schoolId = user.rows[0]?.school_id;
        if (!schoolId) throw new Error('Taxonomy user must belong to an active school');
        const targets: Record<string, string> = {
          user_category_assignments: 'user_categories',
          user_subcategory_assignments: 'user_subcategories',
          user_tag_assignments: 'user_tags',
          user_label_assignments: 'user_labels',
        };
        for (const [table, col, ids] of pairs) {
          if (ids === undefined) continue;
          if (ids.length > 0) {
            const targetTable = targets[table];
            const valid = await client.query<{ id: string }>(
              `SELECT id FROM ${targetTable} WHERE id = ANY($1::uuid[]) AND school_id = $2${targetTable === 'user_categories' || targetTable === 'user_subcategories' ? ' AND deleted_at IS NULL' : ''} FOR SHARE`,
              [ids, schoolId]
            );
            if (valid.rows.length !== new Set(ids).size) {
              throw new Error('Taxonomy target outside user tenant or unavailable');
            }
          }
          await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
          for (const targetId of ids) {
            await client.query(
              `INSERT INTO ${table} (user_id, ${col}) VALUES ($1, $2) ON CONFLICT (user_id, ${col}) DO NOTHING`,
              [userId, targetId]
            );
          }
        }
        if (auditActorId) {
          const actor = await client.query(
            'SELECT id FROM users WHERE id=$1 AND deleted_at IS NULL AND (school_id=$2 OR (school_id IS NULL AND is_platform_owner=true))',
            [auditActorId, schoolId]
          );
          if (actor.rows.length === 0) throw new Error('Taxonomy actor outside user tenant');
          await client.query(
            `INSERT INTO audit_logs(school_id,user_id,action,module,entity_name,record_id,new_values)
             VALUES($1,$2,'UPDATE','TAXONOMY','user_taxonomy_sync',$3,$4::jsonb)`,
            [schoolId, auditActorId, userId, JSON.stringify(taxonomy)]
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

    if (isSupabaseDatabaseActive()) {
      const client = this.cloud;
      if (!client) throw new Error('Taxonomy cloud storage unavailable');
      const { error } = await client.rpc('user_taxonomy_sync_atomic', { p_user_id: userId, p_taxonomy: taxonomy, p_actor_id: auditActorId || null });
      if (error) throw new Error(`Taxonomy sync failed: ${error.message}`);
      return;
    }

    // Categories
    if (taxonomy.categoryIds !== undefined) {
      const existing = this.mem.findAll('user_category_assignments', (r: any) => r.user_id === userId);
      for (const e of existing) this.mem.delete('user_category_assignments', e.id);
      for (const catId of taxonomy.categoryIds) {
        this.mem.insert('user_category_assignments', { user_id: userId, category_id: catId });
      }
    }

    // Subcategories
    if (taxonomy.subcategoryIds !== undefined) {
      const existing = this.mem.findAll('user_subcategory_assignments', (r: any) => r.user_id === userId);
      for (const e of existing) this.mem.delete('user_subcategory_assignments', e.id);
      for (const subId of taxonomy.subcategoryIds) {
        this.mem.insert('user_subcategory_assignments', { user_id: userId, subcategory_id: subId });
      }
    }

    // Tags
    if (taxonomy.tagIds !== undefined) {
      const existing = this.mem.findAll('user_tag_assignments', (r: any) => r.user_id === userId);
      for (const e of existing) this.mem.delete('user_tag_assignments', e.id);
      for (const tagId of taxonomy.tagIds) {
        this.mem.insert('user_tag_assignments', { user_id: userId, tag_id: tagId });
      }
    }

    // Labels
    if (taxonomy.labelIds !== undefined) {
      const existing = this.mem.findAll('user_label_assignments', (r: any) => r.user_id === userId);
      for (const e of existing) this.mem.delete('user_label_assignments', e.id);
      for (const labelId of taxonomy.labelIds) {
        this.mem.insert('user_label_assignments', { user_id: userId, label_id: labelId });
      }
    }
  }
}

export const taxonomyRepository = new TaxonomyRepository();
