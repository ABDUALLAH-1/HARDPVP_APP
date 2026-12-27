import { useSyncExternalStore } from 'react';

export type Language = 'en' | 'ar';

/** The Arabic forms that go with a number: one, two, three to ten, and everything else. */
type Forms = readonly [one: string, two: string, few: string, many: string];
/** The English text is the key. */
export type Texts = Readonly<Record<string, string | Forms>>;
export type Values = Readonly<Record<string, string | number>>;

const arabic = new Map<string, string | Forms>();
let current: Language = 'en';
const listeners = new Set<() => void>();

export const addArabic = (texts: Texts): void => Object.entries(texts).forEach(([english, text]) => arabic.set(english, text));
export const language = (): Language => current;
export function setLanguage(next: Language): void {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}
/** `t` reads the language when it is called, so use this once, as the key of the outermost component. */
export const useLanguage = (): Language =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, language);

/**
 * Keeps a name in the other writing direction from pulling the words around it out of order.
 * An Arabic part is marked as right to left itself: it can start with other such parts, and those do not count for its direction.
 */
const apart = (value: string | number): string =>
  current === 'ar' && typeof value === 'string' ? `${/\p{Script=Arabic}/u.test(value) ? '\u2067' : '\u2068'}${value}\u2069` : String(value);

const fill = (text: string, values?: Values): string =>
  values ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? apart(values[name]!) : whole)) : text;

const found = (english: string): string => {
  const text = current === 'ar' ? arabic.get(english) : undefined;
  return typeof text === 'string' ? text : english;
};

/** A text in the language of this computer. Write the English in full: a test looks for its Arabic. */
export const t = (english: string, values?: Values): string => fill(found(english), values);

/** For a text in a list outside of a component. Show it with `t`. */
export const mark = <T extends string>(english: T): T => english;

/** A text that depends on a number, written as `{n}` in both forms. */
export function count(n: number, one: string, many: string, values?: Values): string {
  const all = { ...values, n };
  if (current === 'en') return fill(n === 1 ? one : many, all);
  const forms = arabic.get(many);
  if (!Array.isArray(forms)) return fill(typeof forms === 'string' ? forms : many, all);
  const rest = n % 100;
  const form = n === 1 ? 0 : n === 2 ? 1 : Number.isInteger(n) && rest >= 3 && rest <= 10 ? 2 : 3;
  return fill(forms[form] as string, all);
}

/** Facts one after another on one line: "1v1, Rooftops, 2 days ago". What does not apply is left out. */
export const facts = (...parts: (string | number | false | null | undefined)[]): string =>
  parts
    .filter((part) => part || part === 0)
    .map((part) => apart(String(part)))
    .join(current === 'ar' ? '، ' : ', ');

/** Splits a text around its placeholders, so that something other than text can stand in them. */
export const pieces = (english: string): string[] => found(english).split(/(\{\w+\})/).filter(Boolean);

/** Arabic with the digits 0 to 9, like everywhere else in the game. */
const locale = (): string => (current === 'ar' ? 'ar-EG-u-nu-latn' : 'en');
export const dateText = (at: number, options?: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale(), options ?? { dateStyle: current === 'ar' ? 'long' : 'medium', timeStyle: 'short' }).format(at);
/** Names one after another: "a, b and c". */
export const listText = (items: readonly string[]): string => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(items);
