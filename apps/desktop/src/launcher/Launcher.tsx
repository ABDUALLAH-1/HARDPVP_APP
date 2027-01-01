import { Mark, Wordmark } from '@hardpvp/brand/logo';
import {
  Action,
  Avatar,
  Dialog,
  Person,
  PlayerName,
  Presence,
  Quiet,
  Rich,
  clockText,
  count,
  dateText,
  facts,
  mark,
  playerNumber,
  rankText,
  t,
} from '@hardpvp/ui';
import { Maximize, Minimize, Minus, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LEGAL_VERSION } from '@hardpvp/shared';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { Clans } from '../pages/Clans.tsx';
import { Events } from '../pages/Events.tsx';
import { FightRules } from '../pages/FightRules.tsx';
import { Friends, Invites } from '../pages/Friends.tsx';
import { LiveMatches } from '../pages/LiveMatches.tsx';
import { Profile } from '../pages/Profile.tsx';
import { OwnAppeal } from '../pages/Record.tsx';
import { Ranks } from '../pages/Ranks.tsx';
import { Settings } from '../pages/Settings.tsx';
import { Stars } from '../pages/Stars.tsx';
import { Store } from '../pages/Store.tsx';
import { platform, type Update } from '../platform.ts';
import { usePreferences } from '../preferences.ts';
import { attempt, go, openProfile, useApp, type Page } from '../state.ts';
import { isStaff, mustAccept } from '../screen.ts';
import { Challenges } from '../ui/Challenges.tsx';
import { PrivateInvites } from '../ui/PrivateMatch.tsx';
import { RankBars, RankIcon, nextRankText } from '../ui/ranks.tsx';
import { StarBalance } from '../ui/stars.tsx';
import { LinkRoblox, SignIn } from './SignIn.tsx';
import { useNow } from '../ui/clock.ts';

const Staff = lazy(() => import('../staff/Staff.tsx'));

export function Launcher() {
  const { me, page, session } = useApp();
  const [leaving, setLeaving] = useState(false);
  const [full, toggleFull] = useFullScreen();
  // A full screen has nowhere to be dragged to.
  const drag = full ? undefined : true;
  const ready = session === 'in' && !!me?.roblox;
  const pages: [Page, string][] = [
    ['home', t('Home')],
    ['live', t('Live')],
    ['ranks', t('Leaderboard')],
    ['profile', t('Profile')],
    ['friends', t('Friends')],
    ['clans', t('Gangs')],
    ['events', t('Events')],
    ['store', t('Store')],
    ['settings', t('Settings')],
  ];
  const staff = isStaff(me);
  if (staff) pages.push(['staff', t('Staff')]);
  const shown = (page === 'staff' ? staff : ready) ? page : 'home';

  return (
    <div className="launcher">
      <header className="titlebar" data-tauri-drag-region={drag}>
        <Mark className="mark" fill="#fff" />
        {session === 'in' && me && (
          <nav aria-label={t('Pages')}>
            {pages
              .filter(([key]) => ready || key === 'home' || key === 'staff')
              .map(([key, label]) => (
                <button type="button" key={key} aria-current={shown === key ? 'page' : undefined} onClick={() => go(key)}>
                  {label}
                </button>
              ))}
          </nav>
        )}
        <span className="grow" data-tauri-drag-region={drag} style={{ height: '100%' }} />
        {ready && <StarBalance current={shown === 'stars'} />}
        {platform.native && (
          <span className="row" style={{ gap: 0 }}>
            <Quiet bare aria-label={t('Minimise')} onClick={() => platform.minimize()}>
              <Minus size="1.1rem" />
            </Quiet>
            <Quiet bare aria-label={full ? t('Leave full screen') : t('Full screen')} title={`${full ? t('Leave full screen') : t('Full screen')} (F11)`} onClick={toggleFull}>
              {full ? <Minimize size="1rem" /> : <Maximize size="1rem" />}
            </Quiet>
            <Quiet bare aria-label={t('Close')} onClick={() => (me?.inServer ? setLeaving(true) : platform.close())}>
              <X size="1.1rem" />
            </Quiet>
          </span>
        )}
      </header>
      <Dialog open={leaving} onClose={() => setLeaving(false)} title={t('Close HARDPVP?')}>
        <div className="stack">
          <p className="soft">{t('The overlay closes too. In a match, you lose if you are not back within a minute.')}</p>
          <div className="row">
            <Quiet danger onClick={() => platform.close()}>
              {t('Close HARDPVP')}
            </Quiet>
            <Quiet onClick={() => setLeaving(false)}>{t('Keep it open')}</Quiet>
          </div>
        </div>
      </Dialog>
      {shown === 'home' ? (
        <Home />
      ) : (
        <main className="content">
          <Suspense>
            {shown === 'live' && <LiveMatches />}
            {shown === 'ranks' && <Ranks />}
            {shown === 'profile' && <Profile />}
            {shown === 'friends' && <Friends />}
            {shown === 'clans' && <Clans />}
            {shown === 'events' && <Events />}
            {shown === 'store' && <Store />}
            {shown === 'stars' && <Stars />}
            {shown === 'rules' && <FightRules />}
            {shown === 'settings' && <Settings />}
            {shown === 'staff' && <Staff />}
          </Suspense>
        </main>
      )}
    </div>
  );
}

/** F11 and the button in the title bar. */
function useFullScreen(): [boolean, () => void] {
  const [full, setFull] = useState(false);
  const toggle = useCallback(() => {
    void attempt(platform.setFullScreen(!full).then(() => setFull(!full)));
  }, [full]);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key !== 'F11' || event.repeat) return;
      event.preventDefault();
      toggle();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [toggle]);
  return [full, toggle];
}

function Home() {
  const { session, me, connected } = useApp();
  return (
    <main className="home">
      <Mark className="scenery" />
      <section className="hero">
        <Wordmark className="wordmark" />
        {session === 'out' && <SignIn />}
        {session === 'in' && me && !me.roblox && (
          <div className="stack" style={{ gap: '1rem' }}>
            <LinkRoblox />
            <p className="faint num">{t('Your HARDPVP ID is {id}.', { id: playerNumber(me.number) })}</p>
          </div>
        )}
        {session === 'in' && me?.roblox && <JoinServer />}
        {session === 'in' && !me && (
          <p className="soft">{connected ? t('Loading your account') : t('Connecting to HARDPVP. This retries by itself.')}</p>
        )}
        <Updates />
      </section>
      {session === 'in' && me?.card && <Side />}
    </main>
  );
}

function ServerLine() {
  const { server, connected, session } = useApp();
  if (session === 'in' && !connected) return <p className="soft">{t('Reconnecting to HARDPVP')}</p>;
  if (!server) return null;
  const text = {
    unconfigured: t('The game server is not connected yet.'),
    connecting: t('Checking the game server.'),
    unreachable: t('ER:LC is not answering right now, so matches are paused.'),
    empty: t('The server is empty. Be the first one in.'),
    online: null,
  }[server.state];
  if (text) return <p className="soft">{text}</p>;
  return (
    <p className="soft num">
      {facts(
        t('{players} of {max} players in the server', { players: server.players, max: server.maxPlayers }),
        server.liveMatches > 0 && count(server.liveMatches, '{n} match running', '{n} matches running'),
        server.queued > 0 && count(server.queued, '{n} searching', '{n} searching now'),
        server.waiting > 0 && count(server.waiting, '{n} waiting to get in', '{n} waiting to get in now'),
      )}
    </p>
  );
}

function JoinServer() {
  const { me, server, game, match, links } = useApp();
  const { menuKey } = usePreferences();
  const now = useNow(1_000);
  const toAccept = useApp(mustAccept);
  if (me!.banned) {
    return (
      <div className="stack">
        <h1>{t('You are banned from HARDPVP')}</h1>
        <p style={{ fontSize: '1.15rem' }}>
          <bdi>{me!.banned.reason}</bdi>
        </p>
        <p className="soft">
          {me!.banned.until ? t('Ends {date}.', { date: dateText(me!.banned.until) }) : t('This ban has no end date.')}
        </p>
        <OwnAppeal />
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: '1rem', justifyItems: 'start' }}>
      {toAccept && (
        <Action size="big" brand onClick={() => void attempt(live.ask({ t: 'match.accept' }))}>
          {t('Match found, accept')}
        </Action>
      )}
      {me!.inServer ? (
        <div className="stack" style={{ gap: '.3rem' }}>
          <h1>{match ? t('Your match is running') : t('You are in the server')}</h1>
          <p className="soft row" style={{ gap: '.5rem' }}>
            {game.running ? (
              <Rich text={mark('Go back to Roblox and press {key} to open the menu.')} parts={{ key: <span className="key">{menuKey}</span> }} />
            ) : (
              t('Open Roblox on this computer to see the overlay.')
            )}
          </p>
        </div>
      ) : (
        <>
          <Action size="big" disabled={!server?.joinUrl || server.serverOpen === false} onClick={() => void attempt(platform.openUrl(server!.joinUrl!))}>
            {t('Join server')}
          </Action>
          {game.running && <p className="soft">{t('Roblox is open. The overlay starts by itself once you are in the server.')}</p>}
        </>
      )}
      <ServerLine />
      {me!.legalDue && links && (
        <div className="row wrap">
          <span>{t('Read and accept our terms and privacy policy to play.')}</span>
          <Quiet onClick={() => void attempt(platform.openUrl(new URL('/terms', links.website).href))}>{t('Terms')}</Quiet>
          <Quiet onClick={() => void attempt(platform.openUrl(new URL('/privacy', links.website).href))}>{t('Privacy policy')}</Quiet>
          <Action size="small" onClick={() => void attempt(api.post('/v1/legal/accept', { body: { version: LEGAL_VERSION } }))}>{t('I accept both')}</Action>
        </div>
      )}
      {me!.rulesDue && (
        <div className="row wrap">
          <span>{t('You accept the fight rules in the game, before your first match.')}</span>
          <Quiet onClick={() => go('rules')}>{t('Read the rules')}</Quiet>
        </div>
      )}
      {me!.cooldownUntil && me!.cooldownUntil > now && (
        <p className="soft num">{t('You left a match early. You can search again in {time}.', { time: clockText(me!.cooldownUntil - now) })}</p>
      )}
    </div>
  );
}

function Side() {
  const { me, friends } = useApp();
  const card = me!.card!;
  const around = friends.friends.filter((f) => f.presence !== 'offline');
  return (
    <aside className="stack" style={{ gap: '1.8rem', alignContent: 'end', minHeight: 0 }}>
      <button type="button" className="row" onClick={() => go('profile')} style={{ gap: '1rem' }}>
        <Avatar src={card.avatarUrl} name={card.name} size="4.2rem" leaning frame={card.look?.frame} />
        <span className="grow">
          <PlayerName player={card} dressed />
        </span>
      </button>
      <div className="stack" style={{ gap: '.8rem' }}>
        {(['solo', 'team'] as const).map((ladder) => (
          <div className="row" key={ladder} style={{ gap: '1rem' }}>
            <RankIcon rank={card.ranks[ladder]} size="4.8rem" />
            <span className="grow stack" style={{ gap: '.3rem' }}>
              <span className="row between">
                <strong>{rankText(card.ranks[ladder])}</strong>
                <span className="soft">{ladder === 'solo' ? '1v1' : t('2v2 and 3v3')}</span>
              </span>
              <RankBars rank={card.ranks[ladder]} />
              <span className="faint num" style={{ fontSize: '.9rem', lineHeight: 1.3 }}>
                {nextRankText(card.ranks[ladder])}
              </span>
            </span>
          </div>
        ))}
      </div>
      <PrivateInvites />
      <Challenges />
      <Invites />
      <div>
        <h2>{t('Friends online')}</h2>
        {around.length === 0 ? (
          <p className="soft">
            {t('Nobody right now.')}{' '}
            <button type="button" className="link" onClick={() => go('friends')}>
              {t('Find players')}
            </button>
          </p>
        ) : (
          <div className="list" style={{ maxHeight: '13rem', overflowY: 'auto' }}>
            {around.map((f) => (
              <Person
                key={f.id}
                player={f}
                detail={<Presence state={f.presence} />}
                onOpen={() => openProfile(f.id)}
                end={<Quiet onClick={() => void attempt(live.ask({ t: 'party.invite', playerId: f.id }), t('Invited {name}', { name: f.name }))}>{t('Invite')}</Quiet>}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

function Updates() {
  const [update, setUpdate] = useState<Update>(null);
  const [busy, setBusy] = useState(false);
  const inMatch = useApp((s) => s.match !== null);
  useEffect(() => {
    const check = () => void platform.findUpdate().then(setUpdate, () => {});
    check();
    const timer = setInterval(check, 30 * 60_000);
    return () => clearInterval(timer);
  }, []);
  if (!update) return <span />;
  return (
    <div className="row">
      <span>{t('Version {version} is ready.', { version: update.version })}</span>
      <Quiet
        disabled={busy || inMatch}
        onClick={() => {
          setBusy(true);
          void attempt(platform.installUpdate()).then(() => setBusy(false));
        }}
      >
        {busy ? t('Updating. The app opens again by itself.') : t('Update and restart')}
      </Quiet>
    </div>
  );
}
