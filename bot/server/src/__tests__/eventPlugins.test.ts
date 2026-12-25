import { describe, it, expect } from 'vitest';
import { evaluateReportThreshold } from '../bot/plugins/reports.js';

describe('Event plugins logic', () => {
  it('evaluates report queue threshold and auto-delete threshold cleanly without off-by-one', () => {
    expect(
      evaluateReportThreshold({
        distinctReporterCount: 2,
        requireMultipleReports: true,
        queueThreshold: 3,
        autoDeleteEnabled: true,
        autoDeleteThreshold: 3,
      })
    ).toEqual({ shouldQueue: false, shouldAutoDelete: false });

    expect(
      evaluateReportThreshold({
        distinctReporterCount: 3,
        requireMultipleReports: true,
        queueThreshold: 3,
        autoDeleteEnabled: true,
        autoDeleteThreshold: 3,
      })
    ).toEqual({ shouldQueue: true, shouldAutoDelete: true });
  });
});
