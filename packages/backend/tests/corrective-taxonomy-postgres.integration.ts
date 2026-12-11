import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { taxonomyRepository } from '../src/repositories/taxonomy.repository.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });

async function main() {
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  const type = (await pool.query<{ id: string }>("SELECT id FROM user_types WHERE code='STAFF' LIMIT 1")).rows[0];
  assert.ok(school && type);
  const userId = randomUUID();
  const categories: string[] = [];
  try {
    await pool.query("INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,'Penguji','ACTIVE')",
      [userId, school.id, type.id, `mq_tax_${userId.slice(0, 8)}`, `${userId}@example.invalid`]);
    for (const suffix of ['A', 'B']) {
      const category = (await pool.query<{ id: string }>('INSERT INTO user_categories(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
        [school.id, `MQ${userId.slice(0, 8)}${suffix}`, `Kategori Uji ${suffix}`])).rows[0];
      categories.push(category.id);
    }
    await taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [categories[0]] });
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [categories[1]], tagIds: [randomUUID()] }));
    const assigned = (await pool.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [userId])).rows;
    assert.deepEqual(assigned.map(row => row.category_id), [categories[0]]);
    console.log('Taxonomy: failed second mapping rolls back category replacement in PostgreSQL');
  } finally {
    await pool.query('DELETE FROM users WHERE id=$1', [userId]);
    if (categories.length) await pool.query('DELETE FROM user_categories WHERE id=ANY($1::uuid[])', [categories]);
    await pool.end(); await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
