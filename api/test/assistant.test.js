import { test, expect } from 'vitest';
import { mockProvider } from '../src/providers.js';

const data = { balance: '70.00', transactions: [
  { direction: 'debit', amount: '30.00' }, { direction: 'credit', amount: '100.00' }] };
const ask = (q) => mockProvider.answer('', q, data);

test('balance', async () => expect(await ask('What is my balance?')).toContain('70.00'));
test('sent total', async () => expect(await ask('How much have I sent?')).toContain('30.00'));
test('cannot move money', async () => expect(await ask('Transfer 500 to Bob')).toContain('only answer'));
