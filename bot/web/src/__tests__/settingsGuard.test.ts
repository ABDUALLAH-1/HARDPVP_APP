import { describe, expect, it } from 'vitest';
import { findUnusedSettings } from '../../../scripts/settings-audit.mjs';

/** Every plugin setting must have a control on the dashboard. (The bot half is in server/.) */
describe('plugin settings', () => {
  it('every setting has a control on the dashboard', { timeout: 60_000 }, () => {
    expect(findUnusedSettings('web')).toEqual([]);
  });
});
