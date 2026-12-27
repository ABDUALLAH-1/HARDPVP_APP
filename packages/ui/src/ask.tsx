import { useState, type ReactNode } from 'react';
import { Quiet } from './bits.tsx';
import { Dialog } from './controls.tsx';

/** A question with one answer button. It stays open when the answer did not go through. */
export function Ask({
  title,
  button,
  danger,
  ready = true,
  onSend,
  onClose,
  children,
}: { title: string; button: string; danger?: boolean; ready?: boolean; onSend: () => Promise<boolean>; onClose: () => void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog onClose={onClose} title={title}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void onSend().then((ok) => (ok ? onClose() : setBusy(false)));
        }}
      >
        {children}
        <Quiet danger={!!danger} type="submit" disabled={busy || !ready}>
          {button}
        </Quiet>
      </form>
    </Dialog>
  );
}
