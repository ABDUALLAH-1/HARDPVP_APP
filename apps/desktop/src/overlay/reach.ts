import { useEffect } from 'react';
import { platform, type Reach } from '../platform.ts';
import { preferences } from '../preferences.ts';

/** Everything that takes clicks. Around these, the mouse belongs to the game. */
const PANELS = '[data-panel], .modal__dialog, .select__popover';
const WRITING = 'input:is(:not([type]), [type=text], [type=datetime-local]):not([readonly]), textarea, [data-writing]';
const NOTHING: Reach = { panels: [], keyboard: false };
const EVERY_MS = 60;

/** An open dialog puts the focus back in its text box after we take it out. Until the next click that does not count as writing. */
let released = false;
const writing = (): boolean => !released && (document.activeElement?.matches(WRITING) ?? false);
const letGo = () => {
  released = true;
  (document.activeElement as HTMLElement | null)?.blur();
};

function measure(): Reach {
  const scale = devicePixelRatio;
  const panels = [...document.querySelectorAll(PANELS)]
    .map((panel) => panel.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r): Reach['panels'][number] => [Math.floor(r.left * scale), Math.floor(r.top * scale), Math.ceil(r.width * scale), Math.ceil(r.height * scale)]);
  const alwaysTake = !preferences.get().keepPlaying && panels.length > 0;
  return { panels, keyboard: alwaysTake || writing() };
}

/**
 * Keeps Windows informed about where the panels are and whether the player is writing, so the game keeps
 * every key and click that is not meant for us.
 */
export function useReach(visible: boolean): void {
  useEffect(() => {
    let last = '';
    const tell = (reach: Reach) => {
      const text = JSON.stringify(reach);
      if (text === last) return;
      last = text;
      void platform.setReach(reach);
    };
    // An overlay that shows nothing must never hold on to the mouse.
    if (!visible) return tell(NOTHING);
    tell(measure());
    const timer = setInterval(() => tell(measure()), EVERY_MS);
    return () => clearInterval(timer);
  }, [visible]);

  useEffect(() => {
    // Enter and Escape finish writing, and so does a click back into the game.
    const finish = (e: KeyboardEvent) => {
      if (writing() && (e.key === 'Escape' || (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)))) setTimeout(letGo);
    };
    const start = () => (released = false);
    addEventListener('pointerdown', start, true);
    addEventListener('keydown', finish);
    addEventListener('blur', letGo);
    return () => {
      removeEventListener('pointerdown', start, true);
      removeEventListener('keydown', finish);
      removeEventListener('blur', letGo);
    };
  }, []);
}
