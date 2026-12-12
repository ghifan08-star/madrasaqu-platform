// ========================================================================
// Audit Repository
// Immutable Audit Ledger for Compliance & Tenant Tracking
// ========================================================================

import { getMemoryDbClient, getDatabaseClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';
import { AuditLog, User } from '../types/index.js';

export interface AuditFilters {
  schoolId?: string | null;
  locationId?: string;
  locationIds?: string[];
  userId?: string;
  recordId?: string;
  module?: string;
  action?: string;
  limit?: number;
  offset?: number;
}

export class AuditRepository {
  private mem = getMemoryDbClient();
  private get pg(): PostgresDatabaseClient | null {
    const db = getDatabaseClient();
    return isPostgresDatabaseActive() && db instanceof PostgresDatabaseClient ? db : null;
  }

  async log(entry: Omit<AuditLog, 'id' | 'created_at'>): Promise<AuditLog> {
    if (this.pg) return this.pg.insert<AuditLog>('audit_logs', entry);
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('audit_logs').insert(entry).select().single();
      if (error) throw new Error(error.message);
      return data as AuditLog;
    }
    return this.mem.insert('audit_logs', {
      ...entry,
      created_at: new Date().toISOString(),
    }) as AuditLog;
  }

  async findLogs(filters: AuditFilters): Promise<{ logs: AuditLog[]; total: number }> {
    if (this.pg) {
      const clauses: string[] = [];
      const params: any[] = [];
      const add = (field: string, value: any) => { params.push(value); clauses.push(`${field} = $${params.length}`); };
      if (filters.schoolId === null) clauses.push('a.school_id IS NULL');
      else if (filters.schoolId) add('a.school_id', filters.schoolId);
      if (filters.locationId) add('a.location_id', filters.locationId);
      if (filters.locationIds) { params.push(filters.locationIds); clauses.push(`a.location_id = ANY($${params.length}::uuid[])`); }
      if (filters.userId) add('a.user_id', filters.userId);
      if (filters.recordId) add('a.record_id', filters.recordId);
      if (filters.module) add('a.module', filters.module);
      if (filters.action) add('a.action', filters.action);
      const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
      const total = Number((await this.pg.queryOne<{ count: string }>(`SELECT count(*)::text AS count FROM audit_logs a${where}`, params))?.count || 0);
      const pageParams = [...params, Math.min(100, Math.max(1, filters.limit || 50)), Math.max(0, filters.offset || 0)];
      const logs = (await this.pg.query<AuditLog>(`SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id${where} ORDER BY a.created_at DESC LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`, pageParams)).rows;
      return { logs, total };
    }
    if (isSupabaseDatabaseActive()) {
      let query = getSupabaseClient()!.from('audit_logs').select('*', { count: 'exact' });
      if (filters.schoolId === null) query = query.is('school_id', null);
      else if (filters.schoolId) query = query.eq('school_id', filters.schoolId);
      if (filters.locationId) query = query.eq('location_id', filters.locationId);
      if (filters.locationIds) query = query.in('location_id', filters.locationIds);
      if (filters.userId) query = query.eq('user_id', filters.userId);
      if (filters.recordId) query = query.eq('record_id', filters.recordId);
      if (filters.module) query = query.eq('module', filters.module);
      if (filters.action) query = query.eq('action', filters.action);
      const offset = Math.max(0, filters.offset || 0);
      const { data, count, error } = await query.order('created_at', { ascending: false }).range(offset, offset + Math.min(100, Math.max(1, filters.limit || 50)) - 1);
      if (error) throw new Error(error.message);
      return { logs: data as AuditLog[], total: count || 0 };
    }
    const raw = this.mem.findAll('audit_logs', (row: AuditLog) => {
      // If tenant specified (or null for platform)
      if (filters.schoolId !== undefined) {
        if (filters.schoolId === null) {
          if (row.school_id !== null) return false;
        } else {
          if (row.school_id !== filters.schoolId) return false;
        }
      }

      if (filters.locationId && row.location_id !== filters.locationId) return false;
      if (filters.locationIds && !filters.locationIds.includes(row.location_id || '')) return false;
      if (filters.userId && row.user_id !== filters.userId) return false;
      if (filters.recordId && row.record_id !== filters.recordId) return false;
      if (filters.module && row.module.toLowerCase() !== filters.module.toLowerCase()) return false;
      if (filters.action && row.action.toUpperCase() !== filters.action.toUpperCase()) return false;

      return true;
    });

    // Sort descending by created_at
    raw.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const total = raw.length;
    const offset = filters.offset || 0;
    const limit = filters.limit || 50;
    const paginated = raw.slice(offset, offset + limit);

    // Enrich with username
    const enriched: AuditLog[] = [];
    for (const item of paginated) {
      let username = 'SYSTEM';
      if (item.user_id) {
        const u = this.mem.findById('users', item.user_id) as User | null;
        if (u) username = `${u.first_name} ${u.last_name || ''}`.trim() || u.username;
      }
      enriched.push({
        ...item,
        username,
      });
    }

    return { logs: enriched, total };
  }
}

export const auditRepository = new AuditRepository();
