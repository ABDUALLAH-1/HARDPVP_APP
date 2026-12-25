import { describe, expect, it } from 'vitest';
import { setupChoices, type SetupItem } from '../lib/setupChoices.js';

const item = (key: string, foundId: string | null): SetupItem => ({ key, kind: 'text', name: key, foundId });

describe('what Setup does with each channel and role', () => {
  const items = [item('rules', '1'), item('chat', null), item('clips', '2')];

  it('uses what it found and makes the rest', () => {
    expect(setupChoices(items, {}, false)).toEqual({ rules: '1', chat: 'make', clips: '2' });
  });

  it('follows staff, and never uses one channel twice', () => {
    expect(setupChoices(items, { chat: '2', rules: 'skip' }, false)).toEqual({
      rules: 'skip',
      chat: '2',
      clips: 'make',
    });
  });

  it('does not bring back by itself what is missing after an earlier Setup', () => {
    expect(setupChoices(items, {}, true).chat).toBe('skip');
  });
});
