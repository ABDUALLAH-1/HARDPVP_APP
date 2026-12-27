import { useEffect, useRef, useState } from 'react';
import { api } from '../net/api.ts';
import { usePreferences } from '../preferences.ts';
import { useApp } from '../state.ts';
import { Mark } from '@hardpvp/brand/logo';
import { Rich, mark } from '@hardpvp/ui';

const LONGEST_MS = 8_000;
const SHORTEST_MS = 1_400;

const picture = (url: string): Promise<void> =>
  new Promise((resolve) => {
    if (!url) return resolve();
    const image = new Image();
    image.onload = image.onerror = () => resolve();
    image.src = url;
  });

/** Fetches everything a match will need, so nothing pops in later. Never blocks play for long. */
export function Loading({ onReady }: { onReady: () => void }) {
  const [progress, setProgress] = useState(0);
  const { menuKey } = usePreferences();
  const done = useRef(onReady);
  done.current = onReady;

  useEffect(() => {
    let left = false;
    const jobs: Promise<unknown>[] = [
      document.fonts.ready,
      document.fonts.load("italic 800 40px 'Saira Variable'", '0123456789'),
      import('livekit-client'),
      new Promise((resolve) => setTimeout(resolve, SHORTEST_MS)),
      picture(useApp.getState().me?.card?.avatarUrl ?? ''),
      picture(useApp.getState().me?.card?.bodyUrl ?? ''),
      api
        .get<{ arenas: { imageUrl: string }[] }>('/v1/arenas')
        .then(({ arenas }) => Promise.all(arenas.map((a) => picture(a.imageUrl))))
        .catch(() => {}),
      ...useApp.getState().friends.friends.map((f) => picture(f.avatarUrl)),
      ...useApp.getState().friends.friends.filter((f) => f.presence !== 'offline').map((f) => picture(f.bodyUrl)),
    ];
    let finished = 0;
    for (const job of jobs) {
      void Promise.resolve(job)
        .catch(() => {})
        .then(() => !left && setProgress(++finished / jobs.length));
    }
    const limit = new Promise((resolve) => setTimeout(resolve, LONGEST_MS));
    void Promise.race([Promise.allSettled(jobs), limit]).then(() => {
      if (left) return;
      setProgress(1);
      setTimeout(() => !left && done.current(), 450);
    });
    return () => {
      left = true;
    };
  }, []);

  return (
    <div className="stage solid" role="status">
      <div className="loader">
        <Mark fill="rgba(255,255,255,.13)" />
        <div style={{ clipPath: `inset(${100 - progress * 100}% 0 0 0)` }}>
          <Mark />
        </div>
      </div>
      <p className="soft row" style={{ gap: '.5rem' }}>
        <Rich
          text={mark('Getting the maps ready. Press {key} in the game to open the menu.')}
          parts={{ key: <span className="key">{menuKey}</span> }}
        />
      </p>
    </div>
  );
}
