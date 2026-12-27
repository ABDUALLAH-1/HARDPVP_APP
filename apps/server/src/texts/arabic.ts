import { ar } from './ar.ts';

interface Pattern {
  english: string;
  pattern: RegExp;
  names: string[];
  arabic: string;
}

/** Placeholders that hold a number and nothing else. */
const NUMBERS = new Set(['n', 'n2', 'm', 'seconds', 'limit', 'old']);
const hole = (name: string) => (NUMBERS.has(name) ? '(\\d+)' : '(.+?)');
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns: Pattern[] = Object.entries(ar)
  .filter(([english]) => english.includes('{'))
  .map(([english, arabic]) => ({
    english,
    arabic,
    names: [...english.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!),
    pattern: new RegExp(`^${english.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? hole(part) : escaped(part))).join('')}$`, 's'),
  }))
  // The text with the most words of its own says best what is meant.
  .sort((a, b) => b.english.replace(/\{\w+\}/g, '').length - a.english.replace(/\{\w+\}/g, '').length);

/** So that a name in Latin letters keeps the words around it in order. */
const apart = (value: string) => (/^\d+$/.test(value) ? value : `\u2068${value}\u2069`);
const LIST = /^[\w@]+(?:(?:, | and | or )[\w@]+)+$/;
function value(text: string): string {
  const known = arabic(text);
  if (known !== null) return known;
  if (!LIST.test(text)) return apart(text);
  const or = text.includes(' or ');
  return text
    .split(/, | and | or /)
    .map(apart)
    .reduce((all, name) => `${all}${or ? ' أو ' : ' و'}${name}`);
}

/**
 * A text of the backend in Arabic, or null for one it did not write itself.
 * The backend says everything in English and this reads it back, so the code that says something needs no language.
 */
export function arabic(text: string, only?: string): string | null {
  if (Object.hasOwn(ar, text) && (only ?? text) === text) return ar[text]!;
  for (const { english, pattern, names, arabic: own } of patterns) {
    if (only !== undefined && only !== english) continue;
    const found = pattern.exec(text);
    if (found) return names.reduce((all, name, i) => all.replace(`{${name}}`, () => value(found[i + 1]!)), own);
  }
  // "Tariq: 5 kills in 3 seconds."
  const about = only === undefined ? /^([\w ,]{1,80}): (.+)$/s.exec(text) : null;
  const rest = about && arabic(about[2]!);
  return rest ? `${value(about[1]!)}: ${rest}` : null;
}

/** The fields of an answer that can hold a text of the backend. */
const TEXTS = new Set(['text', 'title', 'body', 'reason', 'label', 'detail', 'message', 'notes']);

/** The same answer with the backend's own texts in Arabic. Names and what people wrote stay as they are. */
export function inArabic<T>(answer: T, field = ''): T {
  if (typeof answer === 'string') return (TEXTS.has(field) ? (arabic(answer) ?? answer) : answer) as T;
  if (Array.isArray(answer)) return answer.map((entry) => inArabic(entry, field)) as T;
  if (typeof answer !== 'object' || answer === null || answer instanceof Date) return answer;
  return Object.fromEntries(Object.entries(answer).map(([key, entry]) => [key, inArabic(entry, key)])) as T;
}

export type Language = 'en' | 'ar';
/** What the app sends: `ar`. A browser sends a list, whose first language counts. */
export const languageOf = (header: string | undefined): Language => (/^ar\b/i.test(header ?? '') ? 'ar' : 'en');
