import { roleAtLeast } from '@hardpvp/shared';
import { t } from '@hardpvp/ui';
import { CalendarDays, ChartNoAxesColumn, Settings as Cog, ShieldHalf, Swords, Tent, User, Users } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { live } from '../net/live.ts';
import { Clans } from '../pages/Clans.tsx';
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
import { useReach } from './reach.ts';

const Staff = lazy(() => import('../staff/Staff.tsx'));

export function Overlay() {
  const { me, match, menuOpen, session } = useApp();
  const [loaded, setLoaded] = useState(false);
  const playing = session === 'in' && !!me?.roblox && me.inServer;
  const usable = menuOpen || match?.phase === 'vote' || match?.phase === 'finished';
  useReach(playing && loaded && usable);
  useMatchSounds();

  useEffect(() => voice.start(), []);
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
    // In a field, Escape only finishes writing.
    const escape = (e: KeyboardEvent) =>
      e.key === 'Escape' && !(e.target instanceof Element && e.target.matches('input, textarea')) && useApp.setState({ menuOpen: false });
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

const ICON = { size: '1.55rem', strokeWidth: 1.8 } as const;

/** Pages that show whole avatars bring their own shape. Everything else sits on a plain tablet. */
const SHAPE: Partial<Record<Page | 'match', string>> = { play: 'open', profile: 'tablet wide', ranks: 'tablet wide' };

function Menu() {
  const { page, me, invites, friends, challenges, match } = useApp();
  const waiting = invites.length + friends.received.length + challenges.received.length;
  const pages: [Page, string, typeof User][] = [
    ['play', t('Play'), Swords],
    ['ranks', t('Leaderboard'), ChartNoAxesColumn],
    ['profile', t('Profile'), User],
    ['friends', t('Friends'), Users],
    ['clans', t('Clans'), Tent],
    ['events', t('Events'), CalendarDays],
    ['settings', t('Settings'), Cog],
  ];
  const shape = SHAPE[page === 'play' && match ? 'match' : page] ?? 'tablet';
  if (me && roleAtLeast(me.role, 'helper')) pages.push(['staff', t('Staff'), ShieldHalf]);
  return (
    <div className="shade">
      <main data-panel={shape === 'open' ? undefined : ''} className={shape}>
        <Suspense>
          {page === 'play' && <Play />}
          {page === 'ranks' && <Ranks />}
          {page === 'profile' && <Profile />}
          {page === 'friends' && <Friends />}
          {page === 'clans' && <Clans />}
          {page === 'events' && <Events />}
          {page === 'settings' && <Settings />}
          {page === 'staff' && <Staff />}
        </Suspense>
      </main>
      <nav data-panel className="dock" aria-label={t('Menu')}>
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
