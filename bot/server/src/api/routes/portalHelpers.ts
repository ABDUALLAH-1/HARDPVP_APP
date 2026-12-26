import { allowsSeveral, isBoxQuestion, isChoiceQuestion, type BanAppealQuestion } from '@rockhard/shared';
import { isPlainObject, jsonSize } from '../validation.js';

const MAX_ANSWER_CHARS = 4000;
const MAX_ANSWER_ITEMS = 50;
const MAX_ANSWERS_BYTES = 64 * 1024;

interface AnswerProblem {
  error: string;
  message: string;
  questionId?: string;
}

/** What is wrong with a non-empty answer, or null. */
function answerProblem(q: BanAppealQuestion, values: string[]): Omit<AnswerProblem, 'questionId'> | null {
  const [value = ''] = values;
  if (isChoiceQuestion(q.type)) {
    const known = values.every((v) => q.options?.includes(v));
    return known && (values.length === 1 || allowsSeveral(q))
      ? null
      : { error: 'INVALID_CHOICE', message: `Please pick one of the choices for "${q.title}".` };
  }
  if (q.type === 'linear_scale') {
    const n = Number(value);
    return Number.isInteger(n) && n >= (q.scaleMin ?? 1) && n <= (q.scaleMax ?? 5)
      ? null
      : { error: 'INVALID_CHOICE', message: `Please pick a number on the scale for "${q.title}".` };
  }
  if (q.minLength && value.trim().length < q.minLength) {
    return { error: 'ANSWER_TOO_SHORT', message: `"${q.title}" needs at least ${q.minLength} characters.` };
  }
  if (q.maxLength && value.length > q.maxLength) {
    return { error: 'ANSWER_TOO_LONG', message: `"${q.title}" can have at most ${q.maxLength} characters.` };
  }
  return null;
}

/** Keeps the answers that belong to the Ban Appeal and checks each one; returns the first problem found. */
export function sanitizeAnswers(
  questions: BanAppealQuestion[],
  raw: unknown
): { answers: Record<string, string | string[]> } | AnswerProblem {
  if (raw !== undefined && !isPlainObject(raw)) {
    return { error: 'INVALID_ANSWERS', message: 'The answers could not be read.' };
  }
  const input = (raw ?? {}) as Record<string, unknown>;
  if (jsonSize(input) > MAX_ANSWERS_BYTES) {
    return { error: 'ANSWERS_TOO_LARGE', message: 'Your answers are too long.' };
  }

  const answers: Record<string, string | string[]> = {};
  for (const q of questions) {
    if (isBoxQuestion(q.type)) continue;
    const given = input[q.id];
    const list = (Array.isArray(given) ? given : given === undefined || given === null ? [] : [given]).map(String);
    const values = list.filter((v) => v.trim());
    if (values.length === 0) {
      if (q.required) {
        return { error: 'REQUIRED_QUESTION_MISSING', message: `Please answer "${q.title}".`, questionId: q.id };
      }
      continue;
    }
    if (values.length > MAX_ANSWER_ITEMS || values.some((v) => v.length > MAX_ANSWER_CHARS)) {
      return { error: 'ANSWER_TOO_LONG', message: `The answer to "${q.title}" is too long.`, questionId: q.id };
    }
    const problem = answerProblem(q, values);
    if (problem) return { ...problem, questionId: q.id };
    answers[q.id] = Array.isArray(given) ? values : values[0]!;
  }
  return { answers };
}

export function checkAppealEligibility(params: {
  banReason: string;
  bannedReasonSnippets: string[];
  isTemporaryBan: boolean;
  allowTempAppeals: boolean;
  banDurationDays: number | null;
  minTempBanDays: number;
  allowMultipleAppeals: boolean;
  cooldownDays: number;
  previousAppeals: Array<{ createdAt: Date; status?: string }>;
}): {
  eligible: boolean;
  reasonCode?:
    'BLOCKED_BAN_REASON' | 'TEMP_BAN_NOT_ALLOWED' | 'TEMP_BAN_TOO_SHORT' | 'ALREADY_APPEALED' | 'COOLDOWN_ACTIVE';
  message?: string;
} {
  const lowerReason = (params.banReason || '').toLowerCase();
  const matchedSnippet = params.bannedReasonSnippets.find(
    (s) => s.trim() && lowerReason.includes(s.trim().toLowerCase())
  );
  if (matchedSnippet) {
    return {
      eligible: false,
      reasonCode: 'BLOCKED_BAN_REASON',
      message: 'This ban is marked non-appealable based on your ban reason.',
    };
  }

  if (params.isTemporaryBan) {
    if (!params.allowTempAppeals) {
      return {
        eligible: false,
        reasonCode: 'TEMP_BAN_NOT_ALLOWED',
        message: 'Temporary bans cannot be appealed on this server.',
      };
    }
    if (params.banDurationDays !== null && params.banDurationDays < params.minTempBanDays) {
      return {
        eligible: false,
        reasonCode: 'TEMP_BAN_TOO_SHORT',
        message: `Only temporary bans of at least ${params.minTempBanDays} days can be appealed.`,
      };
    }
  }

  if (!params.allowMultipleAppeals && params.previousAppeals.length > 0) {
    return {
      eligible: false,
      reasonCode: 'ALREADY_APPEALED',
      message: 'You have already submitted an appeal for this server.',
    };
  }

  if (params.cooldownDays > 0 && params.previousAppeals.length > 0) {
    const latestMs = Math.max(...params.previousAppeals.map((a) => new Date(a.createdAt).getTime()));
    const waitMs = params.cooldownDays * 86_400_000;
    if (Date.now() - latestMs < waitMs) {
      return {
        eligible: false,
        reasonCode: 'COOLDOWN_ACTIVE',
        message: `Please wait ${params.cooldownDays} days between ban appeals.`,
      };
    }
  }

  return { eligible: true };
}
