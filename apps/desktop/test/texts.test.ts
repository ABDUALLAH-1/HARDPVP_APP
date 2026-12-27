import { ar as shared } from '../../../packages/ui/src/ar.ts';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { problems, scan } from '../../../packages/ui/test/scan.ts';
import { ar } from '../src/ar.ts';

it('every text of the app has its Arabic, and none is left over', () => {
  expect(problems(scan([fileURLToPath(new URL('../src', import.meta.url))]), ar, shared)).toEqual([]);
});
