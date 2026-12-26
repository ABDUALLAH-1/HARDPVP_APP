import { describe, expect, it } from 'vitest';
import { applySectionPatch, OPTIONAL_SECTION_FIELDS, validateSectionPatch } from '../api/validation.js';
import { defaultSections } from '../db/models/GuildConfig.js';

const ID = '333333333333333333';
const defaults = defaultSections() as Record<string, Record<string, unknown>>;

const PICKERS: Array<[string, string]> = [
  ['security', 'logChannelId'],
  ['players', 'linkedRoleId'],
  ['ranks', 'channelId'],
];

describe('saving plugin settings on a server that never set them', () => {
  it.each(PICKERS)('%s.%s can be set', (section, field) => {
    const shape = defaults[section];
    const optional = OPTIONAL_SECTION_FIELDS[section];
    expect(validateSectionPatch(shape, { ...shape, [field]: ID }, optional)).toBeNull();
  });

  it('a picker only accepts a Discord ID', () => {
    const res = validateSectionPatch(defaults.ranks, { channelId: 'general' }, OPTIONAL_SECTION_FIELDS.ranks);
    expect(res).toMatchObject({ error: 'INVALID_FIELD_TYPE', field: 'channelId' });
  });

  it('settings that do not exist are still refused', () => {
    const res = validateSectionPatch(defaults.ranks, { nope: ID }, OPTIONAL_SECTION_FIELDS.ranks);
    expect(res).toMatchObject({ error: 'UNKNOWN_FIELD', field: 'nope' });
  });

  it('an emptied picker removes the stored channel and keeps everything else', () => {
    const existing = { channelId: ID, roles: { gold: ID } };
    expect(applySectionPatch(existing, { channelId: null }, OPTIONAL_SECTION_FIELDS.ranks)).toEqual({
      roles: { gold: ID },
    });
  });

  it('null is kept for settings where null means something', () => {
    const honeypot = { enabled: false, channelId: null };
    expect(applySectionPatch({}, { honeypot, other: null }, OPTIONAL_SECTION_FIELDS.security)).toEqual({
      honeypot,
      other: null,
    });
  });
});
