import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { getMemoryDbClient } from '../src/db/client.js';

test('teacher without document management rights cannot upload or sign URLs; private platform setting is filtered', async () => {
  const app = createApp();
  const teacher = await authService.login('DPA-DEL-001', 'vikram.verma', 'password123');
  const secretKey = `private_fixture_${randomUUID()}`;
  getMemoryDbClient().insert('platform_settings', { id: randomUUID(), key: secretKey, value: 'private', data_type: 'STRING', is_public: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
  const headers = { Authorization: `Bearer ${teacher.token}`, 'Content-Type': 'application/json' };
  try {
    for (const path of ['/people/upload', '/people/storage/signed-url']) {
      const response = await fetch(base + path, { method: 'POST', headers, body: '{}' });
      assert.equal(response.status, 403, path);
    }
    const catalog = await fetch(base + '/config/platform-catalog', { headers });
    assert.equal(catalog.status, 200);
    const data = await catalog.json() as any;
    assert.ok(!data.data.settings.some((setting: any) => setting.key === secretKey));
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
