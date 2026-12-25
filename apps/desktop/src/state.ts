import type {
  FriendsView,
  GameServerStatus,
  KillFeedItem,
  MatchView,
  Me,
  Notice,
  PartyInvite,
  PartyView,
  QueueView,
  ServerMessage,
  VoicePlan,
} from '@hardpvp/shared';
import { create } from 'zustand';
import { setToken, whenSignedOut } from './net/api.ts';
import { live } from './net/live.ts';
import { platform, type GameState } from './platform.ts';

export type Page = 'home' | 'play' | 'ranks' | 'profile' | 'friends' | 'events' | 'settings' | 'staff';

interface State {
  session: 'loading' | 'out' | 'in';
  connected: boolean;
  me: Me | null;
  server: GameServerStatus | null;
  queue: QueueView | null;
  party: PartyView | null;
  invites: PartyInvite[];
  friends: FriendsView;
  match: MatchView | null;
  feed: KillFeedItem[];
  voice: VoicePlan;
  voiceEnabled: boolean;
  notices: Notice[];
  game: GameState;
  page: Page;
  /** Whose profile is open. null means your own. */
  profileId: string | null;
  menuOpen: boolean;
  /** The player pressed the menu key to use what the match shows. */
  handsOn: boolean;
}

const empty = {
  me: null,
  queue: null,
  party: null,
  invites: [],
  friends: { friends: [], received: [], sent: [] },
  match: null,
  feed: [],
  voice: { room: null, kind: 'off' as const, peers: [] },
  notices: [],
};

export const useApp = create<State>(() => ({
  ...empty,
  session: 'loading',
  connected: false,
  server: null,
  voiceEnabled: false,
  game: { running: false, focused: false },
  page: platform.surface === 'overlay' ? 'play' : 'home',
  profileId: null,
  menuOpen: false,
  handsOn: false,
}));
const set = useApp.setState;

function receive(message: ServerMessage): void {
  switch (message.t) {
    case 'hello':
      return set({ me: message.me, voiceEnabled: message.voiceEnabled });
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
    case 'match':
      return set({ match: message.match });
    case 'feed':
      return set((s) => ({ feed: [message.item, ...s.feed].slice(0, 6) }));
    case 'voice':
      return set({ voice: message.plan });
    case 'notice':
      return notify(message.notice);
  }
}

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
    notify({ tone: 'bad', title: error instanceof Error ? error.message : 'Something went wrong. Try again.' });
    return false;
  }
}

function begin(token: string): void {
  setToken(token);
  set({ session: 'in' });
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
  set({ ...empty, session: 'out', connected: false, page: platform.surface === 'overlay' ? 'play' : 'home', menuOpen: false });
}

const channel = new BroadcastChannel('session');

export const session = {
  async restore(): Promise<void> {
    whenSignedOut(() => void signedOut());
    // The overlay follows the launcher when the player signs in or out there.
    channel.onmessage = ({ data }) => (data ? begin(data as string) : void signedOut());
    const token = await platform.loadSession().catch(() => null);
    if (token) begin(token);
    else set({ session: 'out' });
  },
  async start(token: string): Promise<void> {
    await platform.saveSession(token);
    begin(token);
    channel.postMessage(token);
  },
  async end(): Promise<void> {
    channel.postMessage(null);
    await signedOut();
  },
};

export const go = (page: Page, profileId: string | null = null): void => set({ page, profileId });
export const openProfile = (id: string): void => go('profile', id);
