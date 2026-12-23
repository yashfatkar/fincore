// Checks beneficiaries, disputes and reversal against the running API
import { randomUUID } from 'node:crypto';
import pg from 'pg';

async function call(path, body, token, key) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (key) headers['idempotency-key'] = key;
  const res = await fetch(`http://localhost:4000${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}

async function user() {
  const email = `staff-${randomUUID()}@example.com`;
  await call('/auth/register', { email, password: 'DemoPass12345' });
  const { token } = (await call('/auth/login', { email, password: 'DemoPass12345' })).data;
  return { email, token };
}

const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const a = await user();
const b = await user();
const admin = await user();
// Staff roles cannot be chosen at registration, so set it in the database
await db.query(`UPDATE users SET role='finance_admin' WHERE email=$1`, [admin.email]);

try {
  await call('/wallet', {}, a.token);
  await call('/wallet', {}, b.token);
  await call('/wallet/deposit', { amount: '100' }, a.token, randomUUID());
  check('receiver saved', (await call('/customer/beneficiaries', { email: b.email, nickname: 'Friend' }, a.token)).status === 201);
  const sent = (await call('/wallet/transfer', { toEmail: b.email, amount: '40' }, a.token, randomUUID())).data;
  const dispute = { transactionId: sent.transactionId, reason: 'Sent to the wrong person' };
  check('receiver cannot dispute it', (await call('/customer/disputes', dispute, b.token)).status === 404);
  check('sender raises a dispute', (await call('/customer/disputes', dispute, a.token)).status === 201);
  const path = `/staff/transactions/${sent.transactionId}/reverse`;
  const reason = { reason: 'Dispute accepted' };
  check('customer cannot reverse', (await call(path, reason, a.token)).status === 403);
  const both = await Promise.all([call(path, reason, admin.token), call(path, reason, admin.token)]);
  check('reversed only once', both.map((r) => r.status).sort().join() === '201,409');
  check('sender has money back', (await call('/wallet', null, a.token)).data.balance === '100.00');
  check('receiver balance is zero', (await call('/wallet', null, b.token)).data.balance === '0.00');
  check('dispute marked refunded', (await call('/customer/disputes', null, a.token)).data[0].status === 'refunded');
} finally {
  await db.query(`UPDATE users SET role='customer' WHERE email=$1`, [admin.email]);
  await db.end();
}
