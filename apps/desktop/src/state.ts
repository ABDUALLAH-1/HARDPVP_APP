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

export type Page = 'home' | 'play' | 'ranks' | 'profile' | 'friends' | 'clans' | 'events' | 'live' | 'store' | 'stars' | 'rules' | 'settings' | 'staff';

interface State {
  session: 'loading' | 'out' | 'in';
  connected: boolean;
  me: Me | null;
  server: GameServerStatus | null;
  queue: QueueView | null;
  party: PartyView | null;
  invites: PartyInvite[];
  friends: FriendsView;
  challenges: { received: ChallengeView[]; sent: ChallengeView | null };
  /** The Private Match they are in, from before it starts until they leave it. */
  room: PrivateMatchView | null;
  privateInvites: PrivateInvite[];
  match: MatchView | null;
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
  /** What covers the game. The staff page is apart from the menu, so that the menu never shows there is one. */
  open: 'menu' | 'staff' | null;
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
    if (code) await api.post('/v1/device', { code });
  } catch {
    // The next connection tries again.
    sentFor = null;
  }
}

const LOOK_EVERY = 60_000;
/** What was already sent, and for whom the folders were gone through. */
const sentPrograms = new Set<string>();
let foldersFor: string | null = null;
/** Looks for forbidden programs. The backend names none before the player accepted the privacy policy. */
async function lookForPrograms(): Promise<void> {
  const token = getToken();
  if (token && useApp.getState().session === 'in') {
    try {
      const { programs } = await api.get<{ programs: Program[] | null }>('/v1/programs');
      if (programs) {
        const found = await platform.findPrograms(programs, foldersFor !== token);
        const key = (f: Found) => `${token}:${f.program}:${f.running}`;
        const fresh = found.filter((f) => !sentPrograms.has(key(f)));
        for (let i = 0; i < fresh.length; i += 50) await api.post('/v1/programs', { found: fresh.slice(i, i + 50) });
        for (const f of fresh) sentPrograms.add(key(f));
        foldersFor = token;
      }
    } catch {
      // The next turn tries again.
    }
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
    void api.get<{ me: Me }>('/v1/me').then(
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

export const isStaff = (me: Me | null): boolean => !!me && me.access.length > 0;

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
