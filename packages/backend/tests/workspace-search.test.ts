import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';

test('workspace search limits data, validates input, and separates tenants', async () => {
  const app = createApp();
  const schoolA = await authService.login('DPA-DEL-001', 'rajesh.sharma', 'password123');
  const schoolB = await authService.login('GWI-MUM-001', 'anita.desai', 'password123');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1/people/search`;
  const search = async (token: string, query: string) => {
    const response = await fetch(`${base}?${query}`, { headers: { Authorization: `Bearer ${token}` } });
    return { status: response.status, body: await response.json() as any };
  };
  try {
    const a = await search(schoolA.token, 'q=an&kind=students');
    const b = await search(schoolB.token, 'q=an&kind=students');
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.ok(a.body.data.length <= 8 && b.body.data.length <= 8);
    for (const item of a.body.data) assert.ok(Object.keys(item).every(key => ['code', 'id', 'name'].includes(key)));
    const namedA = await search(schoolA.token, 'q=Rajesh&kind=staff');
    const namedB = await search(schoolB.token, 'q=Rajesh&kind=staff');
    assert.ok(namedA.body.data.some((item: any) => item.name.includes('Rajesh')));
    assert.ok(!namedB.body.data.some((item: any) => item.name.includes('Rajesh')));
    assert.equal((await search(schoolA.token, 'q=a&kind=students')).status, 400);
    assert.equal((await search(schoolA.token, 'q=ab&kind=students&page=21')).status, 400);
    assert.equal((await search(schoolA.token, `q=ab&kind=students&school_id=${schoolB.context.school_id}`)).status, 403);
    assert.equal((await search(schoolA.token, `q=ab&kind=staff&location_id=${schoolB.context.active_location_id}`)).status, 400);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
