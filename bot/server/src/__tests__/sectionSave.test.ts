import { describe, expect, it } from 'vitest';
import { applySectionPatch, OPTIONAL_SECTION_FIELDS, validateSectionPatch } from '../api/validation.js';
import { GuildConfigModel } from '../db/models/GuildConfig.js';

const ID = '333333333333333333';
const defaults = new GuildConfigModel({ _id: 'defaults' }).toObject() as unknown as Record<
  string,
  Record<string, unknown>
>;

const PICKERS: Array<[string, string]> = [
  ['automod', 'logChannelId'],
  ['banAppeal', 'logChannelId'],
  ['logging', 'defaultChannelId'],
  ['moderation', 'modlogChannelId'],
  ['moderation', 'mutedRoleId'],
  ['report', 'queueChannelId'],
];

describe('saving plugin settings on a server that never set them', () => {
  it.each(PICKERS)('%s.%s can be set', (section, field) => {
    const shape = defaults[section];
    const optional = OPTIONAL_SECTION_FIELDS[section];
    expect(validateSectionPatch(shape, { ...shape, [field]: ID }, optional)).toBeNull();
  });

  it('banAppeal.vanitySlug can be set', () => {
    const patch = { vanitySlug: 'my-server' };
    expect(validateSectionPatch(defaults.banAppeal, patch, OPTIONAL_SECTION_FIELDS.banAppeal)).toBeNull();
  });

  it('a picker only accepts a Discord ID', () => {
    const res = validateSectionPatch(defaults.report, { queueChannelId: 'general' }, OPTIONAL_SECTION_FIELDS.report);
    expect(res).toMatchObject({ error: 'INVALID_FIELD_TYPE', field: 'queueChannelId' });
  });

  it('settings that do not exist are still refused', () => {
    const res = validateSectionPatch(defaults.report, { nope: ID }, OPTIONAL_SECTION_FIELDS.report);
    expect(res).toMatchObject({ error: 'UNKNOWN_FIELD', field: 'nope' });
  });

  it('an emptied picker removes the stored channel and keeps everything else', () => {
    const existing = { queueChannelId: ID, autoDeleteThreshold: 5 };
    expect(applySectionPatch(existing, { queueChannelId: null }, OPTIONAL_SECTION_FIELDS.report)).toEqual({
      autoDeleteThreshold: 5,
    });
  });

  it('null is kept for settings where null means something', () => {
    const existing = { defaultMuteDurationMs: 60_000 };
    expect(applySectionPatch(existing, { defaultMuteDurationMs: null }, OPTIONAL_SECTION_FIELDS.moderation)).toEqual({
      defaultMuteDurationMs: null,
    });
  });
});
