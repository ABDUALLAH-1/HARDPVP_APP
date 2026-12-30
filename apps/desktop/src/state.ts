import {
  setRules,
  type ChallengeView,
  type FriendsView,
  type GameServerStatus,
  type KillFeedItem,
  type Links,
  type MatchView,
  type Me,
  type Notice,
  type PartyInvite,
  type PartyView,
  type PrivateInvite,
  type PrivateMatchView,
  type QueueView,
  type ServerMessage,
  type VoicePlan,
  type Found,
  type Program,
  type ZoneNotice,
} from '@hardpvp/shared';
import { t } from '@hardpvp/ui';
import { create } from 'zustand';
import { api, getToken, setToken, whenSignedOut } from './net/api.ts';
import { live } from './net/live.ts';
import { platform, type GameState } from './platform.ts';
import { mustClose, pressPanelKey, type Panel, type Screen } from './screen.ts';

export type Page = 'home' | 'play' | 'ranks' | 'profile' | 'friends' | 'clans' | 'events' | 'live' | 'store' | 'stars' | 'rules' | 'settings' | 'staff';

interface State extends Screen {
  connected: boolean;
  server: GameServerStatus | null;
  queue: QueueView | null;
  party: PartyView | null;
  invites: PartyInvite[];
  friends: FriendsView;
  challenges: { received: ChallengeView[]; sent: ChallengeView | null };
  /** The Private Match they are in, from before it starts until they leave it. */
  room: PrivateMatchView | null;
  privateInvites: PrivateInvite[];
  /** The Safe Zone they are in. `seenAt` is when this window heard of it, because kills arrive a few seconds late. */
  zone: (ZoneNotice & { seenAt: number }) | null;
  feed: KillFeedItem[];
  voice: VoicePlan;
  voiceEnabled: boolean;
  links: Links | null;
  /** Goes up when something about the Clan wars changes, so that the page asks again. */
  clanNews: number;
  notices: Notice[];
  game: GameState;
  page: Page;
  /** Whose profile is open. null means your own. */
  profileId: string | null;
  /** The Match that is open on the profile page. */
  matchId: string | null;
  /** Where they are in the Store. `item` is the Cosmetic or Bundle that is open. */
  store: { tab: string | null; item: string | null };
  /** Their own profile shows what they can put on it. `trying` is something from the Store that is not theirs yet. */
  dressing: { trying: string | null } | null;
}

const empty = {
  me: null,
  queue: null,
  party: null,
  invites: [],
  friends: { friends: [], received: [], sent: [], blocked: [] },
  challenges: { received: [], sent: null },
  room: null,
  privateInvites: [],
  match: null,
  zone: null,
  feed: [],
  voice: { room: null, kind: 'off' as const, peers: [] },
  clanNews: 0,
  notices: [],
};

export const useApp = create<State>(() => ({
  ...empty,
  session: 'loading',
  connected: false,
  server: null,
  voiceEnabled: false,
  links: null,
  game: { running: false, focused: false },
  page: platform.surface === 'overlay' ? 'play' : 'home',
  profileId: null,
  matchId: null,
  store: { tab: null, item: null },
  dressing: null,
  open: null,
}));
const set = useApp.setState;
useApp.subscribe((now, before) => {
  if (mustClose(now, before)) set({ open: null });
});

function receive(message: ServerMessage): void {
  switch (message.t) {
    case 'hello':
      setRules(message.rules);
      void sayDevice();
      return set({ me: message.me, voiceEnabled: message.voiceEnabled, links: message.links });
    case 'rules':
      setRules(message.rules);
      return set({ links: message.links });
    case 'me':
      return set({ me: message.me });
    case 'server':
      return set({ server: message.status });
    case 'queue':
      return set({ queue: message.queue });
    case 'party':
      return set({ party: message.party, invites: message.invites });
    case 'friends':
      return set({ friends: message.friends });
    case 'challenges':
      return set({ challenges: { received: message.received, sent: message.sent } });
    case 'private':
      return set({ room: message.room, privateInvites: message.invites });
    case 'match':
      return set({ match: message.match });
    case 'zone':
      return set({ zone: message.zone && { ...message.zone, seenAt: Date.now() } });
    case 'feed':
      return set((s) => ({ feed: [message.item, ...s.feed].slice(0, 6) }));
    case 'voice':
      return set({ voice: message.plan });
    case 'clan':
      return set((s) => ({ clanNews: s.clanNews + 1 }));
    case 'notice':
      return notify(message.notice);
  }
}

/** Whose computer code was sent since the app started. */
let sentFor: string | null = null;
/** Tells the backend which computer this is, as a code. It lets staff see when a banned player may be back. */
async function sayDevice(): Promise<void> {
  const token = getToken();
  if (platform.surface !== 'launcher' || !token || sentFor === token) return;
  sentFor = token;
  try {
    const code = await platform.deviceCode();
    if (code) await api.post('/v1/device', { body: { code } });
  } catch {
    // The next connection tries again.
    sentFor = null;
  }
}

const LOOK_EVERY = 60_000;
const FOLDERS_EVERY = 3 * 60 * 60_000;
/** What was already sent, and for whom the folders were gone through, and when. */
const sentPrograms = new Set<string>();
let folders: { token: string; at: number } | null = null;
async function sendPrograms(token: string, found: Found[]): Promise<void> {
  const key = (f: Found) => `${token}:${f.program}:${f.running}:${f.before}`;
  const fresh = found.filter((f) => !sentPrograms.has(key(f)));
  for (let i = 0; i < fresh.length; i += 50) await api.post('/v1/programs', { body: { found: fresh.slice(i, i + 50) } });
  for (const f of fresh) sentPrograms.add(key(f));
}
/** Going through the folders can take minutes, and what runs is looked at meanwhile. */
async function lookInFolders(token: string, programs: Program[]): Promise<void> {
  if (folders?.token === token && Date.now() - folders.at < FOLDERS_EVERY) return;
  folders = { token, at: Date.now() };
  try {
    await sendPrograms(token, await platform.findPrograms(programs, true));
  } catch {
    // The next turn tries again.
    folders = null;
  }
}
/** Looks for forbidden programs and clicks no hand can make. The backend asks for neither before the player accepted the privacy policy. */
async function lookForPrograms(): Promise<void> {
  const token = getToken();
  try {
    const { programs } =
      token && useApp.getState().session === 'in' ? await api.get('/v1/programs') : { programs: null };
    const clicking = await platform.watchClicks(programs !== null);
    if (token && programs) {
      for (const clicks of clicking) await api.post('/v1/clicks', { body: clicks });
      void lookInFolders(token, programs);
      await sendPrograms(token, await platform.findPrograms(programs, false));
    }
  } catch {
    // The next turn tries again.
  }
  setTimeout(() => void lookForPrograms(), LOOK_EVERY);
}
if (platform.native && platform.surface === 'launcher') setTimeout(() => void lookForPrograms(), 10_000);

let noticeId = 0;
export function notify(notice: Omit<Notice, 'id'> & { id?: string }): void {
  const id = notice.id ?? `local-${++noticeId}`;
  // The same message twice says nothing new, so it replaces the one already on screen.
  set((s) => ({ notices: [...s.notices.filter((n) => n.title !== notice.title).slice(-3), { ...notice, id }] }));
  setTimeout(() => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })), 6_000);
}

/** Runs something the player asked for and shows them why it did not work, if it did not. */
export async function attempt(work: Promise<unknown>, done?: string): Promise<boolean> {
  try {
    await work;
    if (done) notify({ tone: 'good', title: done });
    return true;
  } catch (error) {
    notify({ tone: 'bad', title: error instanceof Error ? error.message : t('Something went wrong. Try again.') });
    return false;
  }
}

/** Shows the account as soon as anything knows it. The live connection can take longer, and may not come up at all. */
function begin(token: string, me: Me | null = null): void {
  setToken(token);
  set({ session: 'in', me });
  if (!me) {
    void api.get('/v1/me').then(
      (answer) => set((s) => (s.session === 'in' && !s.me ? { me: answer.me } : s)),
      () => {},
    );
  }
  live.start({
    message: receive,
    state: (connected) => set({ connected }),
    rejected: () => void signedOut(),
  });
}

async function signedOut(): Promise<void> {
  live.stop();
  setToken(null);
  await platform.saveSession(null);
  set({ ...empty, session: 'out', connected: false, page: platform.surface === 'overlay' ? 'play' : 'home', open: null });
}

const channel = new BroadcastChannel('session');

export const session = {
  async restore(): Promise<void> {
    whenSignedOut(() => void signedOut());
    addEventListener('online', () => live.wake());
    addEventListener('focus', () => live.wake());
    // The overlay follows the launcher when the player signs in or out there.
    channel.onmessage = ({ data }) => (data ? begin(data as string) : void signedOut());
    const token = await platform.loadSession().catch(() => null);
    if (token) begin(token);
    else set({ session: 'out' });
  },
  async start(token: string, me: Me): Promise<void> {
    await platform.saveSession(token);
    begin(token, me);
    channel.postMessage(token);
  },
  async end(): Promise<void> {
    channel.postMessage(null);
    await signedOut();
  },
};

export const go = (page: Page, profileId: string | null = null): void => set({ page, profileId, matchId: null, dressing: null });
export const openMatch = (matchId: string | null): void => set({ matchId });
/** The Store, on one of its things or where they left it. */
export const openStore = (item: string | null = null): void => {
  go('store');
  set((s) => ({ store: { ...s.store, item } }));
};
export const dress = (trying: string | null = null): void => {
  go('profile');
  set({ dressing: { trying } });
};
export const openProfile = (id: string): void => go('profile', id);
export const showWare = (item: string | null): void => set((s) => ({ store: { ...s.store, item } }));
export const showStoreTab = (tab: string): void => set({ store: { tab, item: null } });

export const closePanel = (): void => set({ open: null });
/** The menu, where it already was. */
export const openMenu = (): void => set({ open: 'menu' });
export const panelKey = (panel: Panel): void => set({ open: pressPanelKey(useApp.getState(), panel) });

/** What the app learns from a reply before the live connection says the same. */
export const setMe = (me: Me): void => set({ me });
export const acceptedRules = (): void => set((s) => (s.me ? { me: { ...s.me, rulesDue: false } } : s));
export const setGame = (game: GameState): void => set({ game });
