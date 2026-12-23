// Checks the assistant against the running API
import { randomUUID } from 'node:crypto';

async function call(path, body, token, key) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (key) headers['idempotency-key'] = key;
  const res = await fetch(`http://localhost:4000${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}

async function user(amount) {
  const login = { email: `ai-${randomUUID()}@example.com`, password: 'DemoPass12345' };
  await call('/auth/register', login);
  const { token } = (await call('/auth/login', login)).data;
  await call('/wallet', {}, token);
  await call('/wallet/deposit', { amount }, token, randomUUID());
  return token;
}

const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };
const a = await user('111');
const b = await user('999');

const reply = (await call('/assistant/ask', { question: 'What is my balance?' }, a)).data;
check('answers own balance', reply.answer.includes('111.00'));
check('shows only own records', reply.sources.length === 1 && reply.sources[0].amount === '111.00');
check('needs login', (await call('/assistant/ask', { question: 'balance' })).status === 401);
check('other user cannot rate my answer',
  (await call('/assistant/feedback', { requestId: reply.requestId, rating: -1 }, b)).status === 404);
check('owner can rate', (await call('/assistant/feedback', { requestId: reply.requestId, rating: 1 }, a)).status === 204);
