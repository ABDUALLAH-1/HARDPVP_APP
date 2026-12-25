import { roleAtLeast } from '@hardpvp/shared';
import {
  IconCalendarEvent,
  IconChartBar,
  IconSettings,
  IconShieldHalf,
  IconSwords,
  IconUser,
  IconUsers,
} from '@tabler/icons-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { live } from '../net/live.ts';
import { Events } from '../pages/Events.tsx';
import { Friends } from '../pages/Friends.tsx';
import { Play } from '../pages/Play.tsx';
import { Profile } from '../pages/Profile.tsx';
import { Ranks } from '../pages/Ranks.tsx';
import { Settings } from '../pages/Settings.tsx';
import { platform } from '../platform.ts';
import { attempt, go, useApp, type Page } from '../state.ts';
import { voice } from '../voice/voice.ts';
import { Feed, HubBar, Speakers } from './Hud.tsx';
import { Loading } from './Loading.tsx';
import { MatchLayer, useMatchSounds } from './MatchLayer.tsx';

const Staff = lazy(() => import('../staff/Staff.tsx'));

/** Whether the player needs the mouse for what is on screen, instead of the game. */
function useNeedsMouse(visible: boolean): boolean {
  const wanted = useApp((s) => s.menuOpen || s.match?.phase === 'vote' || s.match?.phase === 'finished');
  // An overlay that shows nothing must never hold on to the mouse.
  return visible && wanted;
}

export function Overlay() {
  const { me, match, menuOpen, session } = useApp();
  const [loaded, setLoaded] = useState(false);
  const playing = session === 'in' && !!me?.roblox && me.inServer;
  const interactive = useNeedsMouse(playing && loaded);
  useMatchSounds();

  useEffect(() => voice.start(), []);
  useEffect(() => void platform.setInteractive(interactive), [interactive]);
  useEffect(() => {
    platform.onMenuKey(() => {
      const state = useApp.getState();
      const { match: m } = state;
      if (m?.phase === 'accept' && !m.players.find((p) => p.id === state.me?.id)?.accepted) {
        void attempt(live.ask({ t: 'match.accept' }));
        return;
      }
      if (m && ['accept', 'vote', 'transition', 'finished'].includes(m.phase)) return;
      if (state.me?.inServer) useApp.setState({ menuOpen: !state.menuOpen });
    });
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && useApp.setState({ menuOpen: false });
    addEventListener('keydown', escape);
    return () => removeEventListener('keydown', escape);
  }, []);

  // A match takes the screen, so whatever was open steps aside.
  const phase = match?.phase;
  useEffect(() => {
    if (phase && phase !== 'live' && phase !== 'waiting') useApp.setState({ menuOpen: false });
  }, [phase]);

  useEffect(() => {
    if (!playing) useApp.setState({ menuOpen: false });
  }, [playing]);

  if (!playing) return null;
  if (!loaded) return <Loading onReady={() => setLoaded(true)} />;
  return (
    <>
      {!match && <HubBar />}
      <Feed />
      <Speakers />
      {match && <MatchLayer match={match} />}
      {menuOpen && <Menu />}
    </>
  );
}

const ICON = { size: '1.55rem', stroke: 1.8 } as const;

/** Pages that show whole avatars bring their own shape. Everything else sits on a plain tablet. */
const SHAPE: Partial<Record<Page | 'match', string>> = { play: 'open', profile: 'tablet wide', ranks: 'tablet wide' };

function Menu() {
  const { page, me, invites, friends, match } = useApp();
  const waiting = invites.length + friends.received.length;
  const pages: [Page, string, typeof IconUser][] = [
    ['play', 'Play', IconSwords],
    ['ranks', 'Leaderboard', IconChartBar],
    ['profile', 'Profile', IconUser],
    ['friends', 'Friends', IconUsers],
    ['events', 'Events', IconCalendarEvent],
    ['settings', 'Settings', IconSettings],
  ];
  if (me && roleAtLeast(me.role, 'helper')) pages.push(['staff', 'Staff', IconShieldHalf]);
  return (
    <div
      className="shade"
      onMouseDown={(e) => e.target === e.currentTarget && useApp.setState({ menuOpen: false })}
    >
      <main className={SHAPE[page === 'play' && match ? 'match' : page] ?? 'tablet'}>
        <Suspense>
          {page === 'play' && <Play />}
          {page === 'ranks' && <Ranks />}
          {page === 'profile' && <Profile />}
          {page === 'friends' && <Friends />}
          {page === 'events' && <Events />}
          {page === 'settings' && <Settings />}
          {page === 'staff' && <Staff />}
        </Suspense>
      </main>
      <nav className="dock" aria-label="Menu">
        {pages.map(([key, label, Icon]) => (
          <button type="button" className="shear" key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon {...ICON} />
            {label}
            {key === 'friends' && waiting > 0 && <span className="badge">{waiting}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}
