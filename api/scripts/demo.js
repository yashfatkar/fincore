// Runs against the real API and database, using fake users
import { randomUUID } from 'node:crypto';

async function call(path, body, token, key) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (key) headers['idempotency-key'] = key;
  const res = await fetch(`http://localhost:4000${path}`,
    { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}

async function user() {
  const email = `demo-${randomUUID()}@example.com`;
  const login = { email, password: 'DemoPass12345' };
  await call('/auth/register', login);
  const { data } = await call('/auth/login', login);
  await call('/wallet', {}, data.token);
  return { email, token: data.token };
}

const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };

const a = await user();
const b = await user();
await call('/wallet/deposit', { amount: '100' }, a.token, randomUUID());

const send = { toEmail: b.email, amount: '30' };
const results = await Promise.all([1, 2, 3, 4, 5].map(() => call('/wallet/transfer', send, a.token, randomUUID())));
check('only 3 of 5 parallel transfers succeed', results.filter((r) => r.status === 200).length === 3);
check('balance is 10.00', (await call('/wallet', null, a.token)).data.balance === '10.00');

const key = randomUUID();
const small = { toEmail: b.email, amount: '5' };
await call('/wallet/transfer', small, a.token, key);
const again = await call('/wallet/transfer', small, a.token, key);
check('repeat request is not paid twice', again.data.repeated === true);
check('balance is 5.00', (await call('/wallet', null, a.token)).data.balance === '5.00');
check('receiver has 95.00', (await call('/wallet', null, b.token)).data.balance === '95.00');
