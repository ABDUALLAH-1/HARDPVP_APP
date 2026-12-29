import { BRAND } from '@hardpvp/brand';
import { mark, t } from '@hardpvp/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { preferences, usePreferences } from '../preferences.ts';
import { loadFiles, type Files } from './film/files.ts';
import type { Film } from './film/film.ts';
import { loadMusic, type Music } from './film/music.ts';
import { AWAKE, BLACK, END, HOLD, WAKE, bar } from './film/times.ts';

const SEGMENTS = 24;
/** Files that take longer than this after the film go on in the background. */
const OVERTIME_S = 60;
/** The film starts without its sound, or the sound without the film, rather than keep somebody waiting. */
const PATIENCE_MS = 8_000;
const TIPS = [
  mark('The app cannot see which gun was used. If a rival breaks the rules, report them from the match page.'),
  mark('Your first Ranked match of the day gives extra Hard Stars.'),
  mark('Pick your arena early: a draw decides between the two picks.'),
  mark('Leaving the fight area can cost you the round.'),
  mark('Make a party with friends to play on one team.'),
];
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

interface Shown {
  look: string;
  percent: number;
  line: string;
  time: string;
  tip: number;
}

/**
 * The film before the first Match, while the files come in. It always runs to its end, so the wait is the same for
 * everybody, and it repeats a part when the files take longer. `onWake` is when the menu may show behind it.
 */
export function Loading({ onWake, onDone }: { onWake: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const tell = useRef({ onWake, onDone });
  tell.current = { onWake, onDone };
  const { soundVolume } = usePreferences();
  const music = useRef<Music | null>(null);
  const [shown, setShown] = useState<Shown>({ look: '', percent: 0, line: '', time: '', tip: 0 });

  useEffect(() => music.current?.volume(soundVolume), [soundVolume]);

  useEffect(() => {
    let left = false;
    let film: Film | null = null;
    let request = 0;
    let running = false;
    let files: Files = { done: 0, all: 1, what: '' };
    loadFiles((now) => (files = now));
    const { light } = preferences.get();
    const calm = light || matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ready = Promise.allSettled([
      import('./film/film.ts')
        .then(({ makeFilm }) => makeFilm(canvas.current!, light ? 0.6 : 1.5))
        .then((made) => (left ? made.end() : (film = made))),
      loadMusic(preferences.get().soundVolume).then((made) => {
        if (left) return made.end();
        music.current = made;
        made.volume(preferences.get().soundVolume);
        // The film did not wait for it, so it comes in where the film is.
        if (running) made.at(at, holding);
      }),
    ]);
    const resize = new ResizeObserver(() => film?.size(innerWidth, innerHeight));
    resize.observe(root.current!);

    /** Seconds into the music. It jumps back when a part repeats, `wall` does not. */
    let at = 0;
    let wall = 0;
    let overtime = 0;
    let last = 0;
    let behind = 0;
    let holding = true;
    let stage: 'film' | 'shot' | 'wake' = 'film';
    let before: Shown | null = null;

    const frame = (now: number) => {
      if (left) return;
      request = requestAnimationFrame(frame);
      const passed = (now - last) / 1_000;
      last = now;
      at += passed;
      wall += passed;
      const late = files.done < files.all && overtime < OVERTIME_S;
      if (late && at >= HOLD.to && stage === 'film') {
        at = HOLD.from + ((at - HOLD.from) % (HOLD.to - HOLD.from));
        overtime ||= 0.01;
      }
      if (overtime > 0 && late) overtime += passed;
      if (holding && !late) {
        holding = false;
        music.current?.go();
      }
      // Coming back to a window that stood still, the sound has to find its place again.
      if (passed > 1 && at < END) music.current?.at(at, holding);
      if (at >= END && stage === 'film') {
        stage = 'shot';
        if (at < AWAKE) music.current?.at(at, false);
      }
      if (at >= WAKE && stage === 'shot') {
        stage = 'wake';
        tell.current.onWake();
      }
      if (at >= AWAKE) {
        left = true;
        tell.current.onDone();
        return;
      }

      if (at < BLACK) {
        film?.draw(at, wall, calm);
        // Fewer pixels, never fewer frames.
        if (passed < 0.5) behind = passed > 0.021 ? behind + passed : Math.max(0, behind - passed * 0.7);
        if (behind > 0.45) {
          behind = 0;
          film?.ease();
        }
      }
      if (stage === 'wake') {
        // A blink first, then the eyes open.
        const s = at - WAKE;
        const lid = calm ? smooth(s / 1.2) : s < 0.62 ? smooth((s - 0.05) / 0.4) * 0.2 * (1 - smooth((s - 0.42) / 0.2)) : 0.02 + 0.98 * smooth((s - 0.68) / 0.74) ** 2;
        root.current?.style.setProperty('--lid', `${(lid * 150).toFixed(2)}%`);
        root.current?.style.setProperty('--wide', `${(60 + lid * 110).toFixed(2)}%`);
      }
      const share = Math.min(1, (overtime > 0 ? Math.max(at, HOLD.to) : at) / END);
      [...bars.current!.children].forEach((segment, i) =>
        (segment as HTMLElement).style.setProperty('--f', Math.min(1, Math.max(0, share * SEGMENTS - i)).toFixed(2)),
      );
      const next: Shown = {
        look: [
          film ? '' : 'plain',
          at >= 1 && 'logo-in',
          film && at >= bar(-7) - 0.25 && at < HOLD.from && 'logo-corner',
          film && at >= HOLD.from && 'logo-back',
          film && at >= bar(17) && 'logo-out',
          overtime > 0 && late && 'over',
          at >= END && 'shot',
          at >= BLACK && 'black',
          at >= WAKE && 'wake',
        ]
          .filter(Boolean)
          .join(' '),
        percent: Math.floor(share * 100),
        line: files.done < files.all ? `${t(files.what)} (${files.done}/${files.all})` : t('Everything is ready'),
        time: overtime > 0 && late ? t('Overtime {time}', { time: clock(overtime) }) : t('Time left {time}', { time: clock(Math.max(0, Math.ceil(END - at))) }),
        tip: Math.floor(wall / 9) % TIPS.length,
      };
      if (!before || Object.keys(next).some((key) => next[key as keyof Shown] !== before![key as keyof Shown])) setShown((before = next));
    };
    void Promise.race([ready, new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]).then(() => {
      if (left) return;
      last = performance.now();
      running = true;
      music.current?.at(0, true);
      request = requestAnimationFrame(frame);
    });
    return () => {
      left = true;
      cancelAnimationFrame(request);
      resize.disconnect();
      film?.end();
      // The end of the last sound may still be ringing.
      const sound = music.current;
      music.current = null;
      if (sound) setTimeout(sound.end, stage === 'wake' ? 2_500 : 0);
    };
  }, []);

  const { look, percent, line, time, tip } = shown;
  return (
    <div className={`film ${look}`} ref={root}>
      <Logo />
      <canvas ref={canvas} aria-hidden />
      <i className="floor" />
      <div className="foot">
        <div className="row between">
          <p className="tip">{t(TIPS[tip]!)}</p>
          <b className="score num">{percent}%</b>
        </div>
        <div className="bars tall" ref={bars} role="progressbar" aria-label={t('Loading')} aria-valuenow={percent}>
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <i key={i} style={{ '--n': i, '--c': `color-mix(in oklab, var(--ice) ${Math.round((i / (SEGMENTS - 1)) * 100)}%, ${BRAND.deep})` } as React.CSSProperties} />
          ))}
        </div>
        <div className="row between soft num">
          <span>{line}</span>
          <span>{time}</span>
        </div>
      </div>
      {/* The licence of the model asks for this line. */}
      <small className="credit" dir="ltr" translate="no">
        {CREDIT}
      </small>
    </div>
  );
}
const CREDIT = 'Beretta M9 by emran.bayati, CC BY 4.0, modified';

/** The wordmark, drawn letter by letter. */
function Logo() {
  const id = useId();
  const { viewBox, transform, h, path } = BRAND.wordmark;
  // One path holds everything after the H, and starts with its last letter.
  const [d, a, r, ...rest] = path.split(/(?<=z)\s*(?=M)/);
  return (
    <div className="logo">
      <svg viewBox={viewBox} role="img" aria-label="HARDPVP">
        <linearGradient id={`${id}h`}>
          <stop stopColor={BRAND.deep} />
          <stop offset="1" stopColor={BRAND.ice} />
        </linearGradient>
        <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0">
          <stop offset=".25" stopColor={BRAND.ice} />
          <stop offset=".85" stopColor={BRAND.deep} />
        </linearGradient>
        <g transform={transform}>
          {[h, a, r, d, rest.join(' ')].map((shape, i) => {
            const paint = `url(#${id}${i === 0 ? 'h' : 't'})`;
            return <path key={i} d={shape} pathLength={1} stroke={paint} fill={paint} style={{ '--i': i } as React.CSSProperties} />;
          })}
        </g>
      </svg>
    </div>
  );
}
