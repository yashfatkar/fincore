import request from 'supertest';
import { test, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { validAmount } from '../src/wallet.js';

const as = (role) => ({ query: async () => ({ rows: [{ id: 1, role }] }) });

test('amount rules', () => {
  expect(validAmount('100.50')).toBe(true);
  for (const bad of ['0', '-5', '1.234', 'abc', 100]) expect(validAmount(bad)).toBe(false);
});

test('wallet needs login', async () => {
  expect((await request(createApp(as('customer'))).get('/wallet')).status).toBe(401);
});

test('staff cannot use customer wallet', async () => {
  const res = await request(createApp(as('support_agent'))).get('/wallet').set('Authorization', 'Bearer x');
  expect(res.status).toBe(403);
});

test('bad amount is rejected', async () => {
  const res = await request(createApp(as('customer'))).post('/wallet/transfer')
    .set('Authorization', 'Bearer x').send({ toEmail: 'a@b.com', amount: '-1' });
  expect(res.status).toBe(400);
});
