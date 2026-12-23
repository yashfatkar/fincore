import { test, expect } from 'vitest';
import { validAmount } from '../lib/amount';

test('amount check', () => {
  expect(validAmount('10.50')).toBe(true);
  expect(validAmount('-1')).toBe(false);
  expect(validAmount('1.234')).toBe(false);
});
