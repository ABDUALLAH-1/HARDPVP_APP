import { isChoiceQuestion } from '@rockhard/shared';
import { tx } from '../i18n/tx.js';

/** A question of a Ban Appeal, as its editor and its public page use it. */
export interface EditableQuestion {
  id: string;
  type: string;
  title: string;
  description?: string;
  required?: boolean;
  options?: string[];
  allowMultiple?: boolean;
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
}

/** Switches a question to another type, keeping only the settings that type uses. */
export function withType<Q extends EditableQuestion, T extends Q['type']>(question: Q, type: T): Q {
  const next: Q = { ...question, type };
  if (isChoiceQuestion(type))
    next.options ??= [tx('Option {number}', { number: 1 }), tx('Option {number}', { number: 2 })];
  else delete next.options;
  if (type === 'checkboxes') next.allowMultiple ??= true;
  else delete next.allowMultiple;
  if (type === 'linear_scale') {
    next.scaleMin ??= 1;
    next.scaleMax ??= 5;
  } else {
    delete next.scaleMin;
    delete next.scaleMax;
    delete next.scaleMinLabel;
    delete next.scaleMaxLabel;
  }
  return next;
}
