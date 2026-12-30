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
import { isPlaying, isStaff, mustAccept, mustWelcome, takesClicks } from '../screen.ts';
import { attempt, closePanel, go, openMenu, panelKey, useApp, type Page } from '../state.ts';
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
  const state = useApp();
  const { me, match, open, game } = state;
  const { menuKey, staffKey, talkKey } = usePreferences();
  const staff = isStaff(me);
  /** Once per start of the app. Behind the end of the film the menu is already there. */
  const [stage, setStage] = useState<'film' | 'waking' | 'in'>('film');
  /** The film waits for the game to be in front. Behind the launcher nobody would see it. */
  const [seen, setSeen] = useState(false);
  const playing = isPlaying(state);
  useReach(playing && stage === 'in' && takesClicks(state));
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
      if (mustAccept(useApp.getState())) void attempt(live.ask({ t: 'match.accept' }));
      else toggle('menu');
    });
    platform.onStaffKey(() => toggle('staff'));
    // In a field, Escape only finishes writing.
    const escape = (e: KeyboardEvent) =>
      e.key === 'Escape' && !(e.target instanceof Element && e.target.matches('input, textarea')) && closePanel();
    addEventListener('keydown', escape);
    return () => removeEventListener('keydown', escape);
  }, []);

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
        openMenu();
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

/** A key does nothing while the Loading film runs. */
function toggle(panel: 'menu' | 'staff'): void {
  if (!document.querySelector('.film')) panelKey(panel);
}

function StaffPage() {
  return (
    <div className="shade">
      <main data-panel className="tablet">
        <Suspense>
          <Staff
            end={
              <Quiet bare aria-label={t('Close')} onClick={closePanel}>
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
  const state = useApp();
  const { page, invites, privateInvites, friends, challenges, match, room } = state;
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
  if (mustWelcome(state, page)) {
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
