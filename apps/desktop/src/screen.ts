import type { MatchView, Me } from '@hardpvp/shared';

/**
 * What the overlay shows and what may be open on it. Everything here is worked out from what is known about the
 * player and their Match, and nothing else, so that the window, the keys and the tests agree.
 */
export interface Screen {
  session: 'loading' | 'out' | 'in';
  me: Me | null;
  match: MatchView | null;
  /** What covers the game. The staff page is apart from the menu, so that the menu never shows there is one. */
  open: Panel | null;
}
export type Panel = 'menu' | 'staff';

export const isStaff = (me: Me | null): boolean => !!me && me.access.length > 0;

/** Signed in, linked and in the server. The overlay shows nothing to anybody else. */
export const isPlaying = ({ session, me }: Screen): boolean => session === 'in' && !!me?.roblox && me.inServer;

/** A Match was found and they have not accepted it yet. */
export const mustAccept = ({ me, match }: Screen): boolean =>
  match?.phase === 'accept' && !match.players.find((p) => p.id === me?.id)?.accepted;

/** The Match has the whole screen, so nothing opens over it. */
const takesScreen = (match: MatchView | null): boolean =>
  match !== null && ['accept', 'vote', 'transition', 'finished'].includes(match.phase);

/** Whether something on screen is there to be clicked, so the mouse has to reach it. */
export const takesClicks = ({ open, match }: Screen): boolean => open !== null || match?.phase === 'vote' || match?.phase === 'finished';

/** The menu and staff keys. Without Staff Access the staff key does nothing. */
export function pressPanelKey(screen: Screen, panel: Panel): Panel | null {
  const { me, match, open } = screen;
  if (!me?.inServer || takesScreen(match) || (panel === 'staff' && !isStaff(me))) return open;
  return open === panel ? null : panel;
}

/** Whether what was open has to step aside now that something changed. */
export function mustClose(now: Screen, before: Screen): boolean {
  if (now.open === null) return false;
  // Whoever loses their Staff Access loses the open page with it.
  if (!isPlaying(now) || (now.open === 'staff' && !isStaff(now.me))) return true;
  // Only as the Match gets there: its result screen opens the menu itself on the way out.
  return now.match?.phase !== before.match?.phase && takesScreen(now.match);
}

/** Before anything else in the game, the first time and after an important change. */
export const mustWelcome = ({ me, match }: Screen, page: string): boolean => !!me?.rulesDue && !match && page === 'play';
