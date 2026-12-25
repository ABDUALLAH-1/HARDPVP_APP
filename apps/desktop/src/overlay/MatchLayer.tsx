import { ladderOf, promotion, type MatchPlayerView, type MatchView, type Rank, type TeamIndex } from '@hardpvp/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { live } from '../net/live.ts';
import { usePreferences } from '../preferences.ts';
import { sound } from '../sound.ts';
import { attempt, useApp } from '../state.ts';
import { Action, Avatar, Quiet, barsText, clockText, useNow } from '../ui/bits.tsx';
import { RankBars, RankIcon, Star, nextRankText } from '../ui/brand.tsx';
import { LEVEL_SHADES } from '../ui/rank-art.ts';
import { MicrophoneState } from './Hud.tsx';

const theirsOf = (m: MatchView): TeamIndex => (m.yourTeam === 0 ? 1 : 0);
const teamOf = (m: MatchView, team: TeamIndex): MatchPlayerView[] => m.players.filter((p) => p.team === team);

export function MatchLayer({ match }: { match: MatchView }) {
  switch (match.phase) {
    case 'accept':
      return <Accept match={match} />;
    case 'vote':
      return <Vote match={match} />;
    case 'transition':
      return <Transition match={match} />;
    case 'live':
    case 'waiting':
      return <Scoreboard match={match} />;
    case 'finished':
      return <Result match={match} />;
    default:
      return null;
  }
}

// ---------------------------------------------------------------- accept

function Accept({ match: m }: { match: MatchView }) {
  const now = useNow(100);
  const { menuKey } = usePreferences();
  const { acceptedAll, mine } = {
    acceptedAll: m.players.filter((p) => p.accepted).length,
    mine: m.players.find((p) => p.id === useApp.getState().me?.id)?.accepted ?? false,
  };
  const total = useRef(Math.max(1, m.endsAt! - now));
  const left = Math.max(0, m.endsAt! - now);
  return (
    <div className="band" role="alertdialog" aria-label="Match found">
      <div className="land" style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: '2.6rem' }}>Match found</h1>
        <p className="soft">
          {m.mode} {m.ranked ? 'ranked' : 'unranked'}
        </p>
      </div>
      <div className="row" style={{ gap: '.4rem' }} aria-label={`${acceptedAll} of ${m.players.length} players are ready`}>
        {m.players.map((p) => (
          <span key={p.id} style={{ opacity: p.accepted ? 1 : 0.3 }}>
            <Avatar src={p.accepted ? p.avatarUrl : ''} name={p.accepted ? p.name : '?'} size="3rem" leaning />
          </span>
        ))}
      </div>
      {mine ? (
        <p>Waiting for the others.</p>
      ) : (
        <p className="row" style={{ fontSize: '1.2rem', fontWeight: 650 }}>
          Press <span className="key">{menuKey}</span> to accept
        </p>
      )}
      <div className="meter" style={{ width: '22rem' }}>
        <i style={{ transform: `scaleX(${left / total.current})` }} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- vote

function Vote({ match: m }: { match: MatchView }) {
  const now = useNow(200);
  const vote = m.vote!;
  const myId = useApp((s) => s.me?.id) ?? '';
  const left = Math.max(0, Math.ceil((m.endsAt! - now) / 1000));
  return (
    <div className="stage" style={{ background: 'rgba(0,0,0,.9)' }}>
      <div style={{ textAlign: 'center' }}>
        <h1>Pick a map</h1>
        <p className="soft">Each side picks one, then one of the two is drawn. You play the whole match on it.</p>
      </div>
      <div className="arenas">
        {vote.options.map((a) => (
          <button
            type="button"
            key={a.id}
            className="arena shear"
            style={a.imageUrl ? { backgroundImage: `url("${a.imageUrl}")` } : {}}
            aria-pressed={vote.picks[myId] === a.id}
            onClick={() => void attempt(live.ask({ t: 'match.vote', arenaId: a.id }))}
          >
            <span className="voters">
              {m.players
                .filter((p) => vote.picks[p.id] === a.id)
                .map((p) => (
                  <Avatar key={p.id} src={p.avatarUrl} name={p.name} size="1.9rem" leaning />
                ))}
            </span>
            <span className="name">{a.name}</span>
          </button>
        ))}
      </div>
      <span className="score" style={{ fontSize: '2.8rem' }} aria-label={`${left} seconds left`}>
        {left}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- between rounds

function Transition({ match: m }: { match: MatchView }) {
  const now = useNow(100);
  const black = m.blackoutAt !== null && now >= m.blackoutAt;
  if (black) return <Countdown match={m} now={now} />;
  return m.rounds.length > 0 || m.replaying ? <RoundEnd match={m} /> : <Drawn match={m} />;
}

/** Shows the two picks taking turns, then settles on the one that was drawn. */
function Drawn({ match: m }: { match: MatchView }) {
  const picks = [...new Set(m.vote?.teamPicks.filter((p): p is string => p !== null) ?? [])];
  const [lit, setLit] = useState(0);
  const [settled, setSettled] = useState(picks.length < 2);
  useEffect(() => {
    if (settled) return;
    let turn = 0;
    const timer = setInterval(() => {
      turn += 1;
      setLit(turn % 2);
      sound.tick();
      if (turn < 9) return;
      clearInterval(timer);
      setSettled(true);
    }, 170);
    return () => clearInterval(timer);
  }, [settled]);
  const chosen = settled ? m.arena?.id : picks[lit];
  const options = m.vote?.options ?? (m.arena ? [m.arena] : []);
  return (
    <div className="stage" style={{ background: 'rgba(0,0,0,.9)' }}>
      <h1>{settled ? m.arena?.name : 'Drawing the map'}</h1>
      <div className="arenas">
        {options.map((a) => (
          <div
            key={a.id}
            className={`arena shear ${a.id === chosen ? 'drawn' : 'lost'}`}
            style={a.imageUrl ? { backgroundImage: `url("${a.imageUrl}")` } : {}}
          >
            <span className="name">{a.name}</span>
          </div>
        ))}
      </div>
      <StartsIn match={m} />
    </div>
  );
}

/** Shown while commands for other matches are ahead of ours in line. */
function StartsIn({ match: m }: { match: MatchView }) {
  const now = useNow(250);
  return (
    <p className="soft num">
      Best of {m.roundsToWin * 2 - 1}. Get your weapon ready. The fight starts in {clockText(Math.max(0, m.endsAt! - now) + 999)}.
    </p>
  );
}

function RoundEnd({ match: m }: { match: MatchView }) {
  const last = m.rounds.at(-1);
  const won = last?.winner === m.yourTeam;
  const replay = m.replaying;
  const name = (id: string) => m.players.find((p) => p.id === id)?.name ?? '';
  return (
    <div className="band">
      <h1 className={`land ${won && !replay ? 'brand-text' : ''}`} style={{ fontSize: '3rem' }}>
        {replay ? 'This round is played again' : won ? 'Round won' : 'Round lost'}
      </h1>
      <Tally match={m} />
      {last && !replay && (
        <div className="row" style={{ gap: '1.6rem' }}>
          {last.kills.map((k) => (
            <span key={k.victimId} className="soft">
              <strong style={{ color: '#fff' }}>{name(k.killerId)}</strong> killed {name(k.victimId)}
            </span>
          ))}
          <span className="faint num">{clockText(last.durationMs)}</span>
        </div>
      )}
    </div>
  );
}

function Countdown({ match: m, now }: { match: MatchView; now: number }) {
  const left = Math.max(0, Math.ceil((m.endsAt! - now) / 1000));
  const last = useRef(left);
  useEffect(() => {
    if (left !== last.current && left > 0 && left <= 5) sound.tick();
    last.current = left;
  }, [left]);
  return (
    <div className="stage solid" role="timer">
      <div className="versus">
        <Corner players={teamOf(m, m.yourTeam)} match={m} />
        <span key={left} className="score count land">
          {left > 0 ? left : 'Go'}
        </span>
        <Corner players={teamOf(m, theirsOf(m))} match={m} />
      </div>
      <div className="stack" style={{ justifyItems: 'center' }}>
        <Pips match={m} />
        <p className="soft">
          Round {m.round} on {m.arena?.name}
        </p>
      </div>
    </div>
  );
}

function Corner({ players, match }: { players: MatchPlayerView[]; match: MatchView }) {
  return (
    <div className="corner">
      {players.map((p) => (
        <div className="row" key={p.id} style={{ opacity: p.forfeited ? 0.35 : 1 }}>
          <Avatar src={p.avatarUrl} name={p.name} size="4.4rem" leaning />
          <span>
            <strong style={{ fontSize: '1.35rem', display: 'block', lineHeight: 1.2 }}>{p.name}</strong>
            <span className="soft">{p.forfeited ? 'Left the match' : p.ranks[ladderOf(match.mode)].label}</span>
          </span>
          <RankIcon rank={p.ranks[ladderOf(match.mode)]} size="4.4rem" />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- live

function Pips({ match: m }: { match: MatchView }) {
  const played = m.rounds.map((r) => (r.winner === m.yourTeam ? 'ours' : 'theirs'));
  const total = m.roundsToWin * 2 - 1;
  return (
    <div className="pips" role="img" aria-label={`${m.score[m.yourTeam]} to ${m.score[theirsOf(m)]}, first to ${m.roundsToWin}`}>
      {Array.from({ length: Math.max(total, played.length) }, (_, i) => (
        <i key={i} className={played[i] ?? ''} />
      ))}
    </div>
  );
}

function Tally({ match: m }: { match: MatchView }) {
  return (
    <div className="tally">
      <b className="score shear">{m.score[m.yourTeam]}</b>
      <b className="score shear">{m.score[theirsOf(m)]}</b>
    </div>
  );
}

function Scoreboard({ match: m }: { match: MatchView }) {
  const now = useNow(500);
  const myId = useApp((s) => s.me?.id);
  const connected = useApp((s) => s.connected);
  const me = m.players.find((p) => p.id === myId);
  const gone = m.players.filter((p) => p.returnBy !== null);
  const side = (team: TeamIndex, place: 'left' | 'right') => {
    const players = teamOf(m, team);
    const faces = players.map((p) => (
      <span key={p.id} className={`fighter ${p.alive && !p.forfeited ? '' : 'dead'}`}>
        <Avatar src={p.avatarUrl} name={p.name} size="2.5rem" leaning />
      </span>
    ));
    const label = <strong className="cut" style={{ maxWidth: '10rem' }}>{players.length === 1 ? players[0]!.name : team === m.yourTeam ? 'Your team' : 'Opponents'}</strong>;
    return <div className={`side shear ${place}`}>{place === 'left' ? [<span key="l" className="cut">{label}</span>, ...faces] : [...faces, <span key="l" className="cut">{label}</span>]}</div>;
  };
  return (
    <div className="hud-top">
      <div className="board">
        {side(m.yourTeam, 'left')}
        <Tally match={m} />
        {side(theirsOf(m), 'right')}
      </div>
      <div className="row" style={{ gap: '1rem' }}>
        <MicrophoneState />
        <Pips match={m} />
        {m.liveSince !== null && (
          <span className="score" style={{ fontSize: '1rem', textShadow: '0 1px 4px #000' }}>
            {clockText(now - m.liveSince)}
          </span>
        )}
      </div>
      {!connected && <div className="banner shear warn">Reconnecting to HARDPVP</div>}
      {me?.outside && <div className="banner shear warn">Go back to the arena or you lose the round</div>}
      {me && !me.alive && m.phase === 'live' && m.mode !== '1v1' && <div className="banner shear">You are out. Your team plays on.</div>}
      {gone.map((p) => (
        <div className="banner shear" key={p.id}>
          {p.id === myId ? 'Come back to the server' : `${p.name} left and can come back`}
          <span className="score">{clockText(p.returnBy! - now)}</span>
        </div>
      ))}
      {m.replayVotes.length > 0 && m.phase === 'live' && (
        <div className="banner shear">
          {m.replayVotes.includes(myId ?? '') ? 'You asked to replay this round' : 'Someone asked to replay this round. Answer in the menu.'}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- result

function Result({ match: m }: { match: MatchView }) {
  const myId = useApp((s) => s.me?.id) ?? '';
  const result = m.result;
  const won = result?.winner === m.yourTeam;
  const cancelled = !result || result.winner === null;
  const move = result?.moves[myId];
  const close = () => attempt(live.ask({ t: 'match.close' }));
  const again = async () => {
    if (!(await close())) return;
    const saved = JSON.parse(localStorage.getItem('search') ?? '{}') as { modes?: MatchView['mode'][]; ranked?: boolean };
    await attempt(live.ask({ t: 'queue.join', modes: saved.modes ?? [m.mode], ranked: saved.ranked ?? m.ranked }));
  };
  const leader = useApp((s) => !s.party || s.party.leaderId === s.me?.id);
  const why = {
    score: null,
    forfeit: won ? 'The other side left the match.' : 'Your side left the match.',
    admin: 'Staff decided this match.',
    void: 'The match was cancelled. Nobody won or lost any rank.',
  }[result?.reason ?? 'void'];

  return (
    <div className="stage" style={{ background: 'rgba(0,0,0,.93)', gap: '1.5rem' }}>
      <div style={{ textAlign: 'center' }} className="land">
        <span className={`verdict ${won ? 'brand-text' : ''}`} style={{ padding: '0 .3em' }}>
          {cancelled ? 'Cancelled' : won ? 'Victory' : 'Defeat'}
        </span>
        {why && <p className="soft">{why}</p>}
      </div>
      <Tally match={m} />
      {move && <RankMove {...move} />}
      <table className="data" style={{ width: '42rem' }}>
        <thead>
          <tr>
            <th style={{ background: 'none' }}>Player</th>
            <th className="right" style={{ background: 'none' }}>Kills</th>
            <th className="right" style={{ background: 'none' }}>Deaths</th>
            {move && <th className="right" style={{ background: 'none' }}>Rank</th>}
          </tr>
        </thead>
        <tbody>
          {[...m.players]
            .sort((a, b) => Number(b.team === m.yourTeam) - Number(a.team === m.yourTeam) || b.kills - a.kills)
            .map((p) => {
              const r = result?.moves[p.id];
              return (
                <tr key={p.id} className={p.id === myId ? 'you' : ''}>
                  <td>
                    <span className="row">
                      <Avatar src={p.avatarUrl} name={p.name} size="2.1rem" />
                      <strong className={p.team === m.yourTeam ? '' : 'soft'}>{p.name}</strong>
                      {p.id === result?.mvpId && (
                        <span className="row" style={{ gap: '.3rem', color: 'var(--ice)', fontWeight: 650 }}>
                          <Star /> Best player
                        </span>
                      )}
                      {p.forfeited && <span className="faint">Left</span>}
                    </span>
                  </td>
                  <td className="right">{p.kills}</td>
                  <td className="right">{p.deaths}</td>
                  {move && (
                    <td className="right">
                      {r && (
                        <span className="row" style={{ gap: '.6rem', justifyContent: 'end' }}>
                          {r.to.label}
                          <RankIcon rank={r.to} size="2.4rem" />
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
        </tbody>
      </table>
      <div className="row" style={{ gap: '1rem' }}>
        {leader && (
          <Action size="big" onClick={() => void again()}>
            Search again
          </Action>
        )}
        <Quiet onClick={() => void close()} style={{ minHeight: '3.4rem', padding: '0 1.6rem' }}>
          Close
        </Quiet>
      </div>
    </div>
  );
}

/** Starts on the rank before the match, then moves to the new one. A new level gets the whole screen first. */
function RankMove({ bars, from, to }: { bars: number; from: Rank; to: Rank }) {
  const [step, setStep] = useState<'before' | 'level' | 'after'>('before');
  const up = promotion(from, to);
  useEffect(() => {
    if (step === 'after') return;
    const timer = setTimeout(
      () => {
        if (step === 'before' && up === 'level') sound.levelUp();
        if (step === 'before' && up === 'tier') sound.tierUp();
        setStep(step === 'before' && up === 'level' ? 'level' : 'after');
      },
      step === 'before' ? 900 : 3_400,
    );
    return () => clearTimeout(timer);
  }, [step, up]);
  const shown = step === 'before' ? from : to;
  const moved = shown.label !== from.label;
  return (
    <>
      {step === 'level' && <NewLevel rank={to} first={from.level === null} onSkip={() => setStep('after')} />}
      <div className="row" style={{ gap: '1.6rem', width: '42rem' }}>
        <span key={shown.label} className={moved && up ? 'land' : ''}>
          <RankIcon rank={shown} size="8rem" />
        </span>
        <div className="grow stack" style={{ gap: '.5rem' }}>
          <div className="row between">
            <strong style={{ fontSize: '1.6rem', lineHeight: 1.1 }}>{shown.label}</strong>
            {to.placementsLeft === 0 && from.placementsLeft === 0 && (
              <span className="score" style={{ fontSize: '1.3rem' }}>
                {bars === 0 ? 'No bar lost' : barsText(bars)}
              </span>
            )}
          </div>
          <RankBars key={shown.label} rank={shown} className="tall" />
          <span className="soft num">{nextRankText(shown)}</span>
        </div>
      </div>
    </>
  );
}

function NewLevel({ rank, first, onSkip }: { rank: Rank; first: boolean; onSkip: () => void }) {
  return (
    <div className="new-level" role="status" onClick={onSkip} style={{ '--shade': LEVEL_SHADES[rank.level!][2] } as CSSProperties}>
      <i />
      <i />
      <i />
      <span className="icon">
        <RankIcon rank={rank} size="24rem" />
      </span>
      <strong className="verdict">{rank.label}</strong>
      <span style={{ fontSize: '1.25rem' }}>
        {first ? 'Your first rank' : rank.level === 'hardinet' ? 'You are one of the best ten' : 'You reached a new level'}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- sounds

/** Plays a cue when the match moves on. Follows the state, so it works after a reconnect too. */
export function useMatchSounds(): void {
  useEffect(
    () =>
      useApp.subscribe((state, before) => {
        const [now, old] = [state.match, before.match];
        if (!now || now === old) return;
        if (now.phase === 'accept' && old?.id !== now.id) sound.found();
        if (old?.id !== now.id) return;
        if (now.phase === 'live' && old.phase !== 'live') sound.go();
        if (now.rounds.length > old.rounds.length && now.phase !== 'finished') {
          if (now.rounds.at(-1)!.winner === now.yourTeam) sound.roundWon();
          else sound.roundLost();
        }
        if (now.phase === 'finished' && old.phase !== 'finished') {
          if (now.result?.winner === now.yourTeam) sound.won();
          else sound.lost();
        }
        const self = (m: typeof now) => m.players.find((p) => p.id === state.me?.id);
        if ((self(now)?.kills ?? 0) > (self(old)?.kills ?? 0)) sound.kill();
        if (now.phase === 'live' && old.phase === 'live' && self(old)?.alive && !self(now)?.alive) sound.death();
      }),
    [],
  );
}
