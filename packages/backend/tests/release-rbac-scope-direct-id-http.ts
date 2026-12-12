/** Direct user-scope lookup must not disclose another school's branch UUIDs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_057_clean')
  throw new Error('Disposable PostgreSQL only');
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{ label: string; schoolCode: string; username: string; userId: string }>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function login(label: string) {
  const p = manifest.principals.find(row => row.label === label); assert.ok(p);
  const r = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schoolId: p.schoolCode, userId: p.username, password }), signal: AbortSignal.timeout(15000) });
  assert.equal(r.status, 200); return { token: (await r.json()).data.token as string, userId: p.userId };
}
async function get(userId: string, token: string) {
  const r = await fetch(`${base}/roles/user-scopes/${userId}`, { headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000) });
  return { status: r.status, data: await r.json() as any };
}
async function main() {
  const own = await login('admin'), foreign = await login('foreign_admin'), student = await login('student');
  const ownScope = await get(own.userId, own.token);
  assert.equal(ownScope.status, 200);
  const foreignScope = await get(foreign.userId, foreign.token);
  assert.equal(foreignScope.status, 200);
  const crossed = await get(foreign.userId, own.token);
  assert.equal(crossed.status, 404, 'Foreign user scope must be hidden');
  const reversed = await get(own.userId, foreign.token);
  assert.equal(reversed.status, 404, 'Reverse foreign user scope must be hidden');
  assert.equal((await get(own.userId, student.token)).status, 403);
  console.log(JSON.stringify({ ownRead: true, foreignDirectIdHidden: true, studentDenied: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
