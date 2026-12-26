import type { BanAppealQuestion } from '@rockhard/shared';
import { describe, expect, it } from 'vitest';
import { sanitizeAnswers } from '../api/routes/portalHelpers.js';

const check = (question: object, answer: unknown) =>
  sanitizeAnswers([{ id: 'q', type: 'short_answer', title: 'Question', ...question } as BanAppealQuestion], {
    q: answer,
  });

describe('answers in a Ban Appeal', () => {
  it('respect the length limits', () => {
    expect(check({ minLength: 5 }, 'abc')).toMatchObject({ error: 'ANSWER_TOO_SHORT' });
    expect(check({ maxLength: 2 }, 'abc')).toMatchObject({ error: 'ANSWER_TOO_LONG' });
  });

  it.each(['dropdown', 'multiple_choice', 'checkboxes'])('%s only accepts the choices offered', (type) => {
    const question = { type, options: ['Red', 'Blue'] };
    expect(check(question, type === 'checkboxes' ? ['Red'] : 'Red')).toHaveProperty('answers');
    expect(check(question, type === 'checkboxes' ? ['Green'] : 'Green')).toMatchObject({ error: 'INVALID_CHOICE' });
  });

  it('several answers only where several are allowed', () => {
    const options = ['Red', 'Blue'];
    expect(check({ type: 'checkboxes', options }, ['Red', 'Blue'])).toHaveProperty('answers');
    expect(check({ type: 'multiple_choice', options }, ['Red', 'Blue'])).toMatchObject({ error: 'INVALID_CHOICE' });
  });

  it('a scale only accepts its own numbers', () => {
    const scale = { type: 'linear_scale', scaleMin: 1, scaleMax: 5 };
    expect(check(scale, '5')).toHaveProperty('answers');
    expect(check(scale, '6')).toMatchObject({ error: 'INVALID_CHOICE' });
  });

  it('an optional question may stay empty whatever its type', () => {
    for (const type of ['dropdown', 'checkboxes', 'linear_scale']) {
      expect(check({ type, options: ['A'] }, type === 'checkboxes' ? [] : '')).toHaveProperty('answers');
    }
  });

  it('a missing required answer names the question', () => {
    expect(check({ required: true }, '')).toMatchObject({ message: 'Please answer "Question".' });
  });
});
