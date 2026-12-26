import { APPEAL_QUESTION_TYPES, BanAppealConfigSchema } from '@rockhard/shared';
import { describe, expect, it } from 'vitest';
import { withType } from '../lib/formDraft.js';

const question = { id: 'q1', type: 'long_answer', title: 'Why?' };

describe('what the Ban Appeal editor sends can be saved', () => {
  it.each(APPEAL_QUESTION_TYPES.map((t) => t.type))('a %s question', (type) => {
    const questions = [withType(question, type)];
    expect(BanAppealConfigSchema.partial().safeParse({ questions }).success).toBe(true);
  });

  it('choice questions start with choices, and lose them when they become text', () => {
    const choice: { options?: string[] } & typeof question = withType(question, 'dropdown');
    expect(choice.options!.length).toBeGreaterThan(1);
    expect(withType(choice, 'long_answer').options).toBeUndefined();
  });
});
