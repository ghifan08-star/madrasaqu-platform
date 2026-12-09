import pg from 'pg';

const url = process.env.MADRASAQU_04C_DB_URL || '';
const target = new URL(url);
if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' || target.port !== '55432' || target.pathname !== '/madrasaqu_04b_test') throw new Error('Local QA database only');
const db = new pg.Client({ connectionString: url });
async function main() {
  await db.connect();
  try {
    const codes = ['academic_sessions.view','classes.view','sections.view','subjects.view','subject_groups.view','teacher_assignments.view','academic_sessions.manage','classes.manage','sections.manage','subjects.manage','subject_groups.manage','class_subjects.manage','teacher_assignments.manage','students.class_assign'];
    const registered = await db.query('SELECT count(*)::int AS count FROM permissions WHERE code=ANY($1::text[])', [codes]);
    if (registered.rows[0].count !== codes.length) throw new Error('Academic permission register incomplete');
    const grants = await db.query(`SELECT r.code AS role, d.code AS scope, count(*)::int AS count
      FROM role_permissions rp JOIN roles r ON r.id=rp.role_id JOIN permissions p ON p.id=rp.permission_id
      JOIN data_scopes d ON d.id=rp.data_scope_id WHERE p.code=ANY($1::text[])
      GROUP BY r.code,d.code ORDER BY r.code,d.code`, [codes]);
    if (grants.rows.some(row => !['ALL_SCHOOLS','ALL_LOCATIONS'].includes(row.scope))) throw new Error('Restricted role received automatic grant');
    for (const role of ['SUPER_ADMIN','SCHOOL_DIRECTOR','SCHOOL_ADMIN']) {
      if (grants.rows.find(row => row.role === role)?.count !== codes.length) throw new Error(`Expected academic grant missing for ${role}`);
    }
    console.log(JSON.stringify({ result: 'PASS', registered: codes.length, grants: grants.rows }));
  } finally { await db.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
