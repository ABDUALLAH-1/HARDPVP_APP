import path from 'node:path';
import { createTranslator, SHARED_ARABIC } from '@rockhard/shared';
import { describe, expect, it } from 'vitest';
import {
  allStrings,
  listedTexts,
  serverMessages,
  translatedTooEarly,
  unwrappedTexts,
} from '../../../scripts/text-audit.mjs';
import { UI_ARABIC } from '../i18n/ar-ui.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const WEB = path.join(ROOT, 'web/src');
const SERVER = path.join(ROOT, 'server/src');
const dictionary: Record<string, string> = { ...SHARED_ARABIC, ...UI_ARABIC };
const { translateLoose } = createTranslator(dictionary);

/** Stored values that `txWord` turns into words. */
const STORED_VALUES = [
  ...['view', 'create', 'edit', 'delete', 'overview', 'usage-logs', 'commands', 'user', 'role'],
  ...['text', 'embed', 'components_v2'],
  ...['container', 'text_display', 'section', 'media_gallery', 'separator', 'button_row'],
  ...['all', 'information', 'admin', 'utility'],
  ...['getting-started', 'guides', 'plugins', 'reference'],
].map((value) => value.charAt(0).toUpperCase() + value.slice(1).replace(/[-_]/g, ' '));

const messages = serverMessages([path.join(SERVER, 'api'), path.join(SERVER, 'services')]);
const isTranslated = (text: string) => translateLoose('ar', text) !== text;

describe('the dashboard in Arabic', () => {
  it('every text on a page goes through the translation', () => {
    expect(unwrappedTexts(WEB)).toEqual([]);
  });

  it('no text is translated before the language is known', () => {
    expect(translatedTooEarly(WEB)).toEqual([]);
  });

  it('labels in lists, stored values and server messages have Arabic', () => {
    const texts = [...listedTexts(WEB), ...STORED_VALUES, ...messages];
    expect(texts.filter((text) => !isTranslated(text))).toEqual([]);
  });

  it('has no Arabic for texts that no longer exist', () => {
    const used = new Set([...allStrings(WEB), ...STORED_VALUES]);
    const unusedKeys = Object.keys(UI_ARABIC).filter((key) => {
      if (used.has(key)) return false;
      const pattern = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+?)');
      return !messages.some((message) => new RegExp(`^${pattern}$`).test(message));
    });
    expect(unusedKeys).toEqual([]);
  });

  it('keeps the values of every text', () => {
    const values = (text: string) => (text.match(/\{[\w.]+\}/g) ?? []).sort();
    for (const [english, arabic] of Object.entries(UI_ARABIC)) {
      // "21st" makes no sense in an Arabic sentence, so that one text uses the plain number.
      if (english.includes('#{server.membersSuffix} member')) continue;
      expect(values(arabic), english).toEqual(values(english));
    }
  });
});
