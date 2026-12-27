import { useCallback, useEffect, useRef, useState } from 'react';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  reload: () => void;
}

/** Loads something when the key changes, and again every `everyMs` when given. */
export function useLoad<T>(key: string, load: () => Promise<T>, everyMs?: number): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key, data: null, error: null });
  const latest = useRef(load);
  latest.current = load;
  const run = useCallback(() => {
    let cancelled = false;
    latest.current().then(
      (data) => !cancelled && setState({ key, data, error: null }),
      (error: Error) => !cancelled && setState((old) => ({ key, data: old.key === key ? old.data : null, error: error.message })),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  useEffect(() => {
    const cancel = run();
    if (!everyMs) return cancel;
    const timer = setInterval(run, everyMs);
    return () => {
      cancel();
      clearInterval(timer);
    };
  }, [run, everyMs]);
  return { data: state.key === key ? state.data : null, error: state.error, reload: () => void run() };
}
