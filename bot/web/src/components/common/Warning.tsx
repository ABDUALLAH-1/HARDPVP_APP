import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

/** Something staff have to know before the settings below it can work. */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 border-s-2 border-warning bg-warning/10 p-4 text-sm">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <p>{children}</p>
    </div>
  );
}
