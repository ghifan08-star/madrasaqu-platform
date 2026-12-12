// ========================================================================
// Audit Service
// Query and Record Immutable Audit Trail
// ========================================================================

import { auditRepository, AuditFilters } from '../repositories/audit.repository.js';
import { UserContext, AuditLog } from '../types/index.js';

export class AuditService {
  async listAuditLogs(
    filters: Omit<AuditFilters, 'schoolId'>,
    userContext: UserContext
  ): Promise<{ logs: AuditLog[]; total: number }> {
    const deny = () => { throw Object.assign(new Error('Audit access outside authorized scope'), { status: 403 }); };
    if (!userContext.is_super_admin && !userContext.school_id) deny();
    const targetSchoolId = userContext.is_super_admin ? undefined : userContext.school_id;
    const { locationIds: _untrustedLocationIds, ...safeFilters } = filters;
    const scope = userContext.permissions.find(permission => permission.code === 'audit.view')?.scope_code;
    let locationIds: string[] | undefined;
    if (!userContext.is_super_admin) {
      if (scope === 'ONE_LOCATION') locationIds = [userContext.active_location_id].filter((id): id is string => Boolean(id));
      else if (scope === 'SELECTED_LOCATIONS') locationIds = [...new Set(userContext.permitted_location_ids)];
      else if (scope !== 'ALL_LOCATIONS' && scope !== 'ALL_SCHOOLS') deny();
      if (locationIds && (!locationIds.length || (filters.locationId && !locationIds.includes(filters.locationId)))) deny();
    }

    return auditRepository.findLogs({
      ...safeFilters,
      schoolId: targetSchoolId,
      locationIds,
    });
  }

  async recordLog(entry: Omit<AuditLog, 'id' | 'created_at'>): Promise<AuditLog> {
    return auditRepository.log(entry);
  }
}

export const auditService = new AuditService();
