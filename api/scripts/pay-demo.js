// Plays the part of the MOCK payment provider against the running API
import { randomUUID } from 'node:crypto';
import { sign } from './src/payments.js';

const base = 'http://localhost:4000';
const secret = process.env.PAYMENT_WEBHOOK_SECRET;

async function call(path, body, headers = {}) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

function webhook(event, key = secret) {
  const body = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  return call('/webhooks/payment', body, { 'x-signature': `t=${t},v1=${sign(key, t, body)}` });
}

const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };

const login = { email: `pay-${randomUUID()}@example.com`, password: 'DemoPass12345' };
await call('/auth/register', login);
const auth = { authorization: `Bearer ${(await call('/auth/login', login)).data.token}` };
await call('/wallet', {}, auth);
const intent = (await call('/payments/intents', { amount: '250' }, auth)).data;
const event = { id: randomUUID(), type: 'payment.succeeded', intentId: intent.id, amount: '250.00' };

check('fake signature is refused', (await webhook(event, 'wrong')).status === 401);
check('wrong amount is refused', (await webhook({ ...event, amount: '900' })).status === 422);
const both = await Promise.all([webhook(event), webhook(event)]);
check('same message twice: one is a duplicate',
  both.map((r) => r.data.result).sort().join() === 'duplicate,succeeded');
check('new event for a paid intent is ignored', (await webhook({ ...event, id: randomUUID() })).data.result === 'ignored');
check('wallet credited only once', (await call('/wallet', null, auth)).data.balance === '250.00');
check('mock email and SMS saved', (await call('/payments/notifications', null, auth)).data.length === 2);
