// ========================================================================
// Access Control Repository
// Roles, Permissions, User Types, Scopes, Multi-Role, Multi-Branch Access
// ========================================================================

import { getMemoryDbClient, getDatabaseClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';
import {
  UserType,
  UserTypeMaster,
  User,
  DataScope,
  Permission,
  Role,
  RolePermission,
  UserRole,
  UserLocationAccess,
  EffectivePermission,
} from '../types/index.js';

export class AccessControlRepository {
  private mem = getMemoryDbClient();
  private get cloud() { return isPostgresDatabaseActive() || isSupabaseDatabaseActive(); }
  private async rows<T>(table: string, column?: string, value?: unknown): Promise<T[]> {
    if (isPostgresDatabaseActive()) {
      const db = getDatabaseClient() as PostgresDatabaseClient;
      const result = await db.query<T>(`SELECT * FROM ${table}${column ? ` WHERE ${column} = $1` : ''}`, column ? [value] : []);
      return result.rows;
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Authorization storage unavailable');
    const rows: T[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = client.from(table).select('*', { count: 'exact' }).order('id').range(offset, offset + 499);
      if (column) query = query.eq(column, value);
      const { data, error, count } = await query;
      if (error || !data || count === null) throw new Error('Authorization storage unavailable');
      rows.push(...data as T[]);
      if (rows.length >= count) return rows;
      if (data.length !== 500) throw new Error('Incomplete authorization response');
    }
  }
  private async insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
    if (isPostgresDatabaseActive()) return (getDatabaseClient() as PostgresDatabaseClient).insert<T>(table, row);
    const client = getSupabaseClient();
    if (!client) throw new Error('Authorization storage unavailable');
    const { data, error } = await client.from(table).insert(row).select().single();
    if (error) throw new Error('Authorization storage unavailable');
    return data as T;
  }
  private async update<T>(table: string, id: string, changes: Record<string, unknown>): Promise<T | null> {
    if (isPostgresDatabaseActive()) {
      const keys = Object.keys(changes).filter(key => key !== 'id' && key !== 'created_at');
      if (!keys.every(key => /^[a-z_]+$/.test(key))) throw new Error('Invalid authorization field');
      if (!keys.length) return (await this.rows<T>(table, 'id', id))[0] || null;
      const sql = `UPDATE ${table} SET ${keys.map((key, index) => `${key} = $${index + 2}`).join(', ')} WHERE id = $1 RETURNING *`;
      return (await (getDatabaseClient() as PostgresDatabaseClient).query<T>(sql, [id, ...keys.map(key => changes[key])])).rows[0] || null;
    }
    const client = getSupabaseClient();
    if (!client) throw new Error('Authorization storage unavailable');
    const { data, error } = await client.from(table).update(changes).eq('id', id).select().maybeSingle();
    if (error) throw new Error('Authorization storage unavailable');
    return data as T | null;
  }
  private async remove(table: string, id: string): Promise<boolean> {
    if (isPostgresDatabaseActive()) return (getDatabaseClient() as PostgresDatabaseClient).delete(table, id);
    const client = getSupabaseClient();
    if (!client) throw new Error('Authorization storage unavailable');
    const { data, error } = await client.from(table).delete().eq('id', id).select('id');
    if (error) throw new Error('Authorization storage unavailable');
    return Boolean(data?.length);
  }
  private async softRemove(table: string, id: string): Promise<boolean> {
    if (isPostgresDatabaseActive()) return (getDatabaseClient() as PostgresDatabaseClient).softDelete(table, id);
    return Boolean(await this.update(table, id, { deleted_at: new Date().toISOString() }));
  }
  private async all<T>(table: string, filter?: (row: T) => boolean): Promise<T[]> {
    const rows = this.cloud ? await this.rows<T>(table) : this.mem.findAll(table) as T[];
    return filter ? rows.filter(filter) : rows;
  }
  private async byId<T>(table: string, id: string): Promise<T | null> {
    if (this.cloud) return (await this.rows<T>(table, 'id', id))[0] || null;
    return this.mem.findById(table, id) as T | null;
  }
  private async put<T>(table: string, row: Record<string, unknown>): Promise<T> {
    return this.cloud ? this.insert<T>(table, row) : this.mem.insert(table, row) as T;
  }
  private async patch<T>(table: string, id: string, changes: Record<string, unknown>): Promise<T | null> {
    return this.cloud ? this.update<T>(table, id, changes) : this.mem.update(table, id, changes) as T | null;
  }
  private async drop(table: string, id: string): Promise<boolean> {
    return this.cloud ? this.remove(table, id) : this.mem.delete(table, id);
  }


  /** Scope evidence must use the same cloud adapter as authorization, never fixture fallback. */
  async getScopedRecord(table: 'fee_structures' | 'student_fee_demands' | 'fee_payments' | 'fee_receipts' | 'timetable_master' | 'exam_master' | 'exam_structures' | 'exam_schedules' | 'communications' | 'classes' | 'sections' | 'subjects' | 'academic_sessions' | 'fee_heads' | 'users', id: string, schoolId: string): Promise<any | null> {
    const row = await this.byId<any>(table, id);
    return row && row.school_id === schoolId && !row.deleted_at ? row : null;
  }
  async getScopeLocations(schoolId: string): Promise<any[]> {
    return this.all<any>('locations', row => row.school_id === schoolId && !row.deleted_at && row.is_active !== false);
  }
  async getAssignedTeachingScope(userId: string, schoolId: string): Promise<any[]> {
    return this.all<any>('teacher_subject_assignments', row => row.school_id === schoolId && row.teacher_user_id === userId && !row.deleted_at && row.status === 'ACTIVE');
  }
  async hasAcceptedStudent(userId: string, schoolId: string): Promise<boolean> {
    const rows = this.cloud
      ? await this.rows<any>('admission_applications', 'converted_student_id', userId)
      : this.mem.findAll('admission_applications', (row: any) => row.converted_student_id === userId);
    return rows.some((row: any) => row.school_id === schoolId && row.status === 'ADMITTED' && !row.deleted_at);
  }

  // ----------------------------------------------------------------------
  // User Types (Dynamic Categorization, not authorization)
  // ----------------------------------------------------------------------
  async getUserTypes(schoolId?: string | null): Promise<UserType[]> {
    return await this.all('user_types', (row: UserType) => {
      if (!row.is_active) return false;
      // System user types (school_id is null) are visible to all
      if (row.school_id === null) return true;
      // School-specific user types
      return row.school_id === schoolId;
    });
  }

  async getUserTypeById(id: string): Promise<UserType | null> {
    return (await this.byId('user_types', id) as UserType) || null;
  }

  async getUserTypeByCode(code: string, schoolId?: string | null): Promise<UserType | null> {
    const list = await this.all('user_types', (row: UserType) => {
      if (row.code.toUpperCase() !== code.toUpperCase()) return false;
      return row.school_id === null || row.school_id === schoolId;
    });
    return list[0] || null;
  }

  async createUserType(data: Omit<UserType, 'id' | 'created_at' | 'updated_at'>): Promise<UserType> {
    return await this.put('user_types', data) as UserType;
  }

  // ----------------------------------------------------------------------
  // Numeric User Type Master (Stable Classification for Module Population)
  // ----------------------------------------------------------------------
  async getUserTypeMasterList(): Promise<UserTypeMaster[]> {
    return await this.all('user_type_master', (row: UserTypeMaster) => row.is_active);
  }

  async getUserTypeMasterById(id: number): Promise<UserTypeMaster | null> {
    const found = await this.all('user_type_master', (row: UserTypeMaster) => row.id === id);
    return found[0] || null;
  }

  async getUserTypeMasterByCode(code: string): Promise<UserTypeMaster | null> {
    const found = await this.all('user_type_master',
      (row: UserTypeMaster) => row.type_code.toUpperCase() === code.toUpperCase()
    );
    return found[0] || null;
  }

  async getUsersByUserType(schoolId: string, numericTypeId: number): Promise<User[]> {
    // 1: STUDENT, 2: STAFF, 3: PARENT, 4: OTHER
    const allUserTypes = await this.getUserTypes(schoolId);
    let targetTypeCodes: string[] = [];

    if (numericTypeId === 1) {
      targetTypeCodes = ['STUDENT'];
    } else if (numericTypeId === 2) {
      targetTypeCodes = ['STAFF', 'TEACHER', 'ADMIN', 'DIRECTOR', 'SUPER_ADMIN'];
    } else if (numericTypeId === 3) {
      targetTypeCodes = ['PARENT'];
    } else {
      targetTypeCodes = ['OTHER'];
    }

    const matchedTypeIds = new Set(
      allUserTypes
        .filter(ut => targetTypeCodes.includes(ut.code.toUpperCase()) || ut.numeric_id === numericTypeId)
        .map(ut => ut.id)
    );

    return await this.all('users', (u: User) => {
      if (u.school_id !== schoolId) return false;
      if (u.status !== 'ACTIVE') return false;
      if (u.deleted_at) return false;
      return matchedTypeIds.has(u.user_type_id);
    });
  }

  // ----------------------------------------------------------------------
  // Data Scopes
  // ----------------------------------------------------------------------
  async getDataScopes(): Promise<DataScope[]> {
    return (await this.all<DataScope>('data_scopes')).sort((a: DataScope, b: DataScope) => b.hierarchy_level - a.hierarchy_level);
  }

  async getDataScopeByCode(code: string): Promise<DataScope | null> {
    const list = await this.all('data_scopes', (row: DataScope) => row.code === code);
    return list[0] || null;
  }

  async getDataScopeById(id: string): Promise<DataScope | null> {
    return (await this.byId('data_scopes', id) as DataScope) || null;
  }

  // ----------------------------------------------------------------------
  // Permissions
  // ----------------------------------------------------------------------
  async getPermissions(): Promise<Permission[]> {
    return await this.all('permissions');
  }

  async getPermissionByCode(code: string): Promise<Permission | null> {
    const list = await this.all('permissions', (row: Permission) => row.code === code);
    return list[0] || null;
  }

  // ----------------------------------------------------------------------
  // Roles
  // ----------------------------------------------------------------------
  async getRoles(schoolId?: string | null): Promise<Role[]> {
    return await this.all('roles', (row: Role) => {
      if (row.deleted_at) return false;
      if (row.school_id === null) return true; // System template roles
      return row.school_id === schoolId;
    });
  }

  async getRoleById(id: string, schoolId?: string | null): Promise<Role | null> {
    const role = await this.byId('roles', id) as Role | null;
    if (!role || role.deleted_at) return null;
    if (role.school_id !== null && schoolId && role.school_id !== schoolId) return null;
    return role;
  }

  async getRoleByCode(code: string, schoolId?: string | null): Promise<Role | null> {
    const list = await this.all('roles', (row: Role) => {
      if (row.deleted_at) return false;
      if (row.code.toUpperCase() !== code.toUpperCase()) return false;
      return row.school_id === null || row.school_id === schoolId;
    });
    return list[0] || null;
  }

  async createRole(data: Omit<Role, 'id' | 'created_at' | 'updated_at'>): Promise<Role> {
    return await this.put('roles', data) as Role;
  }

  async createRoleWithGrantsAtomic(
    schoolId: string | null,
    actorId: string,
    data: { code: string; name: string; description?: string },
    grants: Array<{ permissionId: string; dataScopeId: string }>
  ): Promise<Role | null> {
    if (isPostgresDatabaseActive()) {
      const row = await (getDatabaseClient() as PostgresDatabaseClient).queryOne<{ role: Role }>(
        'SELECT role_create_with_grants_atomic($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::jsonb) AS role',
        [schoolId, actorId, data.code, data.name, data.description ?? null, JSON.stringify(grants)]
      );
      if (!row?.role) throw new Error('Role creation failed');
      return row.role;
    }
    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Authorization storage unavailable');
      const { data: role, error } = await client.rpc('role_create_with_grants_atomic', {
        p_school_id: schoolId, p_actor_id: actorId, p_code: data.code, p_name: data.name,
        p_description: data.description ?? null, p_grants: grants,
      });
      if (error || !role) throw new Error(`Role creation failed: ${error?.message || 'no row returned'}`);
      return role as Role;
    }
    return null;
  }

  async updateRole(id: string, updates: Partial<Role>): Promise<Role | null> {
    return await this.patch('roles', id, updates) as Role | null;
  }

  async deleteRole(id: string): Promise<boolean> {
    return this.cloud ? this.softRemove('roles', id) : this.mem.softDelete('roles', id);
  }

  // ----------------------------------------------------------------------
  // Role Permissions
  // ----------------------------------------------------------------------
  async getRolePermissions(roleId: string): Promise<Array<RolePermission & { permission: Permission; scope: DataScope }>> {
    const mappings = await this.all('role_permissions', (row: RolePermission) => row.role_id === roleId);
    const result: Array<RolePermission & { permission: Permission; scope: DataScope }> = [];
    for (const m of mappings) {
      const p = await this.byId('permissions', m.permission_id) as Permission | null;
      const s = await this.byId('data_scopes', m.data_scope_id) as DataScope | null;
      if (p && s) {
        result.push({
          ...m,
          permission: p,
          scope: s,
        });
      }
    }
    return result;
  }

  async assignPermissionToRole(
    roleId: string,
    permissionId: string,
    dataScopeId: string,
    schoolId?: string | null
  ): Promise<RolePermission> {
    const targetRole = await this.getRoleById(roleId);
    const targetScope = await this.getDataScopeById(dataScopeId);
    if (!targetRole || !targetScope || (targetRole.school_id && targetScope.code === 'ALL_SCHOOLS')) {
      throw new Error('Cross-tenant role permission scope denied');
    }
    // Check if already mapped
    const existing = await this.all('role_permissions',
      (row: RolePermission) => row.role_id === roleId && row.permission_id === permissionId
    );
    if (existing.length > 0) {
      return await this.patch('role_permissions', existing[0].id, {
        data_scope_id: dataScopeId,
        school_id: schoolId,
      }) as RolePermission;
    }
    return await this.put('role_permissions', {
      role_id: roleId,
      permission_id: permissionId,
      data_scope_id: dataScopeId,
      school_id: schoolId,
    }) as RolePermission;
  }

  async revokePermissionFromRole(roleId: string, permissionId: string): Promise<boolean> {
    const existing = await this.all('role_permissions',
      (row: RolePermission) => row.role_id === roleId && row.permission_id === permissionId
    );
    if (existing.length > 0) {
      return await this.drop('role_permissions', existing[0].id);
    }
    return false;
  }

  // ----------------------------------------------------------------------
  // User Roles (Multi-Role Support)
  // ----------------------------------------------------------------------
  async getUserRoles(userId: string): Promise<Role[]> {
    const userRoleRows = await this.all('user_roles', (row: UserRole) => row.user_id === userId);
    const user = await this.byId<User>('users', userId);
    if (!user) return [];
    const roles: Role[] = [];
    for (const ur of userRoleRows) {
      const r = await this.getRoleById(ur.role_id);
      if (r && r.is_active && !r.deleted_at && !(user.school_id && r.school_id === null && r.code === 'SUPER_ADMIN')
        && (r.school_id === null || r.school_id === user.school_id) && (ur.school_id == null || ur.school_id === user.school_id)) {
        roles.push(r);
      }
    }
    return roles;
  }

  async assignRoleToUser(
    userId: string,
    roleId: string,
    schoolId?: string | null,
    assignedBy?: string
  ): Promise<UserRole> {
    const targetUser = await this.byId<User>('users', userId);
    const targetRole = await this.byId<Role>('roles', roleId);
    if (!targetUser || !targetRole || targetUser.school_id !== (schoolId ?? null) || (targetRole.school_id && targetRole.school_id !== schoolId)) throw new Error('Cross-tenant role assignment denied');
    if (targetUser.school_id && (targetRole.code === 'SUPER_ADMIN' && targetRole.school_id === null ||
      (await this.getRolePermissions(roleId)).some(item => item.scope.code === 'ALL_SCHOOLS'))) {
      throw new Error('Platform-wide role cannot be assigned to a school account');
    }
    const existing = await this.all('user_roles',
      (row: UserRole) => row.user_id === userId && row.role_id === roleId
    );
    if (existing.length > 0) return existing[0] as UserRole;
    return await this.put('user_roles', {
      user_id: userId,
      role_id: roleId,
      school_id: schoolId,
      assigned_by: assignedBy,
      assigned_at: new Date().toISOString(),
    }) as UserRole;
  }

  async removeRoleFromUser(userId: string, roleId: string): Promise<boolean> {
    const existing = await this.all('user_roles',
      (row: UserRole) => row.user_id === userId && row.role_id === roleId
    );
    if (existing.length > 0) {
      return await this.drop('user_roles', existing[0].id);
    }
    return false;
  }

  // ----------------------------------------------------------------------
  // User Location Access (Multi-Branch Support)
  // ----------------------------------------------------------------------
  async getUserLocationAccess(userId: string): Promise<UserLocationAccess[]> {
    const user = await this.byId<User>('users', userId);
    if (!user) return [];
    const locations = await this.all<{ id: string; school_id: string }>('locations');
    return await this.all('user_location_access', (row: UserLocationAccess) => row.user_id === userId && row.school_id === user.school_id && locations.some(location => location.id === row.location_id && location.school_id === user.school_id));
  }

  async assignLocationToUser(
    userId: string,
    locationId: string,
    schoolId: string,
    isPrimary = false,
    assignedBy?: string
  ): Promise<UserLocationAccess> {
    const targetUser = await this.byId<User>('users', userId);
    const targetLocation = await this.byId<{ school_id: string }>('locations', locationId);
    if (!targetUser || !targetLocation || targetUser.school_id !== schoolId || targetLocation.school_id !== schoolId) throw new Error('Cross-tenant branch assignment denied');
    const existing = await this.all('user_location_access',
      (row: UserLocationAccess) => row.user_id === userId && row.location_id === locationId
    );
    if (existing.length > 0) {
      return await this.patch('user_location_access', existing[0].id, {
        is_primary: isPrimary,
      }) as UserLocationAccess;
    }
    return await this.put('user_location_access', {
      user_id: userId,
      location_id: locationId,
      school_id: schoolId,
      is_primary: isPrimary,
      assigned_by: assignedBy,
      assigned_at: new Date().toISOString(),
    }) as UserLocationAccess;
  }

  async clearRolePermissions(roleId: string): Promise<void> {
    const existing = await this.all('role_permissions',
      (row: RolePermission) => row.role_id === roleId
    );
    for (const item of existing) {
      await this.drop('role_permissions', item.id);
    }
  }

  async replaceRolePermissionsAtomic(
    roleId: string,
    actorId: string,
    grants: Array<{ permissionId: string; dataScopeId: string }>
  ): Promise<boolean> {
    if (isPostgresDatabaseActive()) {
      await (getDatabaseClient() as PostgresDatabaseClient).queryOne(
        'SELECT role_permissions_replace_atomic($1::uuid,$2::uuid,$3::jsonb) AS count',
        [roleId, actorId, JSON.stringify(grants)]
      );
      return true;
    }
    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Authorization storage unavailable');
      const { error } = await client.rpc('role_permissions_replace_atomic', {
        p_role_id: roleId, p_actor_id: actorId, p_grants: grants,
      });
      if (error) throw new Error(`Role permission replacement failed: ${error.message}`);
      return true;
    }
    return false;
  }

  async clearUserRoles(userId: string): Promise<void> {
    const existing = await this.all('user_roles', (row: UserRole) => row.user_id === userId);
    for (const item of existing) {
      await this.drop('user_roles', item.id);
    }
  }

  async replaceUserRolesAtomic(userId: string, schoolId: string, actorId: string, roleIds: string[]): Promise<boolean> {
    if (isPostgresDatabaseActive()) {
      await (getDatabaseClient() as PostgresDatabaseClient).queryOne(
        'SELECT user_roles_replace_atomic($1::uuid,$2::uuid,$3::uuid,$4::jsonb) AS count',
        [userId, schoolId, actorId, JSON.stringify(roleIds)]
      );
      return true;
    }
    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Authorization storage unavailable');
      const { error } = await client.rpc('user_roles_replace_atomic', {
        p_user_id: userId, p_school_id: schoolId, p_actor_id: actorId, p_role_ids: roleIds,
      });
      if (error) throw new Error(`User role replacement failed: ${error.message}`);
      return true;
    }
    return false;
  }

  async clearUserLocationAccess(userId: string): Promise<void> {
    const existing = await this.all('user_location_access', (row: UserLocationAccess) => row.user_id === userId);
    for (const item of existing) {
      await this.drop('user_location_access', item.id);
    }
  }

  async replaceUserLocationAccessAtomic(userId: string, schoolId: string, actorId: string, locationIds: string[]): Promise<boolean> {
    if (isPostgresDatabaseActive()) {
      await (getDatabaseClient() as PostgresDatabaseClient).queryOne(
        'SELECT user_location_access_replace_atomic($1::uuid,$2::uuid,$3::uuid,$4::jsonb) AS count',
        [userId, schoolId, actorId, JSON.stringify(locationIds)]
      );
      return true;
    }
    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Authorization storage unavailable');
      const { error } = await client.rpc('user_location_access_replace_atomic', {
        p_user_id: userId, p_school_id: schoolId, p_actor_id: actorId, p_location_ids: locationIds,
      });
      if (error) throw new Error(`User location replacement failed: ${error.message}`);
      return true;
    }
    return false;
  }

  async removeLocationFromUser(userId: string, locationId: string): Promise<boolean> {
    const existing = await this.all('user_location_access',
      (row: UserLocationAccess) => row.user_id === userId && row.location_id === locationId
    );
    if (existing.length > 0) {
      return await this.drop('user_location_access', existing[0].id);
    }
    return false;
  }

  async getUserClassAccess(userId: string) {
    const user = await this.byId<User>('users', userId);
    if (!user) return [];
    return this.all<{ user_id: string; school_id: string; class_id: string }>('user_class_access', row => row.user_id === userId && row.school_id === user.school_id);
  }

  async getUserSectionAccess(userId: string) {
    const user = await this.byId<User>('users', userId);
    if (!user) return [];
    return this.all<{ user_id: string; school_id: string; section_id: string }>('user_section_access', row => row.user_id === userId && row.school_id === user.school_id);
  }

  async assignClassToUser(userId: string, classId: string, schoolId: string) {
    const user = await this.byId<User>('users', userId);
    if (!user || user.school_id !== schoolId) throw new Error('Cross-tenant class assignment denied');
    return this.put('user_class_access', { user_id: userId, class_id: classId, school_id: schoolId });
  }

  async assignSectionToUser(userId: string, sectionId: string, schoolId: string) {
    const user = await this.byId<User>('users', userId);
    if (!user || user.school_id !== schoolId) throw new Error('Cross-tenant section assignment denied');
    return this.put('user_section_access', { user_id: userId, section_id: sectionId, school_id: schoolId });
  }

  // ----------------------------------------------------------------------
  // Dynamic Effective Permissions & Scopes Engine
  // Calculates aggregated permissions across all user roles
  // ----------------------------------------------------------------------
  async getUserEffectivePermissions(userId: string): Promise<EffectivePermission[]> {
    const roles = await this.getUserRoles(userId);
    const user = await this.byId<User>('users', userId);
    const permMap = new Map<string, EffectivePermission>();

    for (const role of roles) {
      const rolePerms = await this.getRolePermissions(role.id);
      for (const rp of rolePerms) {
        if (user?.school_id && rp.scope.code === 'ALL_SCHOOLS') continue;
        const existing = permMap.get(rp.permission.code);
        // If multiple roles grant the same permission, elevate to the broadest scope (highest hierarchy level)
        if (!existing || rp.scope.hierarchy_level > existing.hierarchy_level) {
          permMap.set(rp.permission.code, {
            code: rp.permission.code,
            module: rp.permission.module,
            action: rp.permission.action,
            scope_code: rp.scope.code,
            hierarchy_level: rp.scope.hierarchy_level,
          });
        }
      }
    }

    return Array.from(permMap.values());
  }
}

export const accessControlRepository = new AccessControlRepository();
