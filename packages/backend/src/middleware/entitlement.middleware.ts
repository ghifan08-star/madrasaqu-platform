import { Request, Response, NextFunction } from 'express';
import { configRepository } from '../repositories/config.repository.js';
import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';

export async function isFeatureEntitled(schoolId: string, featureKey: string): Promise<boolean> {
  const override = await configRepository.getSchoolFeature(schoolId, featureKey);
  if (override) return override.is_enabled;
  const db = getDatabaseClient();
  if (isPostgresDatabaseActive() && db instanceof PostgresDatabaseClient) {
    const row = await db.queryOne<{ enabled: string | null }>(
      'SELECT p.feature_defaults ->> $2 AS enabled FROM school_subscriptions s JOIN subscription_plans p ON p.code = s.plan_code WHERE s.school_id = $1',
      [schoolId, featureKey]
    );
    return row?.enabled == null ? true : row.enabled === 'true';
  }
  if (isSupabaseDatabaseActive()) {
    const client = getSupabaseClient()!;
    const { data: subscription, error } = await client.from('school_subscriptions').select('plan_code').eq('school_id', schoolId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!subscription) return true;
    const { data: plan, error: planError } = await client.from('subscription_plans').select('feature_defaults').eq('code', subscription.plan_code).single();
    if (planError) throw new Error(planError.message);
    return plan?.feature_defaults?.[featureKey] !== false;
  }
  const mem = getMemoryDbClient();
  const sub = mem.findAll('school_subscriptions', (r: any) => r.school_id === schoolId)[0];
  const plan = sub && mem.findAll('subscription_plans', (r: any) => r.code === sub.plan_code)[0];
  return plan?.feature_defaults?.[featureKey] !== false;
}

export function requireEntitlement(featureKey: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const context = req.userContext;
    if (!context) { res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }); return; }
    if (context.is_super_admin) { next(); return; }
    if (!context.school_id) { res.status(403).json({ success: false, error: { code: 'TENANT_REQUIRED', message: 'School context required' } }); return; }
    try {
      if (!await isFeatureEntitled(context.school_id, featureKey)) {
        res.status(403).json({ success: false, error: { code: 'FEATURE_NOT_ENTITLED', message: 'Feature is not enabled for this school' } });
        return;
      }
      next();
    } catch {
      res.status(503).json({ success: false, error: { code: 'ENTITLEMENT_UNAVAILABLE', message: 'Feature availability could not be verified' } });
    }
  };
}
