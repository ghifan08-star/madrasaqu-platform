import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
const roots = ['packages/backend/src', 'packages/frontend/src'];
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
async function main() {
  const literalCodes = new Set<string>();
  for (const file of roots.flatMap(files)) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:requirePermission|usePermission|hasPermission)\s*\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g)) {
      for (const code of match[1].matchAll(/['"]([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)['"]/g)) literalCodes.add(code[1]);
    }
  }
  try {
    const catalog = new Set((await pool.query<{ code: string }>('SELECT code FROM permissions')).rows.map(row => row.code));
    const missing = [...literalCodes].filter(code => !catalog.has(code)).sort();
    assert.deepEqual(missing, []);
    console.log(`Permission catalog: ${literalCodes.size} literal route/UI codes found in ${catalog.size} PostgreSQL catalog entries`);
  } finally {
    await pool.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
