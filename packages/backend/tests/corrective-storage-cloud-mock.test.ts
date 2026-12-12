import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { StorageService } from '../src/services/storage.service.js';

function mockCloud(fault?: 'upload' | 'metadata' | 'sign') {
  const objects = new Set<string>();
  const metadata = new Map<string, any>();
  const bucket = {
    upload: async (path: string) => {
      if (fault === 'upload') return { error: { message: 'upload failed' } };
      objects.add(path); return { error: null };
    },
    createSignedUrl: async (path: string) => fault === 'sign'
      ? { data: null, error: { message: 'sign failed' } }
      : { data: { signedUrl: `https://example.invalid/${path}` }, error: null },
    remove: async (paths: string[]) => { for (const path of paths) objects.delete(path); return { data: paths, error: null }; },
  };
  const client = {
    storage: { listBuckets: async () => ({ data: [{ name: 'school-documents' }], error: null }), from: () => bucket },
    from: () => ({
      insert: async (row: any) => {
        if (fault === 'metadata') return { error: { message: 'metadata failed' } };
        metadata.set(row.storage_path, row); return { error: null };
      },
      select: () => {
        const filters: Record<string, string> = {};
        const query: any = { eq: (key: string, value: string) => { filters[key] = value; return query; },
          maybeSingle: async () => {
            const row = metadata.get(filters.storage_path);
            return { data: row && row.school_id === filters.school_id && row.uploaded_by === filters.uploaded_by ? row : null, error: null };
          } };
        return query;
      },
      delete: () => ({ eq: async (_key: string, path: string) => { metadata.delete(path); return { error: null }; } }),
    }),
  };
  return { client, objects, metadata };
}

const makeUpload = (schoolId: string, uploadedBy: string) => ({ schoolId, uploadedBy, fileName: 'fixture.pdf', mimeType: 'application/pdf', base64Data: 'aGVsbG8=' });

test('cloud storage signs only a registered object for its uploader and school', async () => {
  const mock = mockCloud();
  const service = new StorageService(mock.client as any);
  const schoolId = randomUUID(); const uploadedBy = randomUUID();
  const uploaded = await service.uploadFile(makeUpload(schoolId, uploadedBy));
  assert.ok(mock.objects.has(uploaded.storage_path));
  assert.equal(mock.metadata.get(uploaded.storage_path)?.uploaded_by, uploadedBy);
  assert.match(await service.getSignedUrl(schoolId, uploadedBy, uploaded.storage_path), /^https:\/\/example.invalid/);
  await assert.rejects(service.getSignedUrl(schoolId, randomUUID(), uploaded.storage_path), /Akses berkas ditolak/);
  await assert.rejects(service.getSignedUrl(randomUUID(), uploadedBy, uploaded.storage_path), /cross-tenant/);
  await assert.rejects(service.getSignedUrl(schoolId, uploadedBy, `schools/${schoolId}/documents/unknown`), /Akses berkas ditolak/);
});

test('cloud storage delete clears object and ownership metadata', async () => {
  const mock = mockCloud();
  const service = new StorageService(mock.client as any);
  const schoolId = randomUUID(); const uploadedBy = randomUUID();
  const uploaded = await service.uploadFile(makeUpload(schoolId, uploadedBy));
  assert.equal(await service.deleteFile(schoolId, uploaded.storage_path), true);
  assert.equal(mock.objects.has(uploaded.storage_path), false);
  assert.equal(mock.metadata.has(uploaded.storage_path), false);
});

for (const fault of ['upload', 'metadata', 'sign'] as const) {
  test(`cloud storage ${fault} failure cannot report success or leave an owned object`, async () => {
    const mock = mockCloud(fault);
    const service = new StorageService(mock.client as any);
    await assert.rejects(service.uploadFile(makeUpload(randomUUID(), randomUUID())));
    assert.equal(mock.objects.size, 0);
    assert.equal(mock.metadata.size, 0);
  });
}
