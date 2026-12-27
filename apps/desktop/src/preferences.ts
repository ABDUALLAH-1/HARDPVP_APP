import type { Language } from '@hardpvp/ui';
import { useSyncExternalStore } from 'react';

/** Choices that belong to this computer. Both windows read the same copy. */
export interface Preferences {
  language: Language;
  menuKey: string;
  staffKey: string;
  talkKey: string;
  voiceOn: boolean;
  voiceMode: 'push' | 'open';
  microphone: string;
  speaker: string;
  voiceVolume: number;
  soundVolume: number;
  hudScale: number;
  hudTop: number;
  /** The game keeps the keyboard while something is open. */
  keepPlaying: boolean;
  showHud: boolean;
  showFeed: boolean;
  /** Shows what they do in HARDPVP on their Discord profile. */
  discordActivity: boolean;
  /** Low-performance mode, for computers that struggle to draw the overlay over the game. */
  light: boolean;
  /** They were told about it once, which is enough. */
  lightOffered: boolean;
  /** Volume per player id, 0 to 2. Missing means 1. */
  playerVolume: Record<string, number>;
}

const KEY = 'preferences';
const defaults: Preferences = {
  language: navigator.language.startsWith('ar') ? 'ar' : 'en',
  menuKey: 'F1',
  staffKey: 'F6',
  talkKey: 'V',
  voiceOn: true,
  voiceMode: 'push',
  microphone: 'default',
  speaker: 'default',
  voiceVolume: 1,
  soundVolume: 0.6,
  hudScale: 1,
  hudTop: 12,
  keepPlaying: true,
  showHud: true,
  showFeed: true,
  discordActivity: true,
  light: false,
  lightOffered: false,
  playerVolume: {},
};

function read(): Preferences {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

let current = read();
const listeners = new Set<() => void>();
const announce = () => listeners.forEach((listener) => listener());

addEventListener('storage', (event) => {
  if (event.key !== KEY) return;
  current = read();
  announce();
});

export const preferences = {
  get: (): Preferences => current,
  set(change: Partial<Preferences>): void {
    current = { ...current, ...change };
    localStorage.setItem(KEY, JSON.stringify(current));
    announce();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const usePreferences = (): Preferences => useSyncExternalStore(preferences.subscribe, preferences.get);
