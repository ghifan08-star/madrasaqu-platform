import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { withImportGuard, ImportBusyError, getImportGuardState } from '../src/services/import-guard.js';
import { env } from '../src/config/env.js';

test('withImportGuard serializes work, rejects excess queue with 503, and releases on error without deadlock', async () => {
  const prevConc = env.IMPORT_MAX_CONCURRENT_OPS;
  const prevQueue = env.IMPORT_QUEUE_MAX;
  const prevTimeout = env.IMPORT_QUEUE_TIMEOUT_MS;
  env.IMPORT_MAX_CONCURRENT_OPS = 1;
  env.IMPORT_QUEUE_MAX = 1;
  env.IMPORT_QUEUE_TIMEOUT_MS = 2000;

  try {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });

    const p1 = withImportGuard(async () => {
      await firstGate;
      throw new Error('simulated failure');
    });

    // Wait a tick so p1 holds the active slot
    await new Promise(r => setTimeout(r, 10));
    assert.equal(getImportGuardState().activeCount, 1);

    // p2 enters the queue (queue max = 1)
    const p2 = withImportGuard(async () => 'second-ok');
    await new Promise(r => setTimeout(r, 10));
    assert.equal(getImportGuardState().queuedCount, 1);

    // p3 exceeds queue max -> immediate ImportBusyError (503)
    await assert.rejects(() => withImportGuard(async () => 'third'), (err: any) => {
      assert.ok(err instanceof ImportBusyError);
      assert.equal(err.status, 503);
      return true;
    });

    // Release p1 which throws -> slot must still be released for p2!
    releaseFirst();
    await assert.rejects(() => p1, /simulated failure/);
    assert.equal(await p2, 'second-ok');
    assert.deepEqual(getImportGuardState(), { activeCount: 0, queuedCount: 0 });
  } finally {
    env.IMPORT_MAX_CONCURRENT_OPS = prevConc;
    env.IMPORT_QUEUE_MAX = prevQueue;
    env.IMPORT_QUEUE_TIMEOUT_MS = prevTimeout;
  }
});

test('HTTP routes enforce IMPORT_MAX_BATCH_ROWS (100) and proportional JSON payload limits', async () => {
  const app = createApp();
  const login = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    // 1. >100 rows on preview must be rejected (400)
    const overRows = Array.from({ length: 101 }, (_, i) => ({ Kode: `K-${i}`, Nama: `Kelas ${i}` }));
    const r1 = await fetch(`${baseUrl}/api/v1/smart-import/classes/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: JSON.stringify({ rows: overRows, mapping: { code: 'Kode', name: 'Nama' } }),
    });
    assert.equal(r1.status, 400);

    // 2. <=100 rows on preview succeeds (200)
    const okRows = Array.from({ length: 50 }, (_, i) => ({ Kode: `K-${i}`, Nama: `Kelas ${i}` }));
    const r2 = await fetch(`${baseUrl}/api/v1/smart-import/classes/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: JSON.stringify({ rows: okRows, mapping: { code: 'Kode', name: 'Nama' } }),
    });
    assert.equal(r2.status, 200);

    // 3. >1MB JSON payload on preview is rejected (413 Payload Too Large)
    const bigPreview = JSON.stringify({ rows: [{ Kode: 'A'.repeat(1_200_000) }], mapping: { code: 'Kode' } });
    const r3 = await fetch(`${baseUrl}/api/v1/smart-import/classes/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: bigPreview,
    });
    assert.equal(r3.status, 413);

    // 4. Student import preview >100 rows rejected (400)
    const r4 = await fetch(`${baseUrl}/api/v1/people/students/import/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: JSON.stringify({ rows: overRows, mapping: { admission_number: 'Kode', first_name: 'Nama' } }),
    });
    assert.equal(r4.status, 400);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
