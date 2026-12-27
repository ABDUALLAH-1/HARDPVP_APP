import { t } from '@hardpvp/ui';
import { useEffect } from 'react';
import { preferences, usePreferences } from '../preferences.ts';
import { notify } from '../state.ts';

const LOOK_EVERY_MS = 20_000;
const LOOK_FOR_MS = 2_000;
/** Below this the overlay visibly stutters. Even a 30 Hz screen stays above it. */
const SLOW_FPS = 24;
const SLOW_LOOKS = 3;
/** A gap this long is a window that was hidden, which says nothing about the computer. */
const HIDDEN_MS = 1_000;

/** Frames a second, or null when the overlay was not on screen all the time. */
export function framesPerSecond(times: readonly number[]): number | null {
  if (times.length < 2) return null;
  for (let i = 1; i < times.length; i++) if (times[i]! - times[i - 1]! > HIDDEN_MS) return null;
  return ((times.length - 1) * 1000) / (times.at(-1)! - times[0]!);
}

/** Offers low-performance mode once when the overlay keeps stuttering in a match. It never turns it on by itself. */
export function useSlowHint(playing: boolean): void {
  const { light, lightOffered } = usePreferences();
  const watching = playing && !light && !lightOffered;
  useEffect(() => {
    if (!watching) return;
    let slow = 0;
    let frame = 0;
    const look = () => {
      cancelAnimationFrame(frame);
      const times: number[] = [];
      const step = (at: number) => {
        times.push(at);
        if (at - times[0]! < LOOK_FOR_MS) {
          frame = requestAnimationFrame(step);
          return;
        }
        const fps = framesPerSecond(times);
        if (fps === null) return;
        slow = fps < SLOW_FPS ? slow + 1 : 0;
        if (slow < SLOW_LOOKS) return;
        preferences.set({ lightOffered: true });
        notify({
          tone: 'info',
          title: t('The overlay runs slowly on this computer'),
          body: t('Low-performance mode in Settings can help.'),
        });
      };
      frame = requestAnimationFrame(step);
    };
    const timer = setInterval(look, LOOK_EVERY_MS);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
    };
  }, [watching]);
}
