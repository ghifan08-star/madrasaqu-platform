import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { StorageService } from '../src/services/storage.service.js';

test('teacher without document management rights cannot upload or sign URLs; private platform setting is filtered', async () => {
  const app = createApp();
  const teacher = await authService.login('DPA-DEL-001', 'vikram.verma', 'password123');
  const director = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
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
    assert.equal((await fetch(base + '/config/platform-catalog', { headers })).status, 403);
    const catalog = await fetch(base + '/config/platform-catalog', { headers: { Authorization: `Bearer ${director.token}` } });
    assert.equal(catalog.status, 200);
    const data = await catalog.json() as any;
    assert.ok(!data.data.settings.some((setting: any) => setting.key === secretKey));
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('storage rejects invalid input and does not report deletion of an absent object as success', async () => {
  const storage = new StorageService();
  const schoolId = randomUUID();
  const uploadedBy = randomUUID();
  await assert.rejects(storage.uploadFile({ schoolId, uploadedBy, fileName: 'empty.pdf', mimeType: 'application/pdf' }), /Berkas wajib/);
  await assert.rejects(storage.uploadFile({ schoolId, uploadedBy, fileName: 'bad.pdf', mimeType: 'text/html', base64Data: 'aGVsbG8=' }), /Jenis berkas/);
  const uploaded = await storage.uploadFile({ schoolId, uploadedBy, fileName: 'ok.pdf', mimeType: 'application/pdf', base64Data: 'aGVsbG8=' });
  await assert.rejects(storage.getSignedUrl(randomUUID(), uploadedBy, uploaded.storage_path), /cross-tenant/);
  await assert.rejects(storage.getSignedUrl(schoolId, uploadedBy, `schools/${schoolId}/../other`), /cross-tenant/);
  await assert.rejects(storage.getSignedUrl(schoolId, randomUUID(), uploaded.storage_path), /Berkas tidak tersedia/);
  assert.equal(await storage.getSignedUrl(schoolId, uploadedBy, uploaded.storage_path), uploaded.storage_path);
  assert.equal(await storage.deleteFile(schoolId, uploaded.storage_path), true);
  assert.equal(await storage.deleteFile(schoolId, uploaded.storage_path), false);
});
