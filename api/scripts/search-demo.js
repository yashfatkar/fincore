// Checks document search against the running API
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { searchDocuments } from './src/retrieval.js';

async function call(path, body, token) {
  const headers = { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) };
  const res = await fetch(`http://localhost:4000${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };
const login = { email: `doc-${randomUUID()}@example.com`, password: 'DemoPass12345' };
await call('/auth/register', login);
const { token } = (await call('/auth/login', login)).data;
await call('/wallet', {}, token);

const reply = (await call('/assistant/ask', { question: 'How do I dispute a payment?' }, token)).data;
check('answers from the help page', reply.answer.includes('Raise dispute'));
check('names the source', reply.documents.includes('How to dispute a payment'));
const secret = (await call('/assistant/ask', { question: 'How does the staff reversal procedure work?' }, token)).data;
check('customer cannot see staff pages', !JSON.stringify(secret).includes('STAFF ONLY'));

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
check('staff can find staff pages', JSON.stringify(await searchDocuments(db, 'reversal procedure', 'finance_admin')).includes('STAFF ONLY'));
await db.query('BEGIN');
await db.query(`UPDATE documents SET deleted_at=now() WHERE slug='disputes'`);
const gone = await searchDocuments(db, 'dispute a payment', 'customer');
await db.query('ROLLBACK');
check('deleted page is not returned', !gone.some((r) => r.title === 'How to dispute a payment'));
await db.end();
