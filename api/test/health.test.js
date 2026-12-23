import request from 'supertest';
import { test, expect } from 'vitest';
import { createApp } from '../src/app.js';

test('health is ok', async () => {
  const res = await request(createApp({})).get('/health');
  expect(res.status).toBe(200);
});

test('ready returns 503 when database fails', async () => {
  const db = { query: async () => { throw new Error('down'); } };
  const res = await request(createApp(db)).get('/ready');
  expect(res.status).toBe(503);
});
