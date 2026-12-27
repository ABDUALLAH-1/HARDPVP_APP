import type { ReportKind } from '@hardpvp/shared';
import { mark } from './texts.ts';

export const REPORT_NAME: Record<ReportKind, string> = {
  cheating: mark('Cheating'),
  toxic: mark('Insults or bad behaviour'),
  rules: mark('Breaking the rules'),
  trading: mark('Trading wins'),
  other: mark('Something else'),
};
