import React from 'react';

/** How far a job that runs on its own has come. */
export function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={done}
      aria-valuemax={total}
      className="h-3 w-full -skew-x-[25.7deg] overflow-hidden bg-surface-tertiary"
    >
      <div
        className="h-full bg-(image:--brand) transition-[width]"
        style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }}
      />
    </div>
  );
}
