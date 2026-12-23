import request from 'supertest';
import { test, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { cleanText } from '../src/support.js';

const as = (role) => createApp({ query: async () => ({ rows: [{ id: 1, role }] }) });
const auth = { Authorization: 'Bearer x' };

test('text rules', () => {
  expect(cleanText('  hello  ', 1, 10)).toBe('hello');
  expect(cleanText('   ', 1, 10)).toBe(null);
  expect(cleanText(5, 1, 10)).toBe(null);
});
test('customer cannot see staff list', async () => {
  expect((await request(as('customer')).get('/staff/disputes').set(auth)).status).toBe(403);
});
test('support agent cannot reverse money', async () => {
  const res = await request(as('support_agent')).post('/staff/transactions/1/reverse').set(auth).send({ reason: 'wrong payment' });
  expect(res.status).toBe(403);
});
