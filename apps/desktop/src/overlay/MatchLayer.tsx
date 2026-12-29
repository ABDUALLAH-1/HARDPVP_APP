import { ladderOf, promotion, type BarsReason, type MatchPlayerView, type MatchView, type Rank, type StarEarning, type TeamIndex } from '@hardpvp/shared';
import { Action, Avatar, Body, PlayerName, Quiet, Rich, STAR_KIND, barsText, clockText, count, facts, gain, mark, rankText, t } from '@hardpvp/ui';
import { Flag } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { live } from '../net/live.ts';
import { usePreferences } from '../preferences.ts';
import { sound } from '../sound.ts';
import { attempt, go, useApp } from '../state.ts';
import { ReportPlayer } from '../ui/ReportPlayer.tsx';
import { ShareMatch } from '../share/ShareMatch.tsx';
import { BARS_WHY, RankBars, RankIcon, Star, nextRankText } from '../ui/ranks.tsx';
import { StarAmount } from '../ui/stars.tsx';
import { LEVEL_SHADES } from '@hardpvp/brand/ranks';
import { MicrophoneState } from './Hud.tsx';
import { useNow } from '../ui/clock.ts';

const theirsOf = (m: MatchView): TeamIndex => (m.yourTeam === 0 ? 1 : 0);
/** Of three, the one that matters most stands between the others. */
const inTheMiddle = (players: MatchPlayerView[], isMain: (p: MatchPlayerView) => boolean): MatchPlayerView[] => {
  const main = players.filter(isMain);
  const others = players.filter((p) => !isMain(p));
  return players.length < 3 ? [...main, ...others] : [others[0]!, ...main, ...others.slice(1)];
};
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
  const myId = useApp((s) => s.me?.id);
  const ready = m.players.filter((p) => p.accepted).length;
  const mine = m.players.find((p) => p.id === myId)?.accepted ?? false;
  const total = useRef(Math.max(1, m.endsAt! - now));
  const left = Math.max(0, m.endsAt! - now);
  const team = (side: 'us' | 'them', players: MatchPlayerView[]) => (
    <div className={`half ${side}`}>
      <div className={`line-up of${players.length}`}>
        {players.map((p) => {
          // Opponents stay a secret until they accept, so nobody can dodge a player they dislike.
          const secret = side === 'them' && !p.accepted;
          return (
            <div key={`${p.id}${secret}`} className={p.accepted ? (secret ? '' : 'land') : 'unready'}>
              <Body src={p.bodyUrl} height="30em" hidden={secret} />
              {secret ? <strong className="soft">{t('Not ready yet')}</strong> : <PlayerName player={p} center />}
            </div>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="found" role="alertdialog" aria-label={t('Match found')}>
      {team('us', inTheMiddle(teamOf(m, m.yourTeam), (p) => p.id === myId))}
      {team('them', teamOf(m, theirsOf(m)))}
      <div className="head land">
        <span className="verdict">{t('Match found')}</span>
        <span>
          {m.kind === 'war' || m.kind === 'event' ? facts(m.mode, m.kind === 'war' ? t('Clan war') : t('Event')) : m.kind === 'private' ? t('{mode} private match', { mode: m.mode }) : m.practice ? t('{mode} practice', { mode: m.mode }) : m.friendly ? t('{mode} between friends', { mode: m.mode }) : m.ranked ? t('{mode} ranked', { mode: m.mode }) : t('{mode} unranked', { mode: m.mode })}
        </span>
      </div>
      <div className="foot">
        {mine ? (
          <strong className="num">
            {t('{n} of {all} players are ready', { n: ready, all: m.players.length })}
          </strong>
        ) : (
          <div className="banner shear">
            <Rich text={mark('Press {key} to accept')} parts={{ key: <span className="key">{menuKey}</span> }} />
          </div>
        )}
        <div className="meter" style={{ width: '26rem' }}>
          <i style={{ transform: `scaleX(${left / total.current})` }} />
        </div>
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
        <h1>{t('Pick a map')}</h1>
        <p className="soft">{t('Each side picks one, then one of the two is drawn. You play the whole match on it.')}</p>
      </div>
      <div className="arenas" data-panel>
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
      <span className="score" style={{ fontSize: '2.8rem' }} aria-label={count(left, '{n} second left', '{n} seconds left')}>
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
  if (m.practice && m.round > 1) return <NextRound match={m} />;
  return m.rounds.length > 0 || m.replaying ? <RoundEnd match={m} /> : <Drawn match={m} />;
}

/** In Practice nobody wins a Round, so there is only the next one. */
function NextRound({ match: m }: { match: MatchView }) {
  return (
    <div className="band">
      <h1 className="land" style={{ fontSize: '3rem' }}>{t('Round {n}', { n: m.round })}</h1>
      <span className="soft">{t('To stop, end the practice in the menu.')}</span>
    </div>
  );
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
      <h1>{settled ? m.arena?.name : t('Drawing the map')}</h1>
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
  const time = clockText(Math.max(0, m.endsAt! - now) + 999);
  return (
    <p className="soft num">
      {m.practice
        ? t('No score and no limit. Get your weapon ready. The fight starts in {time}.', { time })
        : t('Best of {n}. Get your weapon ready. The fight starts in {time}.', { n: m.roundsToWin * 2 - 1, time })}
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
        {replay ? t('This round is played again') : won ? t('Round won') : t('Round lost')}
      </h1>
      <Tally match={m} />
      {last && !replay && (
        <div className="row" style={{ gap: '1.6rem' }}>
          {last.kills.map((k) => (
            <span key={k.victimId} className="soft">
              <Rich
                text={mark('{killer} killed {victim}')}
                parts={{ killer: <strong style={{ color: '#fff' }}>{name(k.killerId)}</strong>, victim: name(k.victimId) }}
              />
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
          {left > 0 ? left : t('Go')}
        </span>
        <Corner players={teamOf(m, theirsOf(m))} match={m} />
      </div>
      <div className="stack" style={{ justifyItems: 'center' }}>
        {!m.practice && <Pips match={m} />}
        <p className="soft">
          {t('Round {n} on {map}', { n: m.round, map: m.arena?.name ?? '' })}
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
          <Avatar src={p.avatarUrl} name={p.name} size="4.4rem" leaning frame={p.look?.frame} />
          <span>
            <PlayerName player={p} dressed />
            <span className="soft">{p.forfeited ? t('Left the match') : rankText(p.ranks[ladderOf(match.mode)])}</span>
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
    <div className="pips" role="img" aria-label={t('{ours} to {theirs}, first to {n}', { ours: m.score[m.yourTeam], theirs: m.score[theirsOf(m)], n: m.roundsToWin })}>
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
  // During a pause nobody loses the Match for being away.
  const gone = m.resuming || (m.pausedUntil !== null && m.phase === 'waiting') ? [] : m.players.filter((p) => p.returnBy !== null);
  const back = m.players.find((p) => p.returnBy !== null)?.returnBy;
  const side = (team: TeamIndex, place: 'left' | 'right') => {
    const players = teamOf(m, team);
    const faces = players.map((p) => (
      <span key={p.id} className={`fighter ${p.alive && !p.forfeited ? '' : 'dead'}`}>
        <Avatar src={p.avatarUrl} name={p.name} size="2.5rem" leaning />
      </span>
    ));
    const label = <strong className="cut" style={{ maxWidth: '10rem' }}>{players.length === 1 ? players[0]!.name : team === m.yourTeam ? t('Your team') : t('Opponents')}</strong>;
    return <div className={`side shear ${place}`}>{place === 'left' ? [<span key="l" className="cut">{label}</span>, ...faces] : [...faces, <span key="l" className="cut">{label}</span>]}</div>;
  };
  return (
    <div className="hud-top">
      <div className="board">
        {side(m.yourTeam, 'left')}
        {m.practice ? <span className="drill shear">{t('Practice')}</span> : <Tally match={m} />}
        {side(theirsOf(m), 'right')}
      </div>
      <div className="row" style={{ gap: '1rem' }}>
        <MicrophoneState />
        {m.practice ? <span className="soft num">{t('Round {n}', { n: m.round })}</span> : <Pips match={m} />}
        {m.liveSince !== null && (
          <span className="score" style={{ fontSize: '1rem', textShadow: '0 1px 4px #000' }}>
            {clockText(now - m.liveSince)}
          </span>
        )}
      </div>
      {!connected && <div className="banner shear warn">{t('Reconnecting to HARDPVP')}</div>}
      {me?.outside && <div className="banner shear warn">{m.practice ? t('Go back to the arena') : t('Go back to the arena or you lose the round')}</div>}
      {me && !me.alive && m.phase === 'live' && m.mode !== '1v1' && <div className="banner shear">{t('You are out. Your team plays on.')}</div>}
      {gone.map((p) => (
        <div className="banner shear" key={p.id}>
          {p.id === myId ? t('Come back to the server') : t('{name} left and can come back', { name: p.name })}
          <span className="score">{clockText(p.returnBy! - now)}</span>
        </div>
      ))}
      {m.resuming && back && (
        <div className="banner shear">
          {t('The match goes on when everybody is back')}
          <span className="score">{clockText(back - now)}</span>
        </div>
      )}
      {m.pausedUntil !== null && (
        <div className="banner shear">
          {m.phase === 'live' ? t('The host pauses after this round') : t('Paused by the host')}
          {m.phase !== 'live' && <span className="score">{clockText(Math.max(0, m.pausedUntil - now))}</span>}
        </div>
      )}
      {m.replayVotes.length > 0 && m.phase === 'live' && (
        <div className="banner shear">
          {m.replayVotes.includes(myId ?? '') ? t('You asked to replay this round') : t('Someone asked to replay this round. Answer in the menu.')}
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
  const rematch = m.rematchVotes;
  const [reporting, setReporting] = useState(false);
  const close = () => attempt(live.ask({ t: 'match.close' }));
  const again = async () => {
    if (!(await close())) return;
    const saved = JSON.parse(localStorage.getItem('search') ?? '{}') as { modes?: MatchView['mode'][]; ranked?: boolean };
    await attempt(live.ask({ t: 'queue.join', modes: saved.modes ?? [m.mode], ranked: saved.ranked ?? m.ranked }));
  };
  const room = useApp((s) => s.room !== null);
  const back = async () => {
    if (!(await close())) return;
    go('play');
    useApp.setState({ open: 'menu' });
  };
  const leader = useApp((s) => !s.party || s.party.leaderId === s.me?.id);
  const why = {
    score: null,
    forfeit: won ? t('The other side left the match.') : t('Your side left the match.'),
    admin: t('Staff decided this match.'),
    void: t('The match was cancelled. Nobody won or lost any rank.'),
  }[result?.reason ?? 'void'];

  const best = result?.mvpId;
  // The best player stands in the middle, or whoever killed most when the best one was an opponent.
  const ranking = teamOf(m, m.yourTeam).sort((a, b) => Number(b.id === best) - Number(a.id === best) || b.kills - a.kills);
  const first = ranking[0];
  const team = inTheMiddle(ranking, (p) => p === first);

  return (
    <div data-panel className={`result ${cancelled ? 'cancelled' : won ? 'won' : 'lost'}`}>
      <span className="headline land">{cancelled ? t('Cancelled') : won ? t('Victory') : t('Defeat')}</span>
      <div className={`line-up of${team.length}`}>
        {team.map((p) => (
          <div key={p.id} className={p === first ? 'first' : ''}>
            <Body src={p.bodyUrl} height={p === first ? '34em' : '27em'} />
            <div className="deeds">
              {p.id === best && <BestPlayer />}
              <PlayerName player={p} center />
              <span className="row num">
                <span>
                  <b className="score">{p.kills}</b> {count(p.kills, 'kill', 'kills')}
                </span>
                <span>
                  <b className="score">{p.deaths}</b> {count(p.deaths, 'death', 'deaths')}
                </span>
              </span>
              {p.forfeited ? <span className="alarm">{t('Left the match')}</span> : <Moved move={result?.moves[p.id]} />}
            </div>
          </div>
        ))}
      </div>
      <aside>
        <Tally match={m} />
        {why && <p className="soft">{why}</p>}
        {move && <RankMove {...move} />}
        <Earned earned={result?.stars[myId] ?? []} />
        <div>
          <h2>{t('Opponents')}</h2>
          <div className="list">
            {teamOf(m, theirsOf(m))
              .sort((a, b) => b.kills - a.kills)
              .map((p) => (
                <div className="person" key={p.id}>
                  <Avatar src={p.avatarUrl} name={p.name} />
                  <span className="grow">
                    <PlayerName player={p} />
                    {p.forfeited && <span className="alarm">{t('Left the match')}</span>}
                  </span>
                  {p.id === best && <BestPlayer />}
                  <span className="soft num" aria-label={facts(count(p.kills, '{n} kill', '{n} kills'), count(p.deaths, '{n} death', '{n} deaths'))}>
                    <bdi>
                      {p.kills} / {p.deaths}
                    </bdi>
                  </span>
                </div>
              ))}
          </div>
        </div>
        <div className="row ways">
          {rematch && (
            <Action disabled={rematch.includes(myId)} onClick={() => void attempt(live.ask({ t: 'match.rematch' }))}>
              {t('Rematch')} <span className="num">{t('{n} of {all}', { n: rematch.length, all: m.players.length })}</span>
            </Action>
          )}
          {room && <Action onClick={() => void back()}>{t('Back to the private match')}</Action>}
          {!room && leader && !rematch && <Action onClick={() => void again()}>{t('Search again')}</Action>}
          {!room && leader && rematch && <Quiet onClick={() => void again()}>{t('Search again')}</Quiet>}
          <Quiet onClick={() => void close()}>{t('Close')}</Quiet>
          {!cancelled && <ShareMatch id={m.id} />}
          <Quiet bare onClick={() => setReporting(true)}>
            <Flag size="1.1rem" /> {t('Report')}
          </Quiet>
        </div>
        {rematch && !rematch.includes(myId) && rematch.length > 0 && <p className="soft">{t('They want to play again.')}</p>}
        {rematch?.includes(myId) && <p className="soft">{t('It starts when everybody wants one.')}</p>}
        {reporting && <ReportPlayer players={m.players.filter((p) => p.id !== myId)} matchId={m.id} onClose={() => setReporting(false)} />}
      </aside>
    </div>
  );
}

const BestPlayer = () => (
  <span className="tag">
    <Star fill="#000" /> {'MVP'}
  </span>
);

/** The rank a teammate holds after the match. */
function Moved({ move }: { move: { bars: number; to: Rank } | undefined }) {
  if (!move) return null;
  return (
    <span className="row soft" style={{ gap: '.5rem' }}>
      <RankIcon rank={move.to} size="2.8em" /> {rankText(move.to)}
    </span>
  );
}

/** Starts on the rank before the match, then moves to the new one. A new level gets the whole screen first. */
/** The Hard Stars of this Match, with what they were for. */
function Earned({ earned }: { earned: StarEarning[] }) {
  if (earned.length === 0) return null;
  return (
    <div>
      <h2 className="row between">
        {t('Hard Stars')} <StarAmount amount={earned.reduce((sum, { amount }) => sum + amount, 0)} plus />
      </h2>
      {earned.map(({ kind, amount }) => (
        <span key={kind} className="row between soft num">
          {t(STAR_KIND[kind])} <bdi>{gain(amount)}</bdi>
        </span>
      ))}
    </div>
  );
}

function RankMove({ bars, why, from, to }: { bars: number; why: BarsReason | null; from: Rank; to: Rank }) {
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
      <div className="row" style={{ gap: '1.2rem' }}>
        <span key={shown.label} className={moved && up ? 'land' : ''}>
          <RankIcon rank={shown} size="6.5rem" />
        </span>
        <div className="grow stack" style={{ gap: '.5rem' }}>
          <div className="row between">
            <strong style={{ fontSize: '1.6rem', lineHeight: 1.1 }}>{rankText(shown)}</strong>
            {to.placementsLeft === 0 && from.placementsLeft === 0 && (
              <span className="score" style={{ fontSize: '1.3rem' }}>
                {bars === 0 ? t('No bar lost') : barsText(bars)}
              </span>
            )}
          </div>
          <RankBars key={shown.label} rank={shown} className="tall" />
          {why && step === 'after' && <span>{t(BARS_WHY[why])}</span>}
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
        {first ? t('Your first rank') : rank.level === 'hardinet' ? t('You are one of the best ten') : t('You reached a new level')}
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
          // Nobody wins a Match that staff cancelled.
          else if (now.result && now.result.winner !== null) sound.lost();
        }
        const self = (m: typeof now) => m.players.find((p) => p.id === state.me?.id);
        if ((self(now)?.kills ?? 0) > (self(old)?.kills ?? 0)) sound.kill();
        if (now.phase === 'live' && old.phase === 'live' && self(old)?.alive && !self(now)?.alive) sound.death();
      }),
    [],
  );
}
