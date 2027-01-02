import type { Clicking, Found, Program } from '@hardpvp/shared';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export interface GameState {
  /** Roblox has a window open. */
  running: boolean;
  /** Roblox, or our own overlay on top of it, is what the player is looking at. */
  focused: boolean;
}
export interface Keys {
  menu: string;
  /** Empty for a player without Staff Access: the key then stays with the game. */
  staff: string;
  talk: string;
}
/** What stands between this computer and the backend. Mirrors `why_offline` in browser.rs. */
export type Obstacle = 'address' | 'slow' | 'secure' | 'blocked' | 'answers';
export type Update = { version: string } | null;

/** Mirrors `Reach` in game.rs. */
export interface Reach {
  /** Left, top, width and height of every panel that takes clicks, in pixels of the screen. */
  panels: [number, number, number, number][];
  /** The overlay needs the keyboard, normally because the player is writing something. */
  keyboard: boolean;
}

/** What a Discord profile shows. Mirrors `Activity` in discord.rs. */
export interface Activity {
  details: string;
  state: string;
  /** When they joined, in Unix milliseconds. Discord counts up from it. */
  start: number;
  image: string;
  imageText: string;
  /** At most two, which is Discord's limit. */
  buttons: { label: string; url: string }[];
}

/** What the app needs from the computer it runs on. */
export interface Platform {
  readonly native: boolean;
  readonly surface: 'launcher' | 'overlay';
  loadSession(): Promise<string | null>;
  saveSession(token: string | null): Promise<void>;
  openUrl(url: string): Promise<void>;
  /** Waits on a local port for the browser to come back from a sign-in. */
  waitForBrowser(): Promise<{ port: number; answer: Promise<string>; cancel: () => void }>;
  whyOffline(url: string): Promise<Obstacle>;
  /** A code for this computer that says nothing about it. null when Windows does not give one. */
  deviceCode(): Promise<string | null>;
  /** Which of these programs run here or, with `folders`, lie on this computer or were opened on it before. */
  findPrograms(programs: Program[], folders: boolean): Promise<Found[]>;
  /** Watches for clicks no hand can make, or stops. Gives what was noticed since the last call. */
  watchClicks(on: boolean): Promise<Clicking[]>;
  onGame(handler: (state: GameState) => void): void;
  onMenuKey(handler: () => void): void;
  onStaffKey(handler: () => void): void;
  onTalkKey(handler: (down: boolean) => void): void;
  setKeys(keys: Keys): Promise<void>;
  /** Which parts of the overlay the player can use. Everything else stays with the game. */
  setReach(reach: Reach): Promise<void>;
  /** Shows this on the Discord profile of whoever is signed in to Discord here. null takes it away. */
  setActivity(app: string, activity: Activity | null): Promise<void>;
  /** Saves a PNG in the Pictures folder and says where it is. */
  savePicture(name: string, png: Blob): Promise<string>;
  minimize(): void;
  /** Covers the whole screen, taskbar included, or goes back to a window. */
  setFullScreen(on: boolean): Promise<void>;
  close(): void;
  version(): Promise<string>;
  /** Installed from the Microsoft Store. */
  fromStore(): Promise<boolean>;
  findUpdate(): Promise<Update>;
  installUpdate(): Promise<void>;
}

function tauriPlatform(): Platform {
  const window = getCurrentWindow();
  return {
    native: true,
    surface: window.label === 'overlay' ? 'overlay' : 'launcher',
    loadSession: () => invoke('session_load'),
    saveSession: (token) => invoke('session_save', { token }),
    openUrl: (url) => invoke('open_url', { url }),
    async waitForBrowser() {
      let unlisten = () => {};
      let cancel = () => {};
      const answer = new Promise<string>((resolve, reject) => {
        cancel = () => reject(new Error('cancelled'));
        void listen<{ code: string | null }>('browser-answer', ({ payload }) => {
          if (payload.code) resolve(payload.code);
          else reject(new Error('cancelled'));
        }).then((stop) => (unlisten = stop));
      }).finally(() => unlisten());
      const port = await invoke<number>('browser_wait');
      return { port, answer, cancel };
    },
    whyOffline: (url) => invoke('why_offline', { url }),
    deviceCode: () => invoke('device_code'),
    findPrograms: (programs, folders) => invoke('find_programs', { programs, folders }),
    watchClicks: (on) => invoke('watch_clicks', { on }),
    onGame: (handler) => {
      void listen<GameState>('game', ({ payload }) => handler(payload));
      void invoke<GameState>('game_state').then(handler);
    },
    onMenuKey: (handler) => void listen('menu-key', () => handler()),
    onStaffKey: (handler) => void listen('staff-key', () => handler()),
    onTalkKey: (handler) => void listen<boolean>('talk-key', ({ payload }) => handler(payload)),
    setKeys: (keys) => invoke('set_keys', { ...keys }),
    setReach: (reach) => invoke('set_reach', { reach }),
    setActivity: (app, activity) => invoke('set_activity', { app, activity }),
    savePicture: async (name, png) => invoke('save_picture', new Uint8Array(await png.arrayBuffer()), { headers: { 'x-name': name } }),
    minimize: () => void window.minimize(),
    setFullScreen: (on) => window.setFullscreen(on),
    close: () => void invoke('quit'),
    version: () => invoke('app_version'),
    fromStore: () => invoke('from_store'),
    findUpdate: () => invoke('update_find'),
    installUpdate: () => invoke('update_install'),
  };
}

/** Runs the same interface in a normal browser, for building and testing it. */
function browserPlatform(): Platform {
  const query = new URLSearchParams(location.search);
  const surface = query.get('surface') === 'overlay' ? 'overlay' : 'launcher';
  const key = `session:${query.get('as') ?? ''}`;
  let keys: Keys = { menu: 'F1', staff: '', talk: 'V' };
  const matches = (event: KeyboardEvent, name: string) =>
    event.key.toUpperCase() === name.toUpperCase() || event.code.toUpperCase() === `KEY${name.toUpperCase()}`;
  const onPress = (key: 'menu' | 'staff', handler: () => void) =>
    addEventListener('keydown', (event) => {
      if (!matches(event, keys[key])) return;
      event.preventDefault();
      handler();
    });
  return {
    native: false,
    surface,
    loadSession: async () => localStorage.getItem(key),
    saveSession: async (token) => (token ? localStorage.setItem(key, token) : localStorage.removeItem(key)),
    openUrl: async (url) => void globalThis.open(url, '_blank', 'noopener'),
    waitForBrowser: async () => ({ port: 5174, answer: new Promise(() => {}), cancel: () => {} }),
    whyOffline: async () => 'blocked',
    deviceCode: async () => null,
    findPrograms: async () => [],
    watchClicks: async () => [],
    onGame: (handler) => handler({ running: true, focused: true }),
    onMenuKey: (handler) => onPress('menu', handler),
    onStaffKey: (handler) => onPress('staff', handler),
    onTalkKey: (handler) => {
      addEventListener('keydown', (e) => matches(e, keys.talk) && !e.repeat && handler(true));
      addEventListener('keyup', (e) => matches(e, keys.talk) && handler(false));
    },
    setKeys: async (wanted) => {
      keys = wanted;
    },
    setReach: async (reach) => {
      document.documentElement.dataset.reach = JSON.stringify(reach);
    },
    setActivity: async (_, activity) => {
      document.documentElement.dataset.activity = JSON.stringify(activity);
    },
    savePicture: async (name, png) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(png);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      return name;
    },
    minimize: () => {},
    setFullScreen: async (on) => void (await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen())),
    close: () => {},
    version: async () => 'browser',
    // So that the reviewer's sign-in can be built and tried in a browser.
    fromStore: async () => query.has('store'),
    findUpdate: async () => null,
    installUpdate: async () => {},
  };
}

export const platform: Platform = '__TAURI_INTERNALS__' in globalThis ? tauriPlatform() : browserPlatform();
