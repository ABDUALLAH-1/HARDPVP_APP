import { Mark, Wordmark } from '@hardpvp/brand/logo';
import { roleAtLeast } from '@hardpvp/shared';
import { Maximize, Minimize, Minus, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { live } from '../net/live.ts';
import { Events } from '../pages/Events.tsx';
import { Friends, Invites } from '../pages/Friends.tsx';
import { Profile } from '../pages/Profile.tsx';
import { Ranks } from '../pages/Ranks.tsx';
import { Settings } from '../pages/Settings.tsx';
import { platform, type Update } from '../platform.ts';
import { usePreferences } from '../preferences.ts';
import { attempt, go, openProfile, useApp, type Page } from '../state.ts';
import { Action, Avatar, Person, PlayerName, Presence, Quiet, clockText, playerNumber, useNow } from '../ui/bits.tsx';
import { Dialog } from '../ui/controls.tsx';
import { RankBars, RankIcon, nextRankText } from '../ui/ranks.tsx';
import { LinkRoblox, SignIn } from './SignIn.tsx';

const Staff = lazy(() => import('../staff/Staff.tsx'));

export function Launcher() {
  const { me, page, session } = useApp();
  const [leaving, setLeaving] = useState(false);
  const [full, toggleFull] = useFullScreen();
  // A full screen has nowhere to be dragged to.
  const drag = full ? undefined : true;
  const ready = session === 'in' && !!me?.roblox;
  const pages: [Page, string][] = [
    ['home', 'Home'],
    ['ranks', 'Leaderboard'],
    ['profile', 'Profile'],
    ['friends', 'Friends'],
    ['events', 'Events'],
    ['settings', 'Settings'],
  ];
  if (me && roleAtLeast(me.role, 'helper')) pages.push(['staff', 'Staff']);
  const shown = ready || (page === 'staff' && me) ? page : 'home';

  return (
    <div className="launcher">
      <header className="titlebar" data-tauri-drag-region={drag}>
        <Mark className="mark" fill="#fff" />
        {session === 'in' && me && (
          <nav aria-label="Pages">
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
        {platform.native && (
          <span className="row" style={{ gap: 0 }}>
            <Quiet bare aria-label="Minimise" onClick={() => platform.minimize()}>
              <Minus size="1.1rem" />
            </Quiet>
            <Quiet bare aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen (F11)' : 'Full screen (F11)'} onClick={toggleFull}>
              {full ? <Minimize size="1rem" /> : <Maximize size="1rem" />}
            </Quiet>
            <Quiet bare aria-label="Close" onClick={() => (me?.inServer ? setLeaving(true) : platform.close())}>
              <X size="1.1rem" />
            </Quiet>
          </span>
        )}
      </header>
      <Dialog open={leaving} onClose={() => setLeaving(false)} title="Close HARDPVP?">
        <div className="stack">
          <p className="soft">The overlay closes too. In a match, you lose if you are not back within a minute.</p>
          <div className="row">
            <Quiet danger onClick={() => platform.close()}>
              Close HARDPVP
            </Quiet>
            <Quiet onClick={() => setLeaving(false)}>Keep it open</Quiet>
          </div>
        </div>
      </Dialog>
      {shown === 'home' ? (
        <Home />
      ) : (
        <main className="content">
          <Suspense>
            {shown === 'ranks' && <Ranks />}
            {shown === 'profile' && <Profile />}
            {shown === 'friends' && <Friends />}
            {shown === 'events' && <Events />}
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
            <p className="faint num">Your HARDPVP ID is {playerNumber(me.number)}.</p>
          </div>
        )}
        {session === 'in' && me?.roblox && <JoinServer />}
        {session === 'in' && !me && (
          <p className="soft">{connected ? 'Loading your account' : 'Connecting to HARDPVP. This retries by itself.'}</p>
        )}
        <Updates />
      </section>
      {session === 'in' && me?.card && <Side />}
    </main>
  );
}

function ServerLine() {
  const { server, connected, session } = useApp();
  if (session === 'in' && !connected) return <p className="soft">Reconnecting to HARDPVP</p>;
  if (!server) return null;
  const text = {
    unconfigured: 'The game server is not connected yet.',
    connecting: 'Checking the game server.',
    unreachable: 'ER:LC is not answering right now, so matches are paused.',
    empty: 'The server is empty. Be the first one in.',
    online: null,
  }[server.state];
  if (text) return <p className="soft">{text}</p>;
  return (
    <p className="soft num">
      <strong style={{ color: '#fff' }}>
        {server.players} of {server.maxPlayers}
      </strong>{' '}
      players in the server
      {server.liveMatches > 0 && `, ${server.liveMatches} ${server.liveMatches === 1 ? 'match' : 'matches'} running`}
      {server.queued > 0 && `, ${server.queued} searching`}
      {server.waiting > 0 && `, ${server.waiting} waiting to get in`}
    </p>
  );
}

function JoinServer() {
  const { me, server, game, match } = useApp();
  const { menuKey } = usePreferences();
  const now = useNow(1_000);
  if (me!.banned) {
    return (
      <div className="stack">
        <h1>You are banned from HARDPVP</h1>
        <p className="soft">
          {me!.banned.reason}. {me!.banned.until ? `Ends ${new Date(me!.banned.until).toLocaleString('en')}.` : 'This ban has no end date.'}
        </p>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: '1rem', justifyItems: 'start' }}>
      {match?.phase === 'accept' && !match.players.find((p) => p.id === me!.id)?.accepted && (
        <Action size="big" brand onClick={() => void attempt(live.ask({ t: 'match.accept' }))}>
          Match found, accept
        </Action>
      )}
      {me!.inServer ? (
        <div className="stack" style={{ gap: '.3rem' }}>
          <h1>{match ? 'Your match is running' : 'You are in the server'}</h1>
          <p className="soft row" style={{ gap: '.5rem' }}>
            {game.running ? (
              <>
                Go back to Roblox and press <span className="key">{menuKey}</span> to open the menu.
              </>
            ) : (
              'Open Roblox on this computer to see the overlay.'
            )}
          </p>
        </div>
      ) : (
        <>
          <Action size="big" disabled={!server?.joinUrl} onClick={() => void attempt(platform.openUrl(server!.joinUrl!))}>
            Join server
          </Action>
          {game.running && <p className="soft">Roblox is open. The overlay starts by itself once you are in the server.</p>}
        </>
      )}
      <ServerLine />
      {me!.cooldownUntil && me!.cooldownUntil > now && (
        <p className="soft num">You left a match early. You can search again in {clockText(me!.cooldownUntil - now)}.</p>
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
        <Avatar src={card.avatarUrl} name={card.name} size="4.2rem" leaning />
        <span className="grow">
          <PlayerName player={card} />
        </span>
      </button>
      <div className="stack" style={{ gap: '.8rem' }}>
        {(['solo', 'team'] as const).map((ladder) => (
          <div className="row" key={ladder} style={{ gap: '1rem' }}>
            <RankIcon rank={card.ranks[ladder]} size="4.8rem" />
            <span className="grow stack" style={{ gap: '.3rem' }}>
              <span className="row between">
                <strong>{card.ranks[ladder].label}</strong>
                <span className="soft">{ladder === 'solo' ? '1v1' : '2v2 and 3v3'}</span>
              </span>
              <RankBars rank={card.ranks[ladder]} />
              <span className="faint num" style={{ fontSize: '.9rem', lineHeight: 1.3 }}>
                {nextRankText(card.ranks[ladder])}
              </span>
            </span>
          </div>
        ))}
      </div>
      <Invites />
      <div>
        <h2>Friends online</h2>
        {around.length === 0 ? (
          <p className="soft">
            Nobody right now.{' '}
            <button type="button" className="link" onClick={() => go('friends')}>
              Find players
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
                end={<Quiet onClick={() => void attempt(live.ask({ t: 'party.invite', playerId: f.id }), `Invited ${f.name}`)}>Invite</Quiet>}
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
      <span>Version {update.version} is ready.</span>
      <Quiet
        disabled={busy || inMatch}
        onClick={() => {
          setBusy(true);
          void attempt(platform.installUpdate()).then(() => setBusy(false));
        }}
      >
        {busy ? 'Downloading' : 'Update and restart'}
      </Quiet>
    </div>
  );
}
