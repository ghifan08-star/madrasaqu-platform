import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { configRepository } from '../src/repositories/config.repository.js';

test('specific academic-session PUT is not shadowed by generic settings route', async () => {
  const app = createApp();
  const director = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1/config/settings/academic-session`;
  try {
    const response = await fetch(base, { method: 'PUT', headers: { Authorization: `Bearer ${director.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_month: 7, end_month: 6 }) });
    assert.equal(response.status, 200);
    const body = await response.json() as any;
    assert.equal(body.data.start_month, 7);
    assert.equal(body.data.end_month, 6);
    const readback = await fetch(base, { headers: { Authorization: `Bearer ${director.token}` } });
    assert.equal((await readback.json() as any).data.start_month, 7);
    assert.equal(await configRepository.getSchoolSetting(director.context.school_id!, 'academic-session'), null);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
