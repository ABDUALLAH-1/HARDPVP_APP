import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  cases: [] as Array<Record<string, unknown>>,
  notes: [] as Array<Record<string, unknown>>,
  reviewed: [] as Array<{ createdAt: Date; reviewedAt: Date }>,
}));
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => ({}) }));
vi.mock('../services/caseService.js', () => ({ getUserCases: async () => [...db.cases] }));
vi.mock('../db/models/Moderation.js', () => ({
  MemberNoteModel: { find: () => ({ sort: () => ({ lean: async () => db.notes }) }) },
}));
vi.mock('../db/models/Community.js', () => ({
  BanAppealModel: {
    find: () => ({ sort: () => ({ limit: () => ({ select: () => ({ lean: async () => db.reviewed }) }) }) }),
  },
}));

const { buildModlogsPage } = await import('../bot/plugins/modlogPages.js');
const { appealAppearance, averageTurnaroundDays } = await import('../services/appealPage.js');

describe('/modlogs pages', () => {
  const cfg = (over: object = {}) =>
    ({
      moderation: { showVoidedCases: false, modlogsSortOrder: 'newest', ...over },
      autoPunish: { pointValues: { warn: 1, mute: 2 } },
    }) as never;

  beforeEach(() => {
    db.cases = [
      { caseNumber: 2, action: 'mute', reason: 'loud', voided: false },
      { caseNumber: 1, action: 'warn', reason: 'spam', voided: false },
    ];
    db.notes = [{ noteId: 'n1', authorId: 'mod', content: 'be nice' }];
  });
  const text = async (page: string, over?: object) =>
    (await buildModlogsPage('g', 'u', page as never, cfg(over))).embed!.data.description!;

  it('overview sums up the member', async () => {
    const body = await text('overview');
    expect(body).toContain('**Cases:** 2');
    expect(body).toContain('**Points:** 3');
    expect(body).toContain('**Notes:** 1');
  });
  it('modlogs lists cases in the chosen order', async () => {
    expect((await text('modlogs')).indexOf('#2')).toBeLessThan((await text('modlogs')).indexOf('#1'));
    const oldest = await text('modlogs', { modlogsSortOrder: 'oldest' });
    expect(oldest.indexOf('#1')).toBeLessThan(oldest.indexOf('#2'));
  });
  it('notes shows the notes', async () => {
    expect(await text('notes')).toContain('be nice');
  });
  it('has a button for each page with the open one disabled', async () => {
    const { components } = await buildModlogsPage('g', 'u', 'notes', cfg());
    const row = (
      components![0] as { toJSON: () => { components: Array<{ custom_id: string; disabled?: boolean }> } }
    ).toJSON();
    expect(row.components.map((c) => [c.custom_id, Boolean(c.disabled)])).toEqual([
      ['rh_ml:overview:u', false],
      ['rh_ml:modlogs:u', false],
      ['rh_ml:notes:u', true],
    ]);
  });
});

describe('Ban Appeal page', () => {
  it('fills in the server name and waiting time', async () => {
    const shown = await appealAppearance(
      { id: 'g', name: 'Night Town', memberCount: 1 } as never,
      {
        appearance: { title: 'Appeal, {server.name}', description: 'About {appealTurnover} day(s).' },
        turnaroundMode: 'manual',
        turnaroundDays: 4,
      } as never
    );
    expect(shown).toMatchObject({ title: 'Appeal, Night Town', description: 'About 4 day(s).' });
  });

  it('the automatic waiting time is the average of past reviews, rounded up', async () => {
    const day = 86_400_000;
    const at = (d: number) => ({ createdAt: new Date(0), reviewedAt: new Date(d * day) });
    db.reviewed = [at(1), at(2), at(4)];
    expect(await averageTurnaroundDays('g', 9)).toBe(3);
    db.reviewed = [];
    expect(await averageTurnaroundDays('g', 9)).toBe(9);
  });
});
