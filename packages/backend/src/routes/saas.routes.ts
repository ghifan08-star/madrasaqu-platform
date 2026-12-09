import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { saasService } from '../services/saas.service.js';

export const saasRouter = Router();
saasRouter.use(authMiddleware);
saasRouter.use((req, res, next) => {
  if (!req.userContext?.is_super_admin) {
    res.status(403).json({ success: false, error: { message: 'Global platform Super Admin required' } });
    return;
  }
  next();
});

const subscriptionSchema = z.object({
  plan_code: z.enum(['Basic', 'Pro', 'Enterprise']),
  status: z.enum(['UNSPECIFIED', 'ACTIVE', 'EXPIRED', 'CANCELLED']),
  starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  expected_status: z.enum(['UNSPECIFIED', 'ACTIVE', 'EXPIRED', 'CANCELLED']),
  confirm_school_code: z.string().min(1),
  reason: z.string().trim().min(5).max(500),
});
const planSchema = z.object({
  feature_defaults: z.record(z.boolean()),
  limits: z.record(z.number().int().nonnegative().nullable()),
  is_active: z.boolean(),
});

function handleError(res: Response, err: any) {
  res.status(err instanceof z.ZodError ? 400 : 409).json({ success: false, error: { message: err.message } });
}

saasRouter.get('/plans', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.listPlans(req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.get('/overview', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.platformMetrics(req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.put('/plans/:code', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.updatePlan(req.params.code as string, planSchema.parse(req.body), req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.get('/tenants', async (req: Request, res: Response) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 100));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const search = z.string().trim().max(80).parse(req.query.search || '');
    const status = z.enum(['ALL', 'ACTIVE', 'INACTIVE']).parse(req.query.status || 'ALL');
    res.json({ success: true, data: await saasService.listTenants(req.userContext!, limit, offset, search, status) });
  } catch (err) { handleError(res, err); }
});
saasRouter.get('/tenants/:id/subscription', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.getSubscription(req.params.id as string, req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.post('/tenants/:id/subscription/preview', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.previewSubscription(req.params.id as string, subscriptionSchema.parse(req.body), req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.put('/tenants/:id/subscription', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.updateSubscription(req.params.id as string, subscriptionSchema.parse(req.body), req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.get('/tenants/:id/activation-preview', async (req: Request, res: Response) => {
  try { res.json({ success: true, data: await saasService.previewActivation(req.params.id as string, req.userContext!) }); }
  catch (err) { handleError(res, err); }
});
saasRouter.put('/tenants/:id/activate', async (req: Request, res: Response) => {
  try {
    const input = z.object({ expected_status: z.enum(['INACTIVE', 'SUSPENDED']), confirm_school_code: z.string(), reason: z.string().trim().min(5) }).parse(req.body);
    res.json({ success: true, data: await saasService.activateSchool(req.params.id as string, input, req.userContext!) });
  } catch (err) { handleError(res, err); }
});
