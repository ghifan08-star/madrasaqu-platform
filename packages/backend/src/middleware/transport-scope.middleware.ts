import { Request, Response, NextFunction } from 'express';
import { transportRepository } from '../repositories/transport.repository.js';

/** Object checks accompany the existing capability guard; no role-name grants. */
export function transportScope(permissionCode: string | string[], kind: 'vehicle' | 'trip' | 'route' | 'assignment') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const context = req.userContext!;
      if (context.is_super_admin) { next(); return; }
      const codes = Array.isArray(permissionCode) ? permissionCode : [permissionCode];
      const permission = context.permissions.find(p => codes.includes(p.code));
      if (!permission) { res.status(403).json({ success: false }); return; }
      if (['ALL_LOCATIONS', 'ALL_SCHOOLS'].includes(permission.scope_code)) { next(); return; }
      const allowed = permission.scope_code === 'ONE_LOCATION'
        ? [context.active_location_id].filter((id): id is string => Boolean(id))
        : context.permitted_location_ids;
      const id = req.params.id as string | undefined;
      if (id) {
        const record = kind === 'assignment'
          ? { location_id: await transportRepository.findAssignmentLocationById(context.school_id!, id) }
          : kind === 'vehicle'
          ? await transportRepository.findVehicleById(context.school_id!, id)
          : kind === 'route' ? await transportRepository.findRouteById(context.school_id!, id)
            : await transportRepository.findTripById(context.school_id!, id);
        if (!record?.location_id || !allowed.includes(record.location_id)) {
          res.status(403).json({ success: false, error: { code: 'DATA_SCOPE_VIOLATION', message: 'Object outside permitted branches' } });
          return;
        }
      } else if (req.method === 'GET') {
        // This list API accepts one branch. Use the validated active branch if omitted.
        const location = req.query.location_id || req.query.locationId || context.active_location_id;
        if (typeof location !== 'string' || !allowed.includes(location)) {
          res.status(403).json({ success: false, error: { code: 'DATA_SCOPE_VIOLATION', message: 'A permitted branch is required' } });
          return;
        }
        req.query.location_id = location;
      }
      next();
    } catch (error) { next(error); }
  };
}
