// Loads the help pages. Run again after any change: it re-indexes and removes deleted files.
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const files = readdirSync('kb').filter((f) => f.endsWith('.md'));
await db.query('BEGIN');
for (const file of files) {
  const [title, audience, ...rest] = readFileSync(`kb/${file}`, 'utf8').replace(/\r/g, '').split('\n');
  const slug = file.slice(0, -3);
  await db.query(`INSERT INTO documents (slug, title, audience) VALUES ($1,$2,$3)
    ON CONFLICT (slug) DO UPDATE SET title=$2, audience=$3, deleted_at=NULL`, [slug, title, audience]);
  await db.query('DELETE FROM chunks WHERE slug=$1', [slug]);
  for (const part of rest.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    await db.query(`INSERT INTO chunks (slug, content, search) VALUES ($1,$2,to_tsvector('english',$3))`,
      [slug, part, `${title} ${part}`]);
  }
}
const slugs = files.map((f) => f.slice(0, -3));
await db.query('UPDATE documents SET deleted_at=now() WHERE deleted_at IS NULL AND NOT (slug = ANY($1))', [slugs]);
await db.query('DELETE FROM chunks WHERE slug IN (SELECT slug FROM documents WHERE deleted_at IS NOT NULL)');
await db.query('COMMIT');
await db.end();
console.log(`indexed ${files.length} documents`);
