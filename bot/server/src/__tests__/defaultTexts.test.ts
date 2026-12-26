import { describe, expect, it } from 'vitest';
import { GuildConfigModel, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { DEFAULT_TEXTS, translateDefaultTexts } from '../i18n/defaultTexts.js';
import { originalSettings } from '../services/originalSettings.js';

const fresh = () => new GuildConfigModel({ _id: '1' }).toObject() as unknown as GuildConfigDoc;
const english = () => apply(fresh(), 'en');
const apply = (config: GuildConfigDoc, language: 'en' | 'ar') =>
  ({ ...config, ...translateDefaultTexts(config, language) }) as GuildConfigDoc;

describe('default messages follow the Bot Language', () => {
  it('translates every default text of a new server, and back again', () => {
    const before = english();
    const after = apply(before, 'ar');
    expect(after).toEqual(fresh());
    expect(after.banAppeal.appearance.submitLabel).toBe('إرسال الطلب');
    expect(after.banAppeal.appearance.title).toContain('{server.name}');
    expect(apply(after, 'en')).toEqual(before);
  });

  it('never touches what staff wrote themselves', () => {
    const config = english();
    config.banAppeal.appearance.submitLabel = 'Send it';
    const after = apply(config, 'ar');
    expect(after.banAppeal.appearance.submitLabel).toBe('Send it');
    expect(after.banAppeal.appearance.title).toBe('طلب فك الحظر — {server.name}');
  });

  it('"back to original" gives the default texts in the language of the server, and leaves its settings alone', () => {
    const config = fresh();
    config.tickets.types = [];
    config.banAppeal.appearance.submitLabel = 'x';
    expect(originalSettings(config).tickets.types).toHaveLength(4);
    expect(originalSettings(config).banAppeal.appearance.submitLabel).toBe('إرسال الطلب');
    config.core.language = 'en';
    expect(originalSettings(config).banAppeal.appearance.submitLabel).toBe('Submit Appeal');
    expect(originalSettings(config).core.language).toBe('en');
    expect(config.tickets.types).toEqual([]);
  });

  it('changes nothing when the texts already fit', () => {
    expect(translateDefaultTexts(fresh(), 'ar')).toEqual({});
  });

  it('every default text has an Arabic version with the same variables', () => {
    const ar = JSON.stringify(translateDefaultTexts(english(), 'ar'));
    for (const [english, arabic] of Object.entries(DEFAULT_TEXTS)) {
      const variables = (t: string) => (t.match(/\{[\w.]+\}/g) ?? []).sort();
      expect(variables(arabic), english).toEqual(variables(english));
      expect(ar, english).not.toContain(JSON.stringify(english));
      expect(ar, `${english} is no longer a default text`).toContain(JSON.stringify(arabic));
    }
    // Anything left with English words is a default text nobody translated.
    const words = [...ar.matchAll(/"(?:title|description|label|submitLabel|modalTitle|footerText)":"([^"]*)"/g)]
      .map((m) => m[1]!.replace(/\{[\w.]+\}|Roblox/g, ''))
      .filter((text) => /[A-Za-z]{3,}/.test(text));
    expect(words).toEqual([]);
  });
});
