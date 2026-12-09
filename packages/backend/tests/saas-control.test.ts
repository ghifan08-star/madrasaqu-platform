import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { configService } from '../src/services/config.service.js';

test('global Super Admin owns subscription and entitlement while school roles remain bounded', async () => {
  const app = createApp();
  const global = await authService.login('MAK-ALH-001', 'ghifan.superadmin', 'SuperAdmin@2026!');
  const school = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
  assert.equal(global.context.is_super_admin, true);
  assert.ok(global.context.school_id);
  const schoolId = school.context.school_id!;
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
  const call = (path: string, token: string, method = 'GET', body?: any) => fetch(base + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await call('/saas/tenants', school.token)).status, 403);
    assert.equal((await call('/saas/plans/Basic', school.token, 'PUT', { feature_defaults: {}, limits: {}, is_active: true })).status, 403);
    const tenants = await (await call('/saas/tenants', global.token)).json();
    assert.ok(tenants.data.some((item: any) => item.id === schoolId));
    const input = { plan_code: 'Basic', status: 'ACTIVE', starts_on: '2026-12-09', ends_on: '2027-12-09', expected_status: 'UNSPECIFIED', confirm_school_code: tenants.data.find((item: any) => item.id === schoolId).school_code, reason: 'Local SaaS regression fixture' };
    assert.equal((await call(`/saas/tenants/${schoolId}/subscription/preview`, global.token, 'POST', input)).status, 200);
    assert.notEqual((await call(`/saas/tenants/${schoolId}/subscription`, global.token, 'PUT', { ...input, confirm_school_code: 'WRONG' })).status, 200);
    assert.equal((await call(`/saas/tenants/${schoolId}/subscription`, global.token, 'PUT', input)).status, 200);
    const detail = await (await call(`/saas/tenants/${schoolId}/subscription`, global.token)).json();
    assert.equal(detail.data.subscription.plan_code, 'Basic');
    assert.equal(detail.data.history.length, 1);
    await assert.rejects(configService.updateSchoolFeature(schoolId, 'fees', false, {}, school.context), /global platform Super Admin/);
    await configService.updateSchoolFeature(schoolId, 'fees', false, {}, global.context);
    const denied = await call('/fees/heads', school.token);
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).error.code, 'FEATURE_NOT_ENTITLED');
    await configService.updateSchoolFeature(schoolId, 'fees', true, {}, global.context);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
