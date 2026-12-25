import React from 'react';

/** How far a job that runs on its own has come. */
export function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={done}
      aria-valuemax={total}
      className="h-2 w-full overflow-hidden rounded-full bg-surface-tertiary"
    >
      <div
        className="h-full rounded-full bg-accent transition-[width]"
        style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }}
      />
    </div>
  );
}
