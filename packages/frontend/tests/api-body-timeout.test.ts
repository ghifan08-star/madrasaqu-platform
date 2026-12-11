import { test } from 'node:test';
import assert from 'node:assert/strict';

test('request timeout also ends a stalled response body', async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalStorage = globalThis.localStorage;
  let cleared = false;
  try {
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} } as any;
    globalThis.fetch = async () => ({ ok: true, json: () => new Promise(() => {}) }) as Response;
    globalThis.setTimeout = ((callback: () => void) => { queueMicrotask(callback); return 1; }) as any;
    globalThis.clearTimeout = (() => { cleared = true; }) as any;
    const { api } = await import('../src/api/client.js');
    await assert.rejects(api.get('/auth/me'), (error: any) => error.code === 'REQUEST_TIMEOUT');
    assert.equal(cleared, true);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    globalThis.localStorage = originalStorage;
  }
});
