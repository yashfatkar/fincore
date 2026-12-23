import { test, expect } from 'vitest';
import { sign, validSignature } from '../src/payments.js';

const body = '{"id":"e1"}';
const header = `t=1000,v1=${sign('secret', 1000, body)}`;

test('good signature passes', () => expect(validSignature('secret', header, body, 1000)).toBe(true));
test('changed body fails', () => expect(validSignature('secret', header, body + ' ', 1000)).toBe(false));
test('wrong secret fails', () => expect(validSignature('other', header, body, 1000)).toBe(false));
test('old message fails', () => expect(validSignature('secret', header, body, 2000)).toBe(false));
test('missing header fails', () => expect(validSignature('secret', undefined, body, 1000)).toBe(false));
