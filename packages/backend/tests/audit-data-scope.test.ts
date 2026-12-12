import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { auditRepository } from '../src/repositories/audit.repository.js';
import { auditService } from '../src/services/audit.service.js';
import type { UserContext } from '../src/types/index.js';

test('audit listing applies tenant and effective location scope to every adapter', async () => {
  createApp();
  const school = randomUUID(), foreignSchool = randomUUID();
  const branch = randomUUID(), otherBranch = randomUUID(), foreignBranch = randomUUID();
  const module = `AUDIT_SCOPE_${randomUUID()}`;
  const add = (school_id: string, location_id: string) => auditRepository.log({
    school_id, location_id, user_id: null, action: 'CREATE', module,
    entity_name: 'fictional_scope_event', record_id: randomUUID(),
    old_values: null, new_values: null, ip_address: null, user_agent: null,
  });
  await add(school, branch);
  await add(school, otherBranch);
  await add(foreignSchool, foreignBranch);
  const context = (scope_code: string, permitted: string[], active = branch): UserContext => ({
    user_id: randomUUID(), school_id: school, username: 'scope-test', email: 'scope@example.test',
    user_type_code: 'BRANCH_ADMIN', is_super_admin: false, roles: [],
    permissions: [{ code: 'audit.view', action: 'READ', scope_code, hierarchy_level: 1 }],
    permitted_location_ids: permitted, active_location_id: active,
  });
  const one = context('ONE_LOCATION', [branch]);
  const oneResult = await auditService.listAuditLogs({ module }, one);
  assert.equal(oneResult.total, 1);
  assert.equal(oneResult.logs[0].location_id, branch);
  await assert.rejects(auditService.listAuditLogs({ module, locationId: otherBranch }, one),
    (error: any) => error.status === 403);
  const selected = context('SELECTED_LOCATIONS', [branch, otherBranch]);
  assert.equal((await auditService.listAuditLogs({ module }, selected)).total, 2);
  const all = context('ALL_LOCATIONS', [branch]);
  assert.equal((await auditService.listAuditLogs({ module }, all)).total, 2);
  assert.equal((await auditService.listAuditLogs({ module }, { ...all, school_id: foreignSchool })).total, 1);
});
