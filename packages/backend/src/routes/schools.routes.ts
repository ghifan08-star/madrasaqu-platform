// ========================================================================
// Schools Routes (Tenant Governance)
// ========================================================================

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { tenantService } from '../services/tenant.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { tenantIsolationMiddleware } from '../middleware/tenant.middleware.js';
import { requirePermission } from '../middleware/authorize.middleware.js';

export const schoolsRouter = Router();

schoolsRouter.use(authMiddleware);
schoolsRouter.use(tenantIsolationMiddleware);

const createSchoolSchema = z.object({
  school_code: z.string().min(2).max(30),
  school_name: z.string().min(2).max(255),
  legal_name: z.string().optional(),
  email: z.string().email(),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().default('Indonesia'),
  timezone: z.string().default('Asia/Jakarta'),
  currency: z.string().default('IDR'),
  currency_symbol: z.string().optional(),
  currency_position: z.enum(['BEFORE', 'AFTER']).default('BEFORE'),
  decimal_places: z.number().int().min(0).max(4).optional(),
  date_format: z.string().default('DD/MM/YYYY'),
  time_format: z.string().default('24h'),
  locale: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).default('ACTIVE'),
});

const currencyDefaults: Record<string, { symbol: string; locale: string; decimals: number }> = {
  IDR: { symbol: 'Rp ', locale: 'id-ID', decimals: 0 },
  INR: { symbol: '₹', locale: 'en-IN', decimals: 2 },
  USD: { symbol: '$', locale: 'en-US', decimals: 2 },
  EUR: { symbol: '€', locale: 'de-DE', decimals: 2 },
};

schoolsRouter.get('/', requirePermission('schools.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const schools = await tenantService.listSchools(req.userContext!);
    res.json({ success: true, data: schools });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

schoolsRouter.get('/:id', requirePermission('schools.view'), async (req: Request, res: Response): Promise<void> => {
  try {
    const school = await tenantService.getSchoolById(req.params.id as string, req.userContext!);
    if (!school) {
      res.status(404).json({ success: false, error: { message: 'School not found' } });
      return;
    }
    res.json({ success: true, data: school });
  } catch (err: any) {
    res.status(403).json({ success: false, error: { message: err.message } });
  }
});

schoolsRouter.post('/', requirePermission('schools.manage'), async (req: Request, res: Response): Promise<void> => {
  try {
    const validated = createSchoolSchema.parse(req.body);
    const presentation = currencyDefaults[validated.currency] || { symbol: validated.currency, locale: 'id-ID', decimals: 2 };
    const school = await tenantService.createSchool({
      ...validated,
      currency_symbol: validated.currency_symbol ?? presentation.symbol,
      decimal_places: validated.decimal_places ?? presentation.decimals,
      locale: validated.locale ?? presentation.locale,
    }, req.userContext!);
    res.status(201).json({ success: true, data: school });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});

schoolsRouter.put('/:id', requirePermission('schools.manage'), async (req: Request, res: Response): Promise<void> => {
  try {
    if (Object.hasOwn(req.body || {}, 'status')) {
      res.status(400).json({ success: false, error: { message: 'Use the reviewed SaaS activation flow; deactivation awaits platform policy' } });
      return;
    }
    const school = await tenantService.updateSchool(req.params.id as string, req.body, req.userContext!);
    res.json({ success: true, data: school });
  } catch (err: any) {
    res.status(400).json({ success: false, error: { message: err.message } });
  }
});
