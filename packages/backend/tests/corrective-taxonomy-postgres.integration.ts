import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { taxonomyRepository } from '../src/repositories/taxonomy.repository.js';
import { peopleService } from '../src/services/people.service.js';
import { getDatabaseClient } from '../src/db/client.js';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/madrasaqu_corrective_clean') {
  throw new Error('Hanya database PostgreSQL disposable lokal yang diizinkan');
}
const pool = new pg.Pool({ connectionString: url.toString(), ssl: false });

async function main() {
  const school = (await pool.query<{ id: string }>('SELECT id FROM schools ORDER BY id LIMIT 1')).rows[0];
  const otherSchool = (await pool.query<{ id: string }>('SELECT id FROM schools WHERE id <> $1 LIMIT 1', [school.id])).rows[0];
  const type = (await pool.query<{ id: string }>("SELECT id FROM user_types WHERE code='STAFF' LIMIT 1")).rows[0];
  assert.ok(school && otherSchool && type);
  const userId = randomUUID();
  const categories: string[] = [];
  const foreignTags: string[] = [];
  const foreignLabels: string[] = [];
  const localSubcategories: string[] = [];
  const localTags: string[] = [];
  const localLabels: string[] = [];
  try {
    await pool.query("INSERT INTO users(id,school_id,user_type_id,username,email,first_name,status) VALUES($1,$2,$3,$4,$5,'Penguji','ACTIVE')",
      [userId, school.id, type.id, `mq_tax_${userId.slice(0, 8)}`, `${userId}@example.invalid`]);
    for (const suffix of ['A', 'B']) {
      const category = (await pool.query<{ id: string }>('INSERT INTO user_categories(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
        [school.id, `MQ${userId.slice(0, 8)}${suffix}`, `Kategori Uji ${suffix}`])).rows[0];
      categories.push(category.id);
    }
    const foreignCategory = (await pool.query<{ id: string }>('INSERT INTO user_categories(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [otherSchool.id, `MQ${userId.slice(0, 8)}X`, 'Kategori tenant lain'])).rows[0];
    categories.push(foreignCategory.id);
    const localSubcategory = (await pool.query<{ id: string }>('INSERT INTO user_subcategories(school_id,category_id,code,name) VALUES($1,$2,$3,$4) RETURNING id',
      [school.id, categories[0], `MQ${userId.slice(0, 8)}S`, 'Subkategori lokal'])).rows[0];
    localSubcategories.push(localSubcategory.id);
    const localTag = (await pool.query<{ id: string }>('INSERT INTO user_tags(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [school.id, `MQ${userId.slice(0, 8)}T`, 'Tag lokal'])).rows[0];
    localTags.push(localTag.id);
    const localLabel = (await pool.query<{ id: string }>('INSERT INTO user_labels(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [school.id, `MQ${userId.slice(0, 8)}L`, 'Label lokal'])).rows[0];
    localLabels.push(localLabel.id);
    const foreignSubcategory = (await pool.query<{ id: string }>('INSERT INTO user_subcategories(school_id,category_id,code,name) VALUES($1,$2,$3,$4) RETURNING id',
      [otherSchool.id, foreignCategory.id, `MQ${userId.slice(0, 8)}XS`, 'Subkategori tenant lain'])).rows[0];
    const foreignTag = (await pool.query<{ id: string }>('INSERT INTO user_tags(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [otherSchool.id, `MQ${userId.slice(0, 8)}XT`, 'Tag tenant lain'])).rows[0];
    foreignTags.push(foreignTag.id);
    const foreignLabel = (await pool.query<{ id: string }>('INSERT INTO user_labels(school_id,code,name) VALUES($1,$2,$3) RETURNING id',
      [otherSchool.id, `MQ${userId.slice(0, 8)}XL`, 'Label tenant lain'])).rows[0];
    foreignLabels.push(foreignLabel.id);
    await taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [categories[0]] }, userId);
    assert.equal(Number((await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM audit_logs WHERE record_id=$1 AND entity_name='user_taxonomy_sync'", [userId])).rows[0].count), 1);
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [categories[1]], tagIds: [randomUUID()] }));
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [categories[1]] }, randomUUID()));
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { categoryIds: [foreignCategory.id] }));
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { subcategoryIds: [foreignSubcategory.id] }));
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { tagIds: [foreignTag.id] }));
    await assert.rejects(taxonomyRepository.syncUserTaxonomy(userId, { labelIds: [foreignLabel.id] }));
    const assigned = (await pool.query<{ category_id: string }>('SELECT category_id FROM user_category_assignments WHERE user_id=$1', [userId])).rows;
    assert.deepEqual(assigned.map(row => row.category_id), [categories[0]]);
    await pool.query('INSERT INTO user_category_assignments(user_id,category_id) VALUES($1,$2)', [userId, foreignCategory.id]);
    await pool.query('INSERT INTO user_subcategory_assignments(user_id,subcategory_id) VALUES($1,$2)', [userId, foreignSubcategory.id]);
    await pool.query('INSERT INTO user_tag_assignments(user_id,tag_id) VALUES($1,$2)', [userId, foreignTag.id]);
    await pool.query('INSERT INTO user_label_assignments(user_id,label_id) VALUES($1,$2)', [userId, foreignLabel.id]);
    assert.deepEqual((await taxonomyRepository.getUserCategories(userId)).map(category => category.id), [categories[0]]);
    assert.deepEqual(await taxonomyRepository.getUserSubcategories(userId), []);
    assert.deepEqual(await taxonomyRepository.getUserTags(userId), []);
    assert.deepEqual(await taxonomyRepository.getUserLabels(userId), []);
    await assert.rejects(peopleService.updateSubcategory(otherSchool.id, localSubcategory.id, { name: 'Tidak sah' }, userId));
    await assert.rejects(peopleService.deleteSubcategory(otherSchool.id, localSubcategory.id, userId));
    await assert.rejects(peopleService.updateSubcategory(school.id, localSubcategory.id, { category_id: foreignCategory.id }, userId));
    await assert.rejects(peopleService.updateTag(otherSchool.id, localTag.id, { name: 'Tidak sah' }, userId));
    await assert.rejects(peopleService.deleteTag(otherSchool.id, localTag.id, userId));
    await assert.rejects(peopleService.updateLabel(otherSchool.id, localLabel.id, { name: 'Tidak sah' }, userId));
    await assert.rejects(peopleService.deleteLabel(otherSchool.id, localLabel.id, userId));
    console.log('Taxonomy: rollback, cross-tenant target rejection, and readback isolation in PostgreSQL');
  } finally {
    await pool.query("DELETE FROM audit_logs WHERE record_id=$1 AND entity_name='user_taxonomy_sync'", [userId]);
    await pool.query('DELETE FROM users WHERE id=$1', [userId]);
    if (localSubcategories.length) await pool.query('DELETE FROM user_subcategories WHERE id=ANY($1::uuid[])', [localSubcategories]);
    if (categories.length) await pool.query('DELETE FROM user_categories WHERE id=ANY($1::uuid[])', [categories]);
    if (localTags.length) await pool.query('DELETE FROM user_tags WHERE id=ANY($1::uuid[])', [localTags]);
    if (localLabels.length) await pool.query('DELETE FROM user_labels WHERE id=ANY($1::uuid[])', [localLabels]);
    if (foreignTags.length) await pool.query('DELETE FROM user_tags WHERE id=ANY($1::uuid[])', [foreignTags]);
    if (foreignLabels.length) await pool.query('DELETE FROM user_labels WHERE id=ANY($1::uuid[])', [foreignLabels]);
    await pool.end(); await getDatabaseClient().close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
