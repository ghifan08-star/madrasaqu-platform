import { Request, Response, NextFunction } from 'express';
import { requirePermission } from './authorize.middleware.js';
import { accessControlRepository } from '../repositories/access-control.repository.js';

/** Capability plus authoritative object scope. Never infer authority from a role name. */
export function authorizeFees(code: string) {
  return [requirePermission(code), async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const deny = () => { res.status(403).json({ success: false, error: { code: 'DATA_SCOPE_VIOLATION', message: 'Financial operation outside authorized scope' } }); };
    try {
      const context = req.userContext!;
      const school = context.school_id || String(req.query.schoolId || req.body?.school_id || '');
      if (!school) { deny(); return; }
      const permission = context.permissions.find(p => p.code === code);
      const scope = context.is_super_admin ? 'ALL_LOCATIONS' : permission?.scope_code;
      // Class/own-record finance policies are not inferred from arbitrary object IDs.
      if (!['ALL_LOCATIONS', 'ALL_SCHOOLS', 'ONE_LOCATION', 'SELECTED_LOCATIONS'].includes(scope || '')) { deny(); return; }
      const limited = scope === 'ONE_LOCATION' || scope === 'SELECTED_LOCATIONS';
      const allowed = scope === 'ONE_LOCATION' ? [context.active_location_id].filter(Boolean) : context.permitted_location_ids;
      const locations = await accessControlRepository.getScopeLocations(school);
      const valid = (id: unknown) => typeof id === 'string' && locations.some(l => l.id === id) && (!limited || allowed.includes(id));
      const selectors = [req.query.locationId, req.query.location_id, req.body?.locationId, req.body?.location_id].filter(v => v !== undefined);
      if (selectors.some(v => !valid(v)) || new Set(selectors).size > 1) { deny(); return; }
      const branch = selectors[0] || (limited ? context.active_location_id : undefined);
      if (branch && !valid(branch)) { deny(); return; }
      // Foreign keys are authorization inputs too, including updates moving an object.
      const references = { academic_session_id:'academic_sessions', class_id:'classes', section_id:'sections', fee_head_id:'fee_heads', student_user_id:'users' } as const;
      for (const [key, table] of Object.entries(references)) {
        const id = req.body?.[key];
        if (id !== undefined && id !== null && !await accessControlRepository.getScopedRecord(table, id, school)) { deny(); return; }
      }
      const root = req.path.split('/')[1];
      // Head masters affect all branches; a branch-scoped grant cannot mutate them.
      if (root === 'heads' && req.method !== 'GET' && limited) { deny(); return; }
      // Heads are tenant-wide reference records. Every other list and aggregate is branch filtered.
      if (root !== 'heads' && req.method === 'GET' && !req.params.id) {
        if (limited && !branch) { deny(); return; }
        if (branch) req.query.locationId = String(branch);
      }
      const check = async (kind: string, id: string) => {
        const table = kind === 'structures' ? 'fee_structures' : kind === 'demands' ? 'student_fee_demands' : kind === 'receipts' ? 'fee_receipts' : 'fee_payments';
        const record = await accessControlRepository.getScopedRecord(table, id, school);
        return record && (valid(record.location_id) || (kind === 'structures' && !record.location_id && !limited));
      };
      if (req.params.id && ['structures', 'demands', 'payments', 'receipts'].includes(root)) {
        if (!await check(root, String(req.params.id))) { deny(); return; }
      }
      if (req.body?.payment_id && !await check('payments', req.body.payment_id)) { deny(); return; }
      if (req.query.paymentId && !await check('payments', String(req.query.paymentId))) { deny(); return; }
      if (Array.isArray(req.body?.allocations)) {
        for (const allocation of req.body.allocations) {
          if (!await check('demands', allocation.demand_id)) { deny(); return; }
        }
      }
      if (Array.isArray(req.body?.fee_structure_ids)) {
        for (const id of req.body.fee_structure_ids) {
          if (!await check('structures', id)) { deny(); return; }
        }
      }
      if (req.method === 'POST' && ['structures', 'demands', 'payments'].includes(root)) {
        if (limited && !branch) { deny(); return; }
        if (branch) req.body.location_id = branch;
      }
      next();
    } catch {
      // Missing foreign objects and database failures cannot authorize access.
      deny();
    }
  }];
}
