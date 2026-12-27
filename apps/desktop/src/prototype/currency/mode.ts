/** PROTOTYPE, throwaway. Fills the launcher with a made-up Player, so it needs no backend and no sign-in. */
import { rankOf, type FriendView, type PlayerCard } from '@hardpvp/shared';
import { create } from 'zustand';
import { useApp } from '../../state.ts';

const wanted = new URLSearchParams(location.search).get('variant');
/** Never in a production build, only in `vite` with ?variant= or a build with `--mode prototype`. */
export const PROTOTYPE = import.meta.env.MODE === 'prototype' || (import.meta.env.DEV && wanted !== null);

export type Variant = 'A' | 'B' | 'C';
export const useProto = create<{ variant: Variant; balance: number; name: number }>(() => ({
  variant: wanted === 'B' || wanted === 'C' ? wanted : 'A',
  balance: 6_240,
  name: 0,
}));

export function startPrototype(): void {
  const player = (id: string, name: string, number: number, solo: number, team: number): PlayerCard => ({
    id, number, name, discordName: name, avatarUrl: '', bodyUrl: '', clan: null,
    ranks: { solo: rankOf({ bars: solo, played: 40 }), team: rankOf({ bars: team, played: 40 }) },
  });
  const card = player('me', 'HardOwner', 4, 14, 27);
  const friend = (id: string, name: string, number: number): FriendView => ({ ...player(id, name, number, 9, 9), presence: 'app' });
  useApp.setState({
    session: 'in',
    connected: true,
    me: {
      id: 'me', number: 4, role: 'player', bio: '', banned: null, cooldownUntil: null, card, inServer: false,
      discord: { username: 'hardowner', name: 'HardOwner', avatarUrl: '' },
      roblox: { id: '1', username: 'HardOwner', displayName: 'HardOwner' },
    },
    server: {
      state: 'online', name: 'HARDPVP', players: 23, maxPlayers: 60, waiting: 0, joinUrl: 'https://example.com', appPlayers: 19,
      liveMatches: 3, queued: 4, queueOpen: true, updatedAt: Date.now(),
    },
    friends: { friends: [friend('f1', 'QuickScope', 18)], received: [], sent: [] },
  });
}
