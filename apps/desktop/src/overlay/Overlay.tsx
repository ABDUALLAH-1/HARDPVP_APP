import { Quiet, t } from '@hardpvp/ui';
import { CalendarDays, Radio, ChartNoAxesColumn, Settings as Cog, ShoppingBag, Swords, Tent, User, Users, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { live } from '../net/live.ts';
import { Clans } from '../pages/Clans.tsx';
import { Events } from '../pages/Events.tsx';
import { FightRules, Welcome } from '../pages/FightRules.tsx';
import { Friends } from '../pages/Friends.tsx';
import { LiveMatches } from '../pages/LiveMatches.tsx';
import { Play } from '../pages/Play.tsx';
import { Profile } from '../pages/Profile.tsx';
import { Ranks } from '../pages/Ranks.tsx';
import { Settings } from '../pages/Settings.tsx';
import { Stars } from '../pages/Stars.tsx';
import { Store } from '../pages/Store.tsx';
import { StarBalance } from '../ui/stars.tsx';
import { platform } from '../platform.ts';
import { usePreferences } from '../preferences.ts';
import { attempt, go, isStaff, useApp, type Page } from '../state.ts';
import { voice } from '../voice/voice.ts';
import { Feed, HubBar, Speakers } from './Hud.tsx';
import { loadFiles } from './film/files.ts';
import { Loading } from './Loading.tsx';
import { MatchLayer, useMatchSounds } from './MatchLayer.tsx';
import { useDiscordActivity } from './activity.ts';
import { useReach } from './reach.ts';
import { useSlowHint } from './slow.ts';

const Staff = lazy(() => import('../staff/Staff.tsx'));

export function Overlay() {
  const { me, match, open, session, game } = useApp();
  const { menuKey, staffKey, talkKey } = usePreferences();
  const staff = isStaff(me);
  /** Once per start of the app. Behind the end of the film the menu is already there. */
  const [stage, setStage] = useState<'film' | 'waking' | 'in'>('film');
  /** The film waits for the game to be in front. Behind the launcher nobody would see it. */
  const [seen, setSeen] = useState(false);
  const playing = session === 'in' && !!me?.roblox && me.inServer;
  const usable = open !== null || match?.phase === 'vote' || match?.phase === 'finished';
  useReach(playing && stage === 'in' && usable);
  useMatchSounds();
  useDiscordActivity();
  useSlowHint(playing && match?.phase === 'live');

  useEffect(() => voice.start(), []);
  // Without Staff Access the staff key is never taken from the game, so pressing it does nothing here.
  useEffect(() => {
    void platform.setKeys({ menu: menuKey, staff: staff && staffKey !== menuKey ? staffKey : '', talk: talkKey });
  }, [menuKey, staffKey, talkKey, staff]);
  useEffect(() => {
    platform.onMenuKey(() => {
      const state = useApp.getState();
      const { match: m } = state;
      if (m?.phase === 'accept' && !m.players.find((p) => p.id === state.me?.id)?.accepted) {
        void attempt(live.ask({ t: 'match.accept' }));
        return;
      }
      toggle('menu');
    });
    platform.onStaffKey(() => isStaff(useApp.getState().me) && toggle('staff'));
    // In a field, Escape only finishes writing.
    const escape = (e: KeyboardEvent) =>
      e.key === 'Escape' && !(e.target instanceof Element && e.target.matches('input, textarea')) && useApp.setState({ open: null });
    addEventListener('keydown', escape);
    return () => removeEventListener('keydown', escape);
  }, []);

  // A match takes the screen, so whatever was open steps aside.
  const phase = match?.phase;
  useEffect(() => {
    if (phase && phase !== 'live' && phase !== 'waiting') useApp.setState({ open: null });
  }, [phase]);

  useEffect(() => {
    if (!playing) useApp.setState({ open: null });
  }, [playing]);

  // Whoever loses their Staff Access loses the open page with it.
  useEffect(() => {
    if (!staff && open === 'staff') useApp.setState({ open: null });
  }, [staff, open]);

  // Nobody loses a Round to a film: with a Match it stops, and the files come in behind the Match.
  const inMatch = match !== null;
  useEffect(() => {
    if (!playing || !inMatch || stage === 'in') return;
    if (stage === 'film') loadFiles(() => {});
    setStage('in');
  }, [playing, inMatch, stage]);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-waking', stage === 'waking');
  }, [stage]);

  useEffect(() => {
    if (playing && game.focused) setSeen(true);
  }, [playing, game.focused]);

  if (!playing || (stage === 'film' && !seen && !inMatch)) return null;
  const film = stage !== 'in' && !inMatch && (
    <Loading
      onWake={() => {
        go('play');
        useApp.setState({ open: 'menu' });
        setStage('waking');
      }}
      onDone={() => setStage('in')}
    />
  );
  return (
    <>
      {film}
      {(stage !== 'film' || !film) && (
        <>
          {!match && <HubBar />}
          <Feed />
          <Speakers />
          {match && <MatchLayer match={match} />}
          {open === 'menu' && <Menu />}
          {open === 'staff' && staff && <StaffPage />}
        </>
      )}
    </>
  );
}

function toggle(what: 'menu' | 'staff'): void {
  if (document.querySelector('.film')) return;
  const { match, me, open } = useApp.getState();
  if (match && ['accept', 'vote', 'transition', 'finished'].includes(match.phase)) return;
  if (me?.inServer) useApp.setState({ open: open === what ? null : what });
}

function StaffPage() {
  return (
    <div className="shade">
      <main data-panel className="tablet">
        <Suspense>
          <Staff
            end={
              <Quiet bare aria-label={t('Close')} onClick={() => useApp.setState({ open: null })}>
                <X size="1.1rem" />
              </Quiet>
            }
          />
        </Suspense>
      </main>
    </div>
  );
}

const ICON = { size: '1.55rem', strokeWidth: 1.8 } as const;

/** Pages that show whole avatars bring their own shape, and the Store takes the whole screen. Everything else sits on a plain tablet. */
const SHAPE: Partial<Record<Page | 'match', string>> = { play: 'open', profile: 'tablet wide', ranks: 'tablet wide', store: 'storefront' };

function Menu() {
  const { me, page, invites, privateInvites, friends, challenges, match, room } = useApp();
  const waiting = invites.length + privateInvites.length + friends.received.length + challenges.received.length;
  const pages: [Page, string, typeof User][] = [
    ['play', t('Play'), Swords],
    ['live', t('Live'), Radio],
    ['ranks', t('Leaderboard'), ChartNoAxesColumn],
    ['profile', t('Profile'), User],
    ['friends', t('Friends'), Users],
    ['clans', t('Clans'), Tent],
    ['events', t('Events'), CalendarDays],
    ['store', t('Store'), ShoppingBag],
    ['settings', t('Settings'), Cog],
  ];
  // Before anything else in the game, the first time and after an important change.
  if (me?.rulesDue && !match && page === 'play') {
    return (
      <div className="shade">
        <main data-panel className="storefront welcome">
          <Welcome />
        </main>
      </div>
    );
  }
  const shape = SHAPE[page === 'play' && (match || room) ? 'match' : page] ?? 'tablet';
  return (
    <div className="shade">
      <main data-panel={shape === 'open' ? undefined : ''} className={shape}>
        <Suspense>
          {page === 'play' && <Play />}
          {page === 'live' && <LiveMatches />}
          {page === 'ranks' && <Ranks />}
          {page === 'profile' && <Profile />}
          {page === 'friends' && <Friends />}
          {page === 'clans' && <Clans />}
          {page === 'events' && <Events />}
          {page === 'store' && <Store />}
          {page === 'stars' && <Stars />}
          {page === 'rules' && <FightRules />}
          {page === 'settings' && <Settings />}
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
        <StarBalance dock current={page === 'stars'} />
      </nav>
    </div>
  );
}
