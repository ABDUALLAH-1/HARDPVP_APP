import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ar } from '../src/ar.ts';
import { addArabic, count, facts, pieces, setLanguage, t } from '../src/texts.ts';
import { problems, scan } from './scan.ts';

afterEach(() => setLanguage('en'));

describe('texts', () => {
  it('every text has its Arabic', () => {
    expect(problems(scan([fileURLToPath(new URL('../src', import.meta.url))]), ar)).toEqual([]);
  });

  it('picks the Arabic form that goes with the number', () => {
    addArabic({ '{n} teams of {name}': ['one {name}', 'two {name}', 'few {n} {name}', 'many {n} {name}'] });
    const say = (n: number) => count(n, '{n} team of {name}', '{n} teams of {name}', { name: 'x' });
    expect([1, 2].map(say)).toEqual(['1 team of x', '2 teams of x']);
    setLanguage('ar');
    expect([0, 1, 2, 3, 10, 11, 100, 103, 111, 2.5].map(say)).toEqual([
      'many 0',
      'one',
      'two',
      'few 3',
      'few 10',
      'many 11',
      'many 100',
      'few 103',
      'many 111',
      'many 2.5',
    ].map((text) => `${text} \u2068x\u2069`));
  });

  it('puts facts on one line and leaves out what does not apply', () => {
    expect(facts('1v1', 0, false, null, '', 'Rooftops')).toBe('1v1, 0, Rooftops');
    setLanguage('ar');
    expect(facts('1v1', 'السطح')).toBe('\u20681v1\u2069، \u2067السطح\u2069');
    // Two facts in one: the outer one still reads from right to left.
    expect(facts('1v1', facts('السطح'))).toBe('\u20681v1\u2069، \u2067\u2067السطح\u2069\u2069');
  });

  it('shows English for a text it does not know, and leaves an unknown placeholder alone', () => {
    addArabic(ar);
    setLanguage('ar');
    expect(t('Something new for {name}', {})).toBe('Something new for {name}');
    expect(pieces('Open {name}')).toEqual(['فتح ', '{name}']);
  });
});
