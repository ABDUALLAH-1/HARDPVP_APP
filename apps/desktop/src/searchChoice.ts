import type { Mode } from '@hardpvp/shared';

/** What they searched for the last time, kept on this computer. */
export interface SearchChoice {
  modes: Mode[];
  ranked: boolean;
}
const KEY = 'search';

/** Only what was saved. Each place that asks has its own answer for the rest. */
export function savedChoice(): Partial<SearchChoice> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SearchChoice>;
  } catch {
    return {};
  }
}
export const saveChoice = (choice: SearchChoice): void => localStorage.setItem(KEY, JSON.stringify(choice));
