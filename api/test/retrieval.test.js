import { test, expect } from 'vitest';
import { searchWords } from '../src/retrieval.js';

test('only plain words reach the search query', () => {
  expect(searchWords("How'); DROP TABLE users; -- dispute?")).toBe('how | drop | table | users | dispute');
  expect(searchWords('?? 12')).toBe('');
});
