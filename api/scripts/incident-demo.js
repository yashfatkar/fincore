// Controlled incident drill against the local app. All data is fake.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { sign } from './src/payments.js';

const secret = process.env.PAYMENT_WEBHOOK_SECRET;
const log = (text) => console.log(`${new Date().toISOString()}  ${text}`);
const check = (name, ok) => { log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) process.exitCode = 1; };

async function call(url, body, headers = {}) {
  const res = await fetch(url.startsWith('http') ? url : `http://localhost:4000${url}`, {
    method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}
function webhook(event) {
  const body = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  return call('/webhooks/payment', body, { 'x-signature': `t=${t},v1=${sign(secret, t, body)}` });
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const login = { email: `incident-${randomUUID()}@example.com`, password: 'DemoPass12345' };
await call('/auth/register', login);
const auth = { authorization: `Bearer ${(await call('/auth/login', login)).data.token}` };
await call('/wallet', {}, auth);
const balance = async () => (await call('/wallet', null, auth)).data.balance;

log('INCIDENT 1: provider sends the same payment 5 times at once');
const intent = (await call('/payments/intents', { amount: '500' }, auth)).data;
const event = { id: randomUUID(), type: 'payment.succeeded', intentId: intent.id, amount: '500.00' };
const replies = await Promise.all([1, 2, 3, 4, 5].map(() => webhook(event)));
log(`replies: ${replies.map((r) => r.data.result).join(', ')}`);
check('money added only once', (await balance()) === '500.00');

log('INCIDENT 2: provider settlement amount does not match');
const second = (await call('/payments/intents', { amount: '100' }, auth)).data;
const bad = await webhook({ id: randomUUID(), type: 'payment.succeeded', intentId: second.id, amount: '900.00' });
log(`reply: ${bad.status} ${bad.data.error}`);
check('mismatch refused, balance unchanged', bad.status === 422 && (await balance()) === '500.00');

log('INCIDENT 3: a one-sided ledger entry is attempted directly in the database');
let blocked = '';
try {
  await db.query('BEGIN');
  const user = await db.query('SELECT id FROM users WHERE email=$1', [login.email]);
  const tx = await db.query('INSERT INTO transactions (created_by, idempotency_key) VALUES ($1,$2) RETURNING id', [user.rows[0].id, randomUUID()]);
  const wallet = await db.query('SELECT id FROM accounts WHERE user_id=$1', [user.rows[0].id]);
  await db.query(`INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
    VALUES ($1,$2,'INR','credit',1000)`, [tx.rows[0].id, wallet.rows[0].id]);
  await db.query('COMMIT');
} catch (err) {
  blocked = err.message;
  await db.query('ROLLBACK');
}
log(`database said: ${blocked}`);
check('unbalanced entry blocked', blocked.includes('not balanced') && (await balance()) === '500.00');

log('INCIDENT 4: unusually large activity');
const risk = await call('http://analytics:8000/risk/flags'.replace('analytics:8000', process.env.ANALYTICS_HOST ?? 'analytics:8000'),
  { transactions: [{ id: 'drill-1', amount: '75000', at: new Date().toISOString() }] });
log(`alert: ${JSON.stringify(risk.data.flags)}`);
check('risk alert raised for a person to review', risk.data.flags.length === 1);

log('VERIFY: every transaction balances');
const off = await db.query(`SELECT transaction_id FROM ledger_entries GROUP BY transaction_id
  HAVING SUM(CASE WHEN direction='debit' THEN amount ELSE -amount END) <> 0`);
check('ledger is balanced', off.rows.length === 0);
await db.end();
