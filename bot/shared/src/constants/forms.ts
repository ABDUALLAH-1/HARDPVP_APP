/** Question types for Ban Appeals. The editor, the public page and the validation all read these. */
export const APPEAL_QUESTION_TYPES = [
  { type: 'short_answer', label: 'Short Answer' },
  { type: 'long_answer', label: 'Long Answer' },
  { type: 'multiple_choice', label: 'Multiple Choice (pick one)' },
  { type: 'checkboxes', label: 'Checkboxes (pick several)' },
  { type: 'dropdown', label: 'Dropdown' },
  { type: 'linear_scale', label: 'Scale' },
  { type: 'info_box', label: 'Info Box' },
  { type: 'warning_box', label: 'Warning Box' },
  { type: 'danger_box', label: 'Danger Box' },
] as const;

const BOX_TYPES: readonly string[] = ['info_box', 'warning_box', 'danger_box'];
const CHOICE_TYPES: readonly string[] = ['multiple_choice', 'checkboxes', 'dropdown'];

/** Boxes only show text; they have no answer. */
export const isBoxQuestion = (type: string) => BOX_TYPES.includes(type);
export const isChoiceQuestion = (type: string) => CHOICE_TYPES.includes(type);
/** Whether the answer is a list. */
export const allowsSeveral = (q: { type: string; allowMultiple?: boolean }) =>
  q.type === 'checkboxes' && q.allowMultiple !== false;
