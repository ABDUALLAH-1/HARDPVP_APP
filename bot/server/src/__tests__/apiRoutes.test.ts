import { describe, it, expect } from 'vitest';
import { checkAppealEligibility } from '../api/routes/portalHelpers.js';

describe('API Portal helpers (Ban Appeal)', () => {
  it('checks ban appeal eligibility against blocked reason snippets, temp bans, and appeal cooldowns', () => {
    const blocked = checkAppealEligibility({
      banReason: 'Spamming NN permanent',
      bannedReasonSnippets: ['nn', 'non-negotiable'],
      isTemporaryBan: false,
      allowTempAppeals: false,
      banDurationDays: null,
      minTempBanDays: 0,
      allowMultipleAppeals: false,
      cooldownDays: 7,
      previousAppeals: [],
    });
    expect(blocked.eligible).toBe(false);
    expect(blocked.reasonCode).toBe('BLOCKED_BAN_REASON');

    const cooldownBlocked = checkAppealEligibility({
      banReason: 'Rule 2',
      bannedReasonSnippets: [],
      isTemporaryBan: false,
      allowTempAppeals: true,
      banDurationDays: null,
      minTempBanDays: 0,
      allowMultipleAppeals: true,
      cooldownDays: 7,
      previousAppeals: [{ createdAt: new Date(Date.now() - 2 * 86_400_000) }],
    });
    expect(cooldownBlocked.eligible).toBe(false);
    expect(cooldownBlocked.reasonCode).toBe('COOLDOWN_ACTIVE');
  });
});
