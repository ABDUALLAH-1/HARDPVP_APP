import type { MatchView, Me } from '@hardpvp/shared';
import { expect, it } from 'vitest';
import { isPlaying, mustAccept, mustClose, mustWelcome, pressPanelKey, takesClicks, type Screen } from '../src/screen.ts';

const me = (more: Partial<Me> = {}) => ({ id: 'me', roblox: { id: 1 }, inServer: true, access: [], rulesDue: false, ...more }) as unknown as Me;
const match = (phase: MatchView['phase'], accepted = false) => ({ phase, players: [{ id: 'me', accepted }] }) as unknown as MatchView;
const screen = (more: Partial<Screen> = {}): Screen => ({ session: 'in', me: me(), match: null, open: null, ...more });

it('shows the overlay only to a linked player who is in the server', () => {
  expect(isPlaying(screen())).toBe(true);
  expect(isPlaying(screen({ session: 'out' }))).toBe(false);
  expect(isPlaying(screen({ me: me({ inServer: false }) }))).toBe(false);
  expect(isPlaying(screen({ me: me({ roblox: null }) }))).toBe(false);
});

it('opens and closes a panel with its key', () => {
  expect(pressPanelKey(screen(), 'menu')).toBe('menu');
  expect(pressPanelKey(screen({ open: 'menu' }), 'menu')).toBeNull();
  expect(pressPanelKey(screen({ match: match('live') }), 'menu')).toBe('menu');
  expect(pressPanelKey(screen({ match: match('vote') }), 'menu')).toBeNull();
  expect(pressPanelKey(screen(), 'staff')).toBeNull();
  expect(pressPanelKey(screen({ me: me({ access: ['staff'] as unknown as Me['access'] }) }), 'staff')).toBe('staff');
});

it('asks to accept until they have', () => {
  expect(mustAccept(screen({ match: match('accept') }))).toBe(true);
  expect(mustAccept(screen({ match: match('accept', true) }))).toBe(false);
  expect(mustAccept(screen())).toBe(false);
});

it('closes what is open when it may not stay', () => {
  const open = screen({ open: 'menu' });
  expect(mustClose(open, open)).toBe(false);
  expect(mustClose(screen({ open: 'menu', match: match('accept') }), open)).toBe(true);
  expect(mustClose(screen({ open: 'menu', me: me({ inServer: false }) }), open)).toBe(true);
  expect(mustClose(screen({ open: 'staff' }), open)).toBe(true);
  // The result screen opens the menu on its way out, while the phase is still the same.
  const finished = screen({ match: match('finished') });
  expect(mustClose({ ...finished, open: 'menu' }, finished)).toBe(false);
});

it('takes clicks only when there is something to click', () => {
  expect(takesClicks(screen())).toBe(false);
  expect(takesClicks(screen({ open: 'menu' }))).toBe(true);
  expect(takesClicks(screen({ match: match('vote') }))).toBe(true);
});

it('welcomes whoever still has to accept the Fight Rules', () => {
  expect(mustWelcome(screen({ me: me({ rulesDue: true }) }), 'play')).toBe(true);
  expect(mustWelcome(screen({ me: me({ rulesDue: true }) }), 'rules')).toBe(false);
});
