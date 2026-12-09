import { getDatabaseClient, getMemoryDbClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';
import { schoolRepository } from '../repositories/school.repository.js';
import { auditRepository } from '../repositories/audit.repository.js';
import { UserContext } from '../types/index.js';

type SubscriptionInput = {
  plan_code: string;
  status: 'UNSPECIFIED' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  starts_on: string | null;
  ends_on: string | null;
  expected_status: string;
  confirm_school_code: string;
  reason: string;
};

function requirePlatformAdmin(context: UserContext): void {
  if (!context.is_super_admin) {
    throw new Error('Only global platform Super Admin can manage subscriptions');
  }
}

function postgres(): PostgresDatabaseClient | null {
  const db = getDatabaseClient();
  return isPostgresDatabaseActive() && db instanceof PostgresDatabaseClient ? db : null;
}

export class SaasService {
  private mem = getMemoryDbClient();

  async listPlans(context: UserContext) {
    requirePlatformAdmin(context);
    const pg = postgres();
    if (pg) return (await pg.query<any>('SELECT * FROM subscription_plans ORDER BY code')).rows;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.from('subscription_plans').select('*').order('code');
      if (error) throw new Error(error.message);
      return data || [];
    }
    const plans = this.mem.findAll('subscription_plans');
    return plans.length ? plans : ['Basic', 'Pro', 'Enterprise'].map(code => ({ code, name: code, feature_defaults: {}, limits: {}, is_active: true }));
  }

  async updatePlan(code: string, data: { feature_defaults: Record<string, boolean>; limits: Record<string, number | null>; is_active: boolean }, context: UserContext) {
    requirePlatformAdmin(context);
    const old = (await this.listPlans(context)).find((plan: any) => plan.code === code);
    if (!old) throw new Error('Plan not found');
    const pg = postgres();
    let updated: any;
    if (pg) {
      updated = (await pg.queryOne<{ data: any }>('SELECT saas_set_plan($1::uuid, $2::varchar, $3::jsonb, $4::jsonb, $5::boolean) AS data', [context.user_id, code, JSON.stringify(data.feature_defaults), JSON.stringify(data.limits), data.is_active]))?.data;
    } else if (isSupabaseDatabaseActive()) {
      const result = await getSupabaseClient()!.rpc('saas_set_plan', { p_actor_user_id: context.user_id, p_code: code, p_feature_defaults: data.feature_defaults, p_limits: data.limits, p_is_active: data.is_active });
      if (result.error) throw new Error(result.error.message);
      updated = result.data;
    } else {
      const existing = this.mem.findAll('subscription_plans', (row: any) => row.code === code)[0];
      updated = existing ? this.mem.update('subscription_plans', existing.id, { ...data }) : this.mem.insert('subscription_plans', { code, name: code, ...data });
    }
    if (!pg && !isSupabaseDatabaseActive()) await auditRepository.log({ school_id: null, user_id: context.user_id, action: 'UPDATE_PLAN', module: 'SAAS', entity_name: 'subscription_plan', record_id: code, old_values: old, new_values: updated });
    return updated;
  }

  async listTenants(context: UserContext, limit = 100, offset = 0, search = '', status = 'ALL') {
    requirePlatformAdmin(context);
    const pg = postgres();
    if (pg) return (await pg.queryOne<{ data: any[] }>('SELECT saas_tenant_overview($1, $2, $3, $4::varchar) AS data', [limit, offset, search, status]))?.data || [];
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.rpc('saas_tenant_overview', { p_limit: limit, p_offset: offset, p_search: search, p_status: status });
      if (error) throw new Error(error.message);
      return data || [];
    }
    const schools = await schoolRepository.findAll();
    return schools.filter(s => (status === 'ALL' || (status === 'INACTIVE' ? s.status !== 'ACTIVE' : s.status === status)) && [s.school_name, s.school_code, s.legal_name, s.city].some(value => value?.toLowerCase().includes(search.toLowerCase()))).slice(offset, offset + limit).map(s => {
      const sub = this.mem.findAll('school_subscriptions', (r: any) => r.school_id === s.id)[0];
      const branches = this.mem.findAll('locations', (r: any) => r.school_id === s.id && !r.deleted_at);
      const users = this.mem.findAll('users', (r: any) => r.school_id === s.id && !r.deleted_at);
      const students = this.mem.findAll('student_profiles', (r: any) => r.school_id === s.id);
      return { ...s, package_plan: sub?.plan_code || 'UNASSIGNED', subscription_status: sub?.status || 'UNSPECIFIED', starts_on: sub?.starts_on || null, ends_on: sub?.ends_on || null, branch_count: branches.length, user_count: users.length, active_students: students.length, module_features: Object.fromEntries(this.mem.findAll('school_features', (r: any) => r.school_id === s.id).map((r: any) => [r.feature_key, r.is_enabled])) };
    });
  }

  async platformMetrics(context: UserContext) {
    requirePlatformAdmin(context);
    const pg = postgres();
    if (pg) return (await pg.queryOne<{ data: any }>('SELECT saas_platform_metrics() AS data'))?.data;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.rpc('saas_platform_metrics');
      if (error) throw new Error(error.message);
      return data;
    }
    const schools = await schoolRepository.findAll();
    const subscriptions = this.mem.findAll('school_subscriptions');
    const users = this.mem.findAll('users', (r: any) => !!r.school_id && !r.deleted_at);
    const students = this.mem.findAll('student_profiles');
    const statuses: Record<string, number> = {};
    const plans: Record<string, number> = {};
    for (const sub of subscriptions) { statuses[sub.status] = (statuses[sub.status] || 0) + 1; plans[sub.plan_code] = (plans[sub.plan_code] || 0) + 1; }
    const today = new Date();
    const soon = new Date(today.getTime() + 30 * 86400000);
    return { tenant_count: schools.length, active_schools: schools.filter(s => s.status === 'ACTIVE').length, branch_count: this.mem.findAll('locations', (r: any) => !r.deleted_at).length, user_count: users.length, student_count: students.length, expiring_30d: subscriptions.filter((s: any) => s.status === 'ACTIVE' && s.ends_on && new Date(s.ends_on) >= today && new Date(s.ends_on) <= soon).length, subscription_statuses: statuses, plan_distribution: plans, recent_actions: this.mem.findAll('audit_logs', (r: any) => r.module === 'SAAS').sort((a: any, b: any) => b.created_at.localeCompare(a.created_at)).slice(0, 10) };
  }

  async getSubscription(schoolId: string, context: UserContext) {
    requirePlatformAdmin(context);
    const school = await schoolRepository.findById(schoolId);
    if (!school) throw new Error('School not found');
    const pg = postgres();
    let subscription: any = null;
    let history: any[] = [];
    if (pg) {
      subscription = await pg.queryOne('SELECT * FROM school_subscriptions WHERE school_id = $1', [schoolId]);
      history = (await pg.query('SELECT * FROM subscription_history WHERE school_id = $1 ORDER BY created_at DESC LIMIT 25', [schoolId])).rows;
    } else if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient()!;
      const [sub, events] = await Promise.all([client.from('school_subscriptions').select('*').eq('school_id', schoolId).maybeSingle(), client.from('subscription_history').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(25)]);
      if (sub.error || events.error) throw new Error(sub.error?.message || events.error?.message);
      subscription = sub.data; history = events.data || [];
    } else {
      subscription = this.mem.findAll('school_subscriptions', (r: any) => r.school_id === schoolId)[0] || null;
      history = this.mem.findAll('subscription_history', (r: any) => r.school_id === schoolId).sort((a: any, b: any) => b.created_at.localeCompare(a.created_at)).slice(0, 25);
    }
    return { school, subscription, history };
  }

  async previewSubscription(schoolId: string, input: SubscriptionInput, context: UserContext) {
    const current = await this.getSubscription(schoolId, context);
    const plans = await this.listPlans(context);
    if (!plans.some((p: any) => p.code === input.plan_code && p.is_active)) throw new Error('Plan unavailable');
    if (input.ends_on && input.starts_on && input.ends_on < input.starts_on) throw new Error('End date must follow start date');
    return { school: { id: current.school.id, school_code: current.school.school_code, school_name: current.school.school_name }, before: current.subscription, after: { plan_code: input.plan_code, status: input.status, starts_on: input.starts_on, ends_on: input.ends_on }, access_effect: 'NONE: subscription status is not connected to authentication or tenant suspension' };
  }

  async updateSubscription(schoolId: string, input: SubscriptionInput, context: UserContext) {
    const preview = await this.previewSubscription(schoolId, input, context);
    if (input.confirm_school_code !== preview.school.school_code) throw new Error('Confirm school code does not match');
    if ((preview.before?.status || 'UNSPECIFIED') !== input.expected_status) throw new Error('Subscription changed; refresh preview');
    if (input.reason.trim().length < 5) throw new Error('Reason must be at least five characters');
    const pg = postgres();
    if (pg) return (await pg.queryOne<{ data: any }>('SELECT saas_set_subscription($1::uuid, $2::uuid, $3::varchar, $4::varchar, $5::date, $6::date, $7::varchar, $8::text) AS data', [schoolId, context.user_id, input.plan_code, input.status, input.starts_on, input.ends_on, input.expected_status, input.reason]))?.data;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.rpc('saas_set_subscription', { p_school_id: schoolId, p_actor_user_id: context.user_id, p_plan_code: input.plan_code, p_status: input.status, p_starts_on: input.starts_on, p_ends_on: input.ends_on, p_expected_status: input.expected_status, p_reason: input.reason });
      if (error) throw new Error(error.message);
      return data;
    }
    const existing = this.mem.findAll('school_subscriptions', (r: any) => r.school_id === schoolId)[0];
    const data = { school_id: schoolId, plan_code: input.plan_code, status: input.status, starts_on: input.starts_on, ends_on: input.ends_on, updated_at: new Date().toISOString() };
    const updated = existing ? this.mem.update('school_subscriptions', existing.id, data) : this.mem.insert('school_subscriptions', data);
    this.mem.insert('subscription_history', { school_id: schoolId, actor_user_id: context.user_id, old_values: existing || null, new_values: updated, reason: input.reason, created_at: new Date().toISOString() });
    return updated;
  }

  async previewActivation(schoolId: string, context: UserContext) {
    requirePlatformAdmin(context);
    const school = await schoolRepository.findById(schoolId);
    if (!school) throw new Error('School not found');
    return { school: { id: school.id, school_code: school.school_code, school_name: school.school_name }, before: school.status, after: 'ACTIVE', recovery: 'Status sebelumnya dicatat pada audit log; Super Admin dapat meninjau perubahan sebelum tindakan berikutnya.' };
  }

  async activateSchool(schoolId: string, input: { expected_status: string; confirm_school_code: string; reason: string }, context: UserContext) {
    const preview = await this.previewActivation(schoolId, context);
    if (preview.before !== input.expected_status || preview.school.school_code !== input.confirm_school_code || input.reason.trim().length < 5) throw new Error('School changed or confirmation invalid');
    const pg = postgres();
    if (pg) return (await pg.queryOne<{ data: any }>('SELECT saas_activate_school($1::uuid, $2::uuid, $3::varchar, $4::varchar, $5::text) AS data', [schoolId, context.user_id, input.expected_status, input.confirm_school_code, input.reason]))?.data;
    if (isSupabaseDatabaseActive()) {
      const { data, error } = await getSupabaseClient()!.rpc('saas_activate_school', { p_school_id: schoolId, p_actor_user_id: context.user_id, p_expected_status: input.expected_status, p_confirm_school_code: input.confirm_school_code, p_reason: input.reason });
      if (error) throw new Error(error.message);
      return data;
    }
    const updated = await schoolRepository.update(schoolId, { status: 'ACTIVE' });
    await auditRepository.log({ school_id: schoolId, user_id: context.user_id, action: 'ACTIVATE', module: 'SAAS', entity_name: 'school', record_id: schoolId, old_values: { status: preview.before, reason: input.reason }, new_values: { status: 'ACTIVE' } });
    return updated;
  }
}

export const saasService = new SaasService();
