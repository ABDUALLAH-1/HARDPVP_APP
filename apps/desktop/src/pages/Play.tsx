import { MODES, ladderOf, teamSize, type MatchView, type Mode } from '@hardpvp/shared';
import { IconPlus, IconUserMinus, IconX } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { live } from '../net/live.ts';
import { attempt, go, openProfile, useApp } from '../state.ts';
import { Action, Avatar, Quiet, clockText, useNow } from '../ui/bits.tsx';
import { RankIcon } from '../ui/brand.tsx';

const KEY = 'search';
interface Choice {
  modes: Mode[];
  ranked: boolean;
}
function lastChoice(): Choice {
  try {
    return { modes: ['1v1'], ranked: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { modes: ['1v1'], ranked: true };
  }
}

export function Play() {
  const { queue, me, party, server, match } = useApp();
  const [choice, setChoice] = useState(lastChoice);
  const size = party?.members.length ?? 1;
  const leader = !party || party.leaderId === me?.id;
  const shown = queue ?? choice;
  const locked = queue !== null || !leader;

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(choice)), [choice]);

  const toggle = (mode: Mode) =>
    setChoice((c) => {
      const has = c.modes.includes(mode);
      const modes = has ? c.modes.filter((m) => m !== mode) : [...c.modes, mode];
      return { ...c, modes: modes.length > 0 ? modes : c.modes };
    });
  const fits = (mode: Mode) => teamSize(mode) >= size;
  const ready = choice.modes.filter(fits);

  if (match) return <MatchControls match={match} />;
  return (
    <div className="page" style={{ gridTemplateRows: 'auto auto 1fr auto' }}>
      <div className="row between">
        <h1>Play</h1>
        <div className="choice" role="group" aria-label="Kind of match">
          {([true, false] as const).map((ranked) => (
            <button
              type="button"
              className="shear"
              key={String(ranked)}
              aria-pressed={shown.ranked === ranked}
              disabled={locked}
              onClick={() => setChoice((c) => ({ ...c, ranked }))}
            >
              {ranked ? 'Ranked' : 'Unranked'}
            </button>
          ))}
        </div>
      </div>

      <div className="modes" role="group" aria-label="Modes">
        {MODES.map((mode) => (
          <button
            type="button"
            className="mode shear"
            key={mode}
            aria-pressed={shown.modes.includes(mode)}
            disabled={locked || !fits(mode)}
            onClick={() => toggle(mode)}
          >
            <span className="score">{mode}</span>
            {!fits(mode) ? (
              <span className="foot">Your party is too big</span>
            ) : (
              me?.card && (
                <span className="foot row">
                  <RankIcon rank={me.card.ranks[ladderOf(mode)]} size="3.8rem" />
                  {me.card.ranks[ladderOf(mode)].label}
                </span>
              )
            )}
          </button>
        ))}
      </div>

      <PartySlots />

      <div className="row between" style={{ gap: '2rem' }}>
        <p className="soft" style={{ maxWidth: '34rem' }}>
          {queue
            ? queue.holding
              ? 'Opponents are ready. Waiting for a free map.'
              : 'Best of 5. You can close this and keep playing while we search.'
            : server && !server.queueOpen
              ? 'Matchmaking is closed right now.'
              : choice.ranked
                ? 'We look for the closest rank first. Pick more than one mode to find a match sooner.'
                : 'Unranked matches count for your statistics but never move your rank.'}
        </p>
        {queue ? (
          <Searching since={queue.since} />
        ) : (
          <Action
            size="big"
            disabled={!leader || ready.length === 0 || server?.queueOpen === false}
            onClick={() => void attempt(live.ask({ t: 'queue.join', modes: ready, ranked: choice.ranked }))}
          >
            {leader ? 'Search' : 'Waiting for the leader'}
          </Action>
        )}
      </div>
    </div>
  );
}

/** During a match there is nothing to search for, only ways to fix or end it. */
function MatchControls({ match: m }: { match: MatchView }) {
  const myId = useApp((s) => s.me?.id) ?? '';
  const [sure, setSure] = useState(false);
  const asked = m.replayVotes.includes(myId);
  const them = m.yourTeam === 0 ? 1 : 0;
  return (
    <div className="page">
      <h1>
        {m.score[m.yourTeam]} to {m.score[them]} on {m.arena?.name ?? 'the next map'}
      </h1>
      <div className="stack" style={{ gap: '2rem', maxWidth: '38rem' }}>
        <section className="stack" style={{ justifyItems: 'start' }}>
          <h2>Something went wrong in this round</h2>
          <p className="soft">
            If someone is stuck or died without being counted, ask to play the round again. It restarts without a point when both sides agree.
          </p>
          <Quiet disabled={asked || m.phase !== 'live'} onClick={() => void attempt(live.ask({ t: 'match.replay' }))}>
            {asked ? 'Waiting for the other side' : 'Ask to play this round again'}
          </Quiet>
        </section>
        <section className="stack" style={{ justifyItems: 'start' }}>
          <h2>Give up</h2>
          <p className="soft">
            {m.mode === '1v1'
              ? 'Your opponent wins the match.'
              : 'You leave, your team plays on without you, and you cannot search for a while.'}
          </p>
          {sure ? (
            <div className="row">
              <Quiet
                danger
                onClick={() => {
                  useApp.setState({ menuOpen: false });
                  void attempt(live.ask({ t: 'match.forfeit' }));
                }}
              >
                Yes, give up
              </Quiet>
              <Quiet onClick={() => setSure(false)}>Keep playing</Quiet>
            </div>
          ) : (
            <Quiet danger onClick={() => setSure(true)}>
              Give up the match
            </Quiet>
          )}
        </section>
      </div>
    </div>
  );
}

function Searching({ since }: { since: number }) {
  const now = useNow(500);
  return (
    <div className="row" style={{ gap: '1.4rem' }}>
      <span className="score num" style={{ fontSize: '1.9rem' }} aria-live="off">
        {clockText(now - since)}
      </span>
      <Action size="big" onClick={() => void attempt(live.ask({ t: 'queue.leave' }))}>
        Stop searching
      </Action>
    </div>
  );
}

export function PartySlots() {
  const { party, me, friends } = useApp();
  const members = party?.members ?? (me?.card ? [{ ...me.card, presence: 'ingame' as const }] : []);
  const invited = party?.invited ?? [];
  const leader = !party || party.leaderId === me?.id;
  const free = Math.max(0, 3 - members.length - invited.length);
  const around = friends.friends.filter(
    (f) => f.presence !== 'offline' && ![...members, ...invited].some((m) => m.id === f.id),
  );
  const [picking, setPicking] = useState(false);

  return (
    <div style={{ alignSelf: 'start' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '.6rem' }}>
        {members.map((m) => (
          <div className="slot" key={m.id}>
            <Avatar src={m.avatarUrl} name={m.name} />
            <button type="button" className="grow" onClick={() => openProfile(m.id)}>
              <strong className="cut" style={{ display: 'block', lineHeight: 1.25 }}>
                {m.name}
              </strong>
              <span className="faint">{party ? (m.id === party.leaderId ? 'Party leader' : 'In your party') : 'On your own'}</span>
            </button>
            {party && (leader || m.id === me?.id) && (
              <Quiet
                bare
                aria-label={m.id === me?.id ? 'Leave the party' : `Remove ${m.name}`}
                onClick={() =>
                  void attempt(live.ask(m.id === me?.id ? { t: 'party.leave' } : { t: 'party.kick', playerId: m.id }))
                }
              >
                <IconUserMinus size="1.15rem" />
              </Quiet>
            )}
          </div>
        ))}
        {invited.map((m) => (
          <div className="slot" key={m.id} style={{ opacity: 0.65 }}>
            <Avatar src={m.avatarUrl} name={m.name} />
            <span className="grow">
              <strong className="cut" style={{ display: 'block', lineHeight: 1.25 }}>
                {m.name}
              </strong>
              <span className="faint">Invited</span>
            </span>
            {leader && (
              <Quiet bare aria-label={`Take back the invite to ${m.name}`} onClick={() => void attempt(live.ask({ t: 'party.kick', playerId: m.id }))}>
                <IconX size="1.15rem" />
              </Quiet>
            )}
          </div>
        ))}
        {Array.from({ length: free }, (_, i) => (
          <button type="button" className="slot open" key={i} aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
            <IconPlus size="1.3rem" /> Invite a friend
          </button>
        ))}
      </div>
      {picking && free > 0 && (
        <div className="row" style={{ flexWrap: 'wrap', gap: '.5rem', marginTop: '.75rem' }}>
          {around.length === 0 && (
            <>
              <span className="soft">None of your friends are online.</span>
              <button type="button" className="link" onClick={() => go('friends')}>
                Find players
              </button>
            </>
          )}
          {around.map((f) => (
            <Quiet
              key={f.id}
              onClick={() => {
                setPicking(false);
                void attempt(live.ask({ t: 'party.invite', playerId: f.id }), `Invited ${f.name}`);
              }}
            >
              <Avatar src={f.avatarUrl} name={f.name} size="1.5rem" /> {f.name}
            </Quiet>
          ))}
        </div>
      )}
    </div>
  );
}
