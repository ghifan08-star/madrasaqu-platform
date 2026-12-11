// ========================================================================
// Admissions Repository
// Multi-Tenant PostgREST (Supabase) + In-Memory Fallback Data Access Layer
// Complete Persistence for Lead Sources, Enquiries, Follow-ups, and Applications
// ========================================================================

import crypto from 'crypto';
import {
  AdmissionSource,
  AdmissionEnquiry,
  AdmissionFollowup,
  AdmissionApplication,
} from '../types/index.js';
import {
  getDatabaseClient,
  getMemoryDbClient,
  getSupabaseClient,
  isPostgresDatabaseActive,
  isSupabaseDatabaseActive,
  PostgresDatabaseClient,
} from '../db/client.js';

export class AdmissionsRepository {
  private mem = getMemoryDbClient();

  private async nextDisplaySequence(table: 'admission_enquiries' | 'admission_applications', schoolId: string): Promise<number> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM ${table} WHERE school_id=$1`, [schoolId]);
      return Number(row?.cnt || 0) + 1;
    }
    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Admissions storage unavailable');
      const { count, error } = await client.from(table).select('id', { count: 'exact', head: true }).eq('school_id', schoolId);
      if (error || count === null) throw new Error(error?.message || 'Admissions count unavailable');
      return count + 1;
    }
    return this.mem.findAll(table, (row: { school_id: string }) => row.school_id === schoolId).length + 1;
  }

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  async convertApplicationAtomic(schoolId: string, applicationId: string, actorId: string, payload: Record<string, unknown>): Promise<any> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ result: any }>(
        'SELECT admissions_convert_atomic($1::uuid, $2::uuid, $3::uuid, $4::jsonb) AS result',
        [schoolId, applicationId, actorId, JSON.stringify(payload)]
      );
      if (!row || !row.result) throw new Error('Application conversion rejected');
      return row.result;
    }
    const client = getSupabaseClient();
    if (!isSupabaseDatabaseActive() || !client) throw new Error('Admissions database unavailable');
    const { data, error } = await client.rpc('admissions_convert_atomic', {
      p_school: schoolId, p_application: applicationId, p_actor: actorId, p_data: payload,
    });
    if (error || !data) throw new Error('Application conversion rejected');
    return data;
  }

  // ======================================================================
  // 1. Admission Lead Sources
  // ======================================================================
  async getSources(schoolId: string): Promise<AdmissionSource[]> {
    if (this.pg) {
      return this.pg.findAll<AdmissionSource>('admission_sources', 'school_id = $1 ORDER BY name ASC', [schoolId]);
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_sources')
          .select('*')
          .eq('school_id', schoolId)
          .order('name');
        if (error) throw new Error(error.message);
        return (data || []) as AdmissionSource[];
      } catch (err) {
        throw new Error(`Admissions sources unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions sources unavailable');

    return this.mem.findAll('admission_sources', (r: AdmissionSource) => r.school_id === schoolId);
  }

  async createSource(source: Partial<AdmissionSource>): Promise<AdmissionSource> {
    const id = source.id || crypto.randomUUID();
    const record: AdmissionSource = {
      id,
      school_id: source.school_id!,
      name: source.name!,
      code: source.code!.toUpperCase(),
      is_active: source.is_active ?? true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (this.pg) {
      return this.pg.insert<AdmissionSource>('admission_sources', {
        id: record.id,
        school_id: record.school_id,
        name: record.name,
        code: record.code,
        is_active: record.is_active,
      });
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_sources')
          .insert(record)
          .select()
          .single();
        if (error || !data) throw new Error(error?.message || 'Source insert returned no row');
        return data as AdmissionSource;
      } catch (err) {
        throw new Error(`Admissions source save failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions source storage unavailable');

    return this.mem.insert('admission_sources', record) as AdmissionSource;
  }

  // ======================================================================
  // 2. Admission Enquiries
  // ======================================================================
  async getEnquiries(
    schoolId: string,
    filters?: {
      status?: string;
      source_type?: string;
      sessionId?: string;
      search?: string;
    }
  ): Promise<AdmissionEnquiry[]> {
    if (this.pg) {
      let sql = `SELECT e.*,
           TO_CHAR(e.enquiry_date, 'YYYY-MM-DD') AS enquiry_date,
           TO_CHAR(e.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
           CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('id', c.id, 'name', c.name) ELSE NULL END AS seeking_class,
           CASE WHEN src.id IS NOT NULL THEN jsonb_build_object('id', src.id, 'name', src.name, 'code', src.code) ELSE NULL END AS source
         FROM admission_enquiries e
         LEFT JOIN classes c ON c.id = e.seeking_class_id
         LEFT JOIN admission_sources src ON src.id = e.source_id
         WHERE e.school_id = $1 AND e.deleted_at IS NULL`;
      const params: any[] = [schoolId];
      if (filters?.status && filters.status !== 'ALL') {
        params.push(filters.status);
        sql += ` AND e.status = $${params.length}`;
      }
      if (filters?.source_type) {
        params.push(filters.source_type);
        sql += ` AND e.source_type = $${params.length}`;
      }
      if (filters?.sessionId) {
        params.push(filters.sessionId);
        sql += ` AND e.academic_session_id = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.toLowerCase()}%`);
        const idx = params.length;
        sql += ` AND (LOWER(e.enquiry_number) LIKE $${idx} OR LOWER(e.student_first_name) LIKE $${idx} OR LOWER(COALESCE(e.student_last_name,'')) LIKE $${idx} OR LOWER(e.parent_name) LIKE $${idx} OR e.primary_phone LIKE $${idx})`;
      }
      sql += ` ORDER BY e.created_at DESC`;
      const res = await this.pg.query<AdmissionEnquiry>(sql, params);
      return res.rows;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('admission_enquiries')
          .select('*, seeking_class:classes(id, name), source:admission_sources(id, name, code)')
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .order('created_at', { ascending: false });

        if (filters?.status && filters.status !== 'ALL') query = query.eq('status', filters.status);
        if (filters?.source_type) query = query.eq('source_type', filters.source_type);
        if (filters?.sessionId) query = query.eq('academic_session_id', filters.sessionId);

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        {
          let list = (data || []) as AdmissionEnquiry[];
          if (filters?.search) {
            const q = filters.search.toLowerCase();
            list = list.filter(
              e =>
                e.enquiry_number.toLowerCase().includes(q) ||
                e.student_first_name.toLowerCase().includes(q) ||
                (e.student_last_name || '').toLowerCase().includes(q) ||
                e.parent_name.toLowerCase().includes(q) ||
                e.primary_phone.includes(q)
            );
          }
          return list;
        }
      } catch (err) {
        throw new Error(`Admissions enquiries unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions enquiries unavailable');

    return this.mem.findAll('admission_enquiries', (e: AdmissionEnquiry) => {
      if (e.school_id !== schoolId || e.deleted_at) return false;
      if (filters?.status && filters.status !== 'ALL' && e.status !== filters.status) return false;
      if (filters?.source_type && e.source_type !== filters.source_type) return false;
      if (filters?.sessionId && e.academic_session_id !== filters.sessionId) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        const matches =
          e.enquiry_number.toLowerCase().includes(q) ||
          e.student_first_name.toLowerCase().includes(q) ||
          (e.student_last_name || '').toLowerCase().includes(q) ||
          e.parent_name.toLowerCase().includes(q) ||
          e.primary_phone.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }

  async getEnquiryById(schoolId: string, id: string): Promise<AdmissionEnquiry | null> {
    if (this.pg) {
      return this.pg.queryOne<AdmissionEnquiry>(
        `SELECT e.*,
           TO_CHAR(e.enquiry_date, 'YYYY-MM-DD') AS enquiry_date,
           TO_CHAR(e.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
           CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('id', c.id, 'name', c.name) ELSE NULL END AS seeking_class,
           CASE WHEN src.id IS NOT NULL THEN jsonb_build_object('id', src.id, 'name', src.name, 'code', src.code) ELSE NULL END AS source
         FROM admission_enquiries e
         LEFT JOIN classes c ON c.id = e.seeking_class_id
         LEFT JOIN admission_sources src ON src.id = e.source_id
         WHERE e.school_id = $1 AND e.id = $2 AND e.deleted_at IS NULL
         LIMIT 1`,
        [schoolId, id]
      );
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_enquiries')
          .select('*, seeking_class:classes(id, name), source:admission_sources(id, name, code)')
          .eq('school_id', schoolId)
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) throw new Error(error.message);
        return data as AdmissionEnquiry | null;
      } catch (err) {
        throw new Error(`Admissions enquiry unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions enquiry unavailable');

    const item = this.mem.findById('admission_enquiries', id) as AdmissionEnquiry | null;
    if (item && item.school_id === schoolId && !item.deleted_at) return item;
    return null;
  }

  async createEnquiry(enquiry: Partial<AdmissionEnquiry>): Promise<AdmissionEnquiry> {
    const id = enquiry.id || crypto.randomUUID();
    const year = new Date().getFullYear();
    const count = await this.nextDisplaySequence('admission_enquiries', enquiry.school_id!);
    const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const enquiryNumber =
      enquiry.enquiry_number ||
      `ENQ-${year}-${String(count).padStart(4, '0')}-${randomSuffix}`;

    const record: AdmissionEnquiry = {
      id,
      school_id: enquiry.school_id!,
      academic_session_id: enquiry.academic_session_id || null,
      enquiry_number: enquiryNumber,
      enquiry_date: enquiry.enquiry_date && enquiry.enquiry_date.trim() ? enquiry.enquiry_date : new Date().toISOString().split('T')[0],
      source_id: enquiry.source_id || null,
      source_type: enquiry.source_type || 'WALK_IN',
      student_first_name: enquiry.student_first_name!,
      student_last_name: enquiry.student_last_name,
      date_of_birth: enquiry.date_of_birth && enquiry.date_of_birth.trim() ? enquiry.date_of_birth : undefined,
      gender: enquiry.gender,
      seeking_class_id: enquiry.seeking_class_id || null,
      previous_school: enquiry.previous_school,
      parent_name: enquiry.parent_name!,
      parent_relation: enquiry.parent_relation || 'FATHER',
      primary_phone: enquiry.primary_phone!,
      alternate_phone: enquiry.alternate_phone,
      email: enquiry.email,
      address: enquiry.address,
      status: enquiry.status || 'NEW',
      notes: enquiry.notes,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };

    if (this.pg) {
      const inserted = await this.pg.insert<AdmissionEnquiry>('admission_enquiries', {
        id: record.id,
        school_id: record.school_id,
        academic_session_id: record.academic_session_id || null,
        enquiry_number: record.enquiry_number,
        enquiry_date: record.enquiry_date,
        source_id: record.source_id || null,
        source_type: record.source_type,
        student_first_name: record.student_first_name,
        student_last_name: record.student_last_name || null,
        date_of_birth: record.date_of_birth || null,
        gender: record.gender || null,
        seeking_class_id: record.seeking_class_id || null,
        previous_school: record.previous_school || null,
        parent_name: record.parent_name,
        parent_relation: record.parent_relation,
        primary_phone: record.primary_phone,
        alternate_phone: record.alternate_phone || null,
        email: record.email || null,
        address: record.address || null,
        status: record.status,
        notes: record.notes || null,
      });
      return (await this.getEnquiryById(record.school_id, inserted.id)) || inserted;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_enquiries')
          .insert(record)
          .select()
          .single();
        if (error || !data) throw new Error(error?.message || 'Enquiry insert returned no row');
        return data as AdmissionEnquiry;
      } catch (err) {
        throw new Error(`Admissions enquiry save failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions enquiry storage unavailable');

    return this.mem.insert('admission_enquiries', record) as AdmissionEnquiry;
  }

  async updateEnquiry(
    schoolId: string,
    id: string,
    updates: Partial<AdmissionEnquiry>
  ): Promise<AdmissionEnquiry | null> {
    if (this.pg) {
      const existing = await this.getEnquiryById(schoolId, id);
      if (!existing) return null;
      await this.pg.update('admission_enquiries', id, updates);
      return this.getEnquiryById(schoolId, id);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_enquiries')
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq('school_id', schoolId)
          .eq('id', id)
          .select()
          .maybeSingle();
        if (error) throw new Error(error.message);
        return data as AdmissionEnquiry | null;
      } catch (err) {
        throw new Error(`Admissions enquiry update failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions enquiry storage unavailable');

    const current = await this.getEnquiryById(schoolId, id);
    if (!current) return null;
    return this.mem.update('admission_enquiries', id, { ...updates, updated_at: new Date().toISOString() }) as AdmissionEnquiry;
  }

  // ======================================================================
  // 3. Follow-ups
  // ======================================================================
  async getFollowups(schoolId: string, enquiryId: string): Promise<AdmissionFollowup[]> {
    if (this.pg) {
      const res = await this.pg.query<AdmissionFollowup>(
        `SELECT f.*,
           TO_CHAR(f.followup_date, 'YYYY-MM-DD') AS followup_date,
           TO_CHAR(f.next_followup_date, 'YYYY-MM-DD') AS next_followup_date,
           CASE WHEN u.id IS NOT NULL THEN jsonb_build_object('first_name', u.first_name, 'last_name', u.last_name) ELSE NULL END AS handled_by_user
         FROM admission_followups f
         LEFT JOIN users u ON u.id = f.handled_by
         WHERE f.school_id = $1 AND f.enquiry_id = $2
         ORDER BY f.followup_date DESC, f.created_at DESC`,
        [schoolId, enquiryId]
      );
      return res.rows;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_followups')
          .select('*, handled_by_user:users(first_name, last_name)')
          .eq('school_id', schoolId)
          .eq('enquiry_id', enquiryId)
          .order('followup_date', { ascending: false });
        if (error) throw new Error(error.message);
        return (data || []) as AdmissionFollowup[];
      } catch (err) {
        throw new Error(`Admissions follow-ups unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions follow-ups unavailable');

    return this.mem.findAll('admission_followups', (f: AdmissionFollowup) => f.school_id === schoolId && f.enquiry_id === enquiryId);
  }

  async createFollowup(followup: Partial<AdmissionFollowup>): Promise<AdmissionFollowup> {
    const id = followup.id || crypto.randomUUID();
    const record: AdmissionFollowup = {
      id,
      school_id: followup.school_id!,
      enquiry_id: followup.enquiry_id!,
      followup_date: followup.followup_date && followup.followup_date.trim() ? followup.followup_date : new Date().toISOString().split('T')[0],
      next_followup_date: followup.next_followup_date && followup.next_followup_date.trim() ? followup.next_followup_date : undefined,
      contacted_via: followup.contacted_via || 'PHONE',
      response_notes: followup.response_notes!,
      status: followup.status || 'COMPLETED',
      handled_by: followup.handled_by,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (this.pg) {
      return this.pg.insert<AdmissionFollowup>('admission_followups', {
        id: record.id,
        school_id: record.school_id,
        enquiry_id: record.enquiry_id,
        followup_date: record.followup_date,
        next_followup_date: record.next_followup_date || null,
        contacted_via: record.contacted_via,
        response_notes: record.response_notes,
        status: record.status,
        handled_by: record.handled_by || null,
      });
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_followups')
          .insert(record)
          .select()
          .single();
        if (error || !data) throw new Error(error?.message || 'Follow-up insert returned no row');
        return data as AdmissionFollowup;
      } catch (err) {
        throw new Error(`Admissions follow-up save failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions follow-up storage unavailable');

    return this.mem.insert('admission_followups', record) as AdmissionFollowup;
  }

  // ======================================================================
  // 4. Admission Applications
  // ======================================================================
  async getApplications(
    schoolId: string,
    filters?: {
      status?: string;
      classId?: string;
      sessionId?: string;
      search?: string;
    }
  ): Promise<AdmissionApplication[]> {
    if (this.pg) {
      let sql = `SELECT a.*,
           TO_CHAR(a.application_date, 'YYYY-MM-DD') AS application_date,
           TO_CHAR(a.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
           CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('id', c.id, 'name', c.name) ELSE NULL END AS class,
           CASE WHEN s.id IS NOT NULL THEN jsonb_build_object('id', s.id, 'name', s.name) ELSE NULL END AS section
         FROM admission_applications a
         LEFT JOIN classes c ON c.id = a.class_id
         LEFT JOIN sections s ON s.id = a.section_id
         WHERE a.school_id = $1 AND a.deleted_at IS NULL`;
      const params: any[] = [schoolId];
      if (filters?.status && filters.status !== 'ALL') {
        params.push(filters.status);
        sql += ` AND a.status = $${params.length}`;
      }
      if (filters?.classId) {
        params.push(filters.classId);
        sql += ` AND a.class_id = $${params.length}`;
      }
      if (filters?.sessionId) {
        params.push(filters.sessionId);
        sql += ` AND a.academic_session_id = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.toLowerCase()}%`);
        const idx = params.length;
        sql += ` AND (LOWER(a.application_number) LIKE $${idx} OR LOWER(a.student_first_name) LIKE $${idx} OR LOWER(COALESCE(a.student_last_name,'')) LIKE $${idx} OR LOWER(a.primary_contact_name) LIKE $${idx} OR a.primary_contact_phone LIKE $${idx})`;
      }
      sql += ` ORDER BY a.created_at DESC`;
      const res = await this.pg.query<AdmissionApplication>(sql, params);
      return res.rows;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let query = getSupabaseClient()!
          .from('admission_applications')
          .select('*, class:classes(id, name), section:sections(id, name)')
          .eq('school_id', schoolId)
          .is('deleted_at', null)
          .order('created_at', { ascending: false });

        if (filters?.status && filters.status !== 'ALL') query = query.eq('status', filters.status);
        if (filters?.classId) query = query.eq('class_id', filters.classId);
        if (filters?.sessionId) query = query.eq('academic_session_id', filters.sessionId);

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        {
          let list = (data || []) as AdmissionApplication[];
          if (filters?.search) {
            const q = filters.search.toLowerCase();
            list = list.filter(
              a =>
                a.application_number.toLowerCase().includes(q) ||
                a.student_first_name.toLowerCase().includes(q) ||
                (a.student_last_name || '').toLowerCase().includes(q) ||
                a.primary_contact_name.toLowerCase().includes(q) ||
                a.primary_contact_phone.includes(q)
            );
          }
          return list;
        }
      } catch (err) {
        throw new Error(`Admissions applications unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions applications unavailable');

    return this.mem.findAll('admission_applications', (a: AdmissionApplication) => {
      if (a.school_id !== schoolId || a.deleted_at) return false;
      if (filters?.status && filters.status !== 'ALL' && a.status !== filters.status) return false;
      if (filters?.classId && a.class_id !== filters.classId) return false;
      if (filters?.sessionId && a.academic_session_id !== filters.sessionId) return false;
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        const matches =
          a.application_number.toLowerCase().includes(q) ||
          a.student_first_name.toLowerCase().includes(q) ||
          (a.student_last_name || '').toLowerCase().includes(q) ||
          a.primary_contact_name.toLowerCase().includes(q) ||
          a.primary_contact_phone.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }

  async getApplicationById(schoolId: string, id: string): Promise<AdmissionApplication | null> {
    if (this.pg) {
      return this.pg.queryOne<AdmissionApplication>(
        `SELECT a.*,
           TO_CHAR(a.application_date, 'YYYY-MM-DD') AS application_date,
           TO_CHAR(a.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
           CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('id', c.id, 'name', c.name) ELSE NULL END AS class,
           CASE WHEN s.id IS NOT NULL THEN jsonb_build_object('id', s.id, 'name', s.name) ELSE NULL END AS section
         FROM admission_applications a
         LEFT JOIN classes c ON c.id = a.class_id
         LEFT JOIN sections s ON s.id = a.section_id
         WHERE a.school_id = $1 AND a.id = $2 AND a.deleted_at IS NULL
         LIMIT 1`,
        [schoolId, id]
      );
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_applications')
          .select('*, class:classes(id, name), section:sections(id, name)')
          .eq('school_id', schoolId)
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) throw new Error(error.message);
        return data as AdmissionApplication | null;
      } catch (err) {
        throw new Error(`Admissions application unavailable: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions application unavailable');

    const item = this.mem.findById('admission_applications', id) as AdmissionApplication | null;
    if (item && item.school_id === schoolId && !item.deleted_at) return item;
    return null;
  }

  async createApplication(app: Partial<AdmissionApplication>): Promise<AdmissionApplication> {
    const id = app.id || crypto.randomUUID();
    const year = new Date().getFullYear();
    const count = await this.nextDisplaySequence('admission_applications', app.school_id!);
    const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const appNumber =
      app.application_number ||
      `APP-${year}-${String(count).padStart(4, '0')}-${randomSuffix}`;

    const record: AdmissionApplication = {
      id,
      school_id: app.school_id!,
      enquiry_id: app.enquiry_id || null,
      academic_session_id: app.academic_session_id!,
      application_number: appNumber,
      application_date: app.application_date && app.application_date.trim() ? app.application_date : new Date().toISOString().split('T')[0],
      class_id: app.class_id!,
      section_id: app.section_id || null,
      student_first_name: app.student_first_name!,
      student_middle_name: app.student_middle_name,
      student_last_name: app.student_last_name,
      date_of_birth: app.date_of_birth && app.date_of_birth.trim() ? app.date_of_birth : '2015-01-01',
      gender: app.gender || 'OTHER',
      blood_group: app.blood_group,
      nationality: app.nationality || 'Indonesia',
      religion: app.religion,
      category: app.category,
      primary_contact_name: app.primary_contact_name!,
      primary_contact_phone: app.primary_contact_phone!,
      primary_contact_email: app.primary_contact_email,
      primary_contact_relation: app.primary_contact_relation || 'FATHER',
      address: app.address,
      documents: app.documents || [],
      status: app.status || 'SUBMITTED',
      converted_student_id: null,
      converted_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
    };

    if (this.pg) {
      const inserted = await this.pg.insert<AdmissionApplication>('admission_applications', {
        id: record.id,
        school_id: record.school_id,
        enquiry_id: record.enquiry_id || null,
        academic_session_id: record.academic_session_id,
        application_number: record.application_number,
        application_date: record.application_date,
        class_id: record.class_id,
        section_id: record.section_id || null,
        student_first_name: record.student_first_name,
        student_middle_name: record.student_middle_name || null,
        student_last_name: record.student_last_name || null,
        date_of_birth: record.date_of_birth,
        gender: record.gender,
        blood_group: record.blood_group || null,
        nationality: record.nationality || 'Indonesia',
        religion: record.religion || null,
        category: record.category || null,
        primary_contact_name: record.primary_contact_name,
        primary_contact_phone: record.primary_contact_phone,
        primary_contact_email: record.primary_contact_email || null,
        primary_contact_relation: record.primary_contact_relation,
        address: record.address || null,
        documents: JSON.stringify(record.documents || []),
        status: record.status,
      });
      return (await this.getApplicationById(record.school_id, inserted.id)) || inserted;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_applications')
          .insert(record)
          .select()
          .single();
        if (error || !data) throw new Error(error?.message || 'Application insert returned no row');
        return data as AdmissionApplication;
      } catch (err) {
        throw new Error(`Admissions application save failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions application storage unavailable');

    return this.mem.insert('admission_applications', record) as AdmissionApplication;
  }

  async updateApplication(
    schoolId: string,
    id: string,
    updates: Partial<AdmissionApplication>
  ): Promise<AdmissionApplication | null> {
    if (this.pg) {
      const existing = await this.getApplicationById(schoolId, id);
      if (!existing) return null;
      const clean = { ...updates } as Record<string, any>;
      if (clean.documents !== undefined) clean.documents = JSON.stringify(clean.documents);
      await this.pg.update('admission_applications', id, clean);
      return this.getApplicationById(schoolId, id);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('admission_applications')
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq('school_id', schoolId)
          .eq('id', id)
          .select()
          .maybeSingle();
        if (error) throw new Error(error.message);
        return data as AdmissionApplication | null;
      } catch (err) {
        throw new Error(`Admissions application update failed: ${String(err)}`);
      }
    }
    if (isSupabaseDatabaseActive()) throw new Error('Admissions application storage unavailable');

    const current = await this.getApplicationById(schoolId, id);
    if (!current) return null;
    return this.mem.update('admission_applications', id, { ...updates, updated_at: new Date().toISOString() }) as AdmissionApplication;
  }

  // ======================================================================
  // 5. CRM Analytics Metrics
  // ======================================================================
  async getPipelineMetrics(schoolId: string, sessionId?: string) {
    const enquiries = await this.getEnquiries(schoolId, { sessionId });
    const applications = await this.getApplications(schoolId, { sessionId });

    const totalEnquiries = enquiries.length;
    const newEnquiries = enquiries.filter(e => e.status === 'NEW').length;
    const contacted = enquiries.filter(e => e.status === 'CONTACTED').length;
    const appointmentScheduled = enquiries.filter(e => e.status === 'APPOINTMENT_SCHEDULED').length;
    
    const totalApplications = applications.length;
    const approvedApplications = applications.filter(a => a.status === 'APPROVED').length;
    const admittedCount = applications.filter(a => a.status === 'ADMITTED').length;
    const conversionRate = totalEnquiries > 0 ? Math.round((admittedCount / totalEnquiries) * 100) : 0;

    return {
      total_enquiries: totalEnquiries,
      new_enquiries: newEnquiries,
      contacted,
      appointment_scheduled: appointmentScheduled,
      total_applications: totalApplications,
      approved_applications: approvedApplications,
      admitted_count: admittedCount,
      conversion_rate_percentage: conversionRate,
    };
  }
}

export const admissionsRepository = new AdmissionsRepository();
