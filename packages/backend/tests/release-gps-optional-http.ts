/** GPS absence must fail honestly without affecting core transport on disposable PG. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const dbUrl = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'test' || process.env.MADRASAQU_LOCAL_PG_TEST !== '1' ||
  dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55439' ||
  dbUrl.pathname !== '/madrasaqu_corrective_057_clean') {
  throw new Error('Refusing anything except disposable PostgreSQL');
}
const manifest = JSON.parse(readFileSync('/private/tmp/mq-release-operational-fixture.json', 'utf8')) as {
  principals: Array<{label:string;schoolCode:string;username:string}>;
};
const password = readFileSync('/private/tmp/mq-release-operational-password', 'utf8').trim();
const base = 'http://127.0.0.1:4000/api/v1';
async function login(label:string) {
  const p = manifest.principals.find(x => x.label === label);
  assert.ok(p);
  const response = await fetch(base + '/auth/login', { method:'POST',
    headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ schoolId:p.schoolCode, userId:p.username, password }),
    signal:AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, `${label} login`);
  return (await response.json()).data.token as string;
}
async function get(path:string, token?:string) {
  const response = await fetch(base + path, { headers:token?{Authorization:`Bearer ${token}`}:{},
    signal:AbortSignal.timeout(15000) });
  return { status:response.status, body:await response.json().catch(() => ({})) as any };
}
async function main() {
  const [admin, branch, student] = await Promise.all(['admin','branch_admin','student'].map(login));
  const tracking = await get('/transport/tracking', admin);
  assert.equal(tracking.status, 200);
  assert.equal(tracking.body.data.status, 'NOT_CONFIGURED');
  assert.equal(tracking.body.data.is_live, false);
  assert.equal(tracking.body.data.last_known_location, null);
  assert.equal((await get('/transport/tracking', student)).status, 403);
  assert.equal((await get('/transport/tracking')).status, 401);
  for (const path of ['/transport/vehicles','/transport/routes','/transport/trips']) {
    assert.equal((await get(path, admin)).status, 200, `${path} remains available without GPS`);
  }
  assert.equal((await get('/transport/vehicles', branch)).status, 200);
  console.log(JSON.stringify({ gps:'NOT_CONFIGURED', live:false, unauthorizedDenied:true,
    coreTransportAvailable:true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
