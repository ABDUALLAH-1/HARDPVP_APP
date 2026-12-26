import { describe, expect, it } from 'vitest';
import { parsePoll } from '../bot/commands/events.js';

describe('/poll', () => {
  it('reads the question, answers, emojis, and the time', () => {
    expect(parsePoll('3d Pizza or burger? | 🍕 Pizza | 🍔 Burger')).toEqual({
      question: { text: 'Pizza or burger?' },
      answers: [
        { text: 'Pizza', emoji: '🍕' },
        { text: 'Burger', emoji: '🍔' },
      ],
      duration: 72,
      allowMultiselect: false,
    });
    expect(parsePoll('Yes? | 👍 | <:no:123456789012345678> No')!.answers).toEqual([
      { text: '👍' },
      { text: 'No', emoji: '<:no:123456789012345678>' },
    ]);
    expect(parsePoll('90m Now? | a | b')!.duration).toBe(2);
  });

  it('never reads the time from the question of a slash command', () => {
    expect(parsePoll('5 days off? | Yes | No', true, null)).toMatchObject({
      question: { text: '5 days off?' },
      duration: 24,
      allowMultiselect: true,
    });
    expect(parsePoll('5 days off? | Yes | No', false, '2d')!.duration).toBe(48);
  });

  it('refuses what Discord would refuse', () => {
    const many = Array.from({ length: 11 }, (_, i) => `a${i}`).join('|');
    for (const bad of [
      '',
      'Only a question',
      'One | answer',
      `Q | ${many}`,
      `Q | ${'x'.repeat(56)} | b`,
      '| a | b',
      '90d Q | a | b',
      '10m Q | a | b',
    ]) {
      expect(parsePoll(bad)).toBeNull();
    }
  });
});
