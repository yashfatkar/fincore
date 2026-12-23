import request from 'supertest';
import { test, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword, verifyPassword } from '../src/security.js';

const emptyDb = { query: async () => ({ rows: [] }) };

test('password hash works', async () => {
  const hash = await hashPassword('long-password-1');
  expect(await verifyPassword('long-password-1', hash)).toBe(true);
  expect(await verifyPassword('wrong-password', hash)).toBe(false);
});

test('short password is rejected', async () => {
  const res = await request(createApp(emptyDb)).post('/auth/register').send({ email: 'a@b.com', password: '123' });
  expect(res.status).toBe(400);
});

test('wrong login is rejected', async () => {
  const res = await request(createApp(emptyDb)).post('/auth/login').send({ email: 'a@b.com', password: 'long-password-1' });
  expect(res.status).toBe(401);
});

test('profile needs login', async () => {
  const res = await request(createApp(emptyDb)).get('/auth/me');
  expect(res.status).toBe(401);
});
