import { describe, expect, it } from 'vitest';
import { findUnusedSettings } from '../../../scripts/settings-audit.mjs';

/** Every plugin setting must be used by the bot or the API, otherwise it is a switch that does nothing. (The dashboard half is in web/.) */
describe('plugin settings', () => {
  it('every setting is used by the bot or the API', { timeout: 60_000 }, () => {
    expect(findUnusedSettings('server')).toEqual([]);
  });
});
