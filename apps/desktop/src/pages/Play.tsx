import { MODES, teamSize, type Ladder, type MatchView, type Mode, type PlayerCard } from '@hardpvp/shared';
import { Modal } from '@mantine/core';
import { IconCrown, IconPlus, IconX } from '@tabler/icons-react';
import { useEffect, useState, type ReactNode } from 'react';
import { live } from '../net/live.ts';
import { attempt, go, openProfile, useApp } from '../state.ts';
import { Action, Avatar, Body, Empty, Person, PlayerName, Presence, Quiet, clockText, useNow } from '../ui/bits.tsx';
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
      const next = ready.includes(mode) ? ready.filter((m) => m !== mode) : [...ready, mode];
      return { ...c, modes: next.length > 0 ? next : c.modes };
    });
  const fits = (mode: Mode) => teamSize(mode) >= size;
  const chosen = choice.modes.filter(fits);
  // A party that has outgrown every chosen mode plays the smallest one that holds it.
  const ready = chosen.length > 0 ? chosen : MODES.filter(fits).slice(0, 1);
  const modes = queue?.modes ?? ready;

  if (match) return <MatchControls match={match} />;
  const ladder = modes.every((m) => m === '1v1') ? 'solo' : 'team';
  return (
    <div className="play">
      <Lanes ladder={ladder} locked={queue !== null}>
        {/* Only the leader's choice counts, and nobody else is told what it is before the search. */}
        {queue ? <Searching since={queue.since} /> : leader && `${modes.join(' or ')} ${shown.ranked ? 'ranked' : 'unranked'}`}
      </Lanes>
      <div className="controls" data-panel>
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
        <div className="modes" role="group" aria-label="Modes">
          {MODES.map((mode) => (
            <button
              type="button"
              className="shear score"
              key={mode}
              aria-pressed={modes.includes(mode)}
              disabled={locked || !fits(mode)}
              title={fits(mode) ? undefined : 'Your party is too big'}
              onClick={() => toggle(mode)}
            >
              {mode}
            </button>
          ))}
        </div>
        <p className="soft grow">
          {queue
            ? queue.holding
              ? 'Opponents are ready. Waiting for a free map.'
              : 'You can close this and keep playing while we search.'
            : server && !server.queueOpen
              ? 'Matchmaking is closed right now.'
              : choice.ranked
                ? 'Best of 5. Pick more than one mode to find a match sooner.'
                : 'Best of 5. Counts for your statistics, never for your rank.'}
        </p>
        {queue ? (
          <Action size="big" className="stop" onClick={() => void attempt(live.ask({ t: 'queue.leave' }))}>
            Stop searching
          </Action>
        ) : (
          <Action
            size="big"
            disabled={!leader || server?.queueOpen === false}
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
    <>
      Searching <span className="score num">{clockText(now - since)}</span>
    </>
  );
}

/** The party, with you in the middle. `children` is what you are about to play. */
function Lanes({ ladder, locked, children }: { ladder: Ladder; locked: boolean; children: ReactNode }) {
  const { party, me } = useApp();
  const [picking, setPicking] = useState(false);
  const own = party?.members.find((m) => m.id === me?.id) ?? me?.card;
  if (!own) return null;
  const leader = !party || party.leaderId === me?.id;
  const others = [
    ...(party?.members ?? []).filter((m) => m.id !== own.id).map((player) => ({ player, invited: false })),
    ...(party?.invited ?? []).map((player) => ({ player, invited: true })),
  ];
  const crown = (p: PlayerCard) =>
    party?.leaderId === p.id && <IconCrown size="1.15em" color="var(--ice)" aria-label="Party leader" />;
  const remove = (p: PlayerCard) => void attempt(live.ask({ t: 'party.kick', playerId: p.id }));

  const beside = (seat: { player: PlayerCard; invited: boolean } | undefined, key: string) =>
    seat ? (
      <Lane key={key} player={seat.player} ladder={ladder} mark={crown(seat.player)} invited={seat.invited}>
        {leader && !locked && (
          <Quiet
            bare
            aria-label={seat.invited ? `Take back the invite to ${seat.player.name}` : `Remove ${seat.player.name}`}
            onClick={() => remove(seat.player)}
          >
            <IconX size="1.2em" />
          </Quiet>
        )}
      </Lane>
    ) : (
      <div className="lane free" key={key}>
        <button type="button" className="pane" disabled={locked} onClick={() => setPicking(true)}>
          <IconPlus size="2.6em" stroke={1.6} />
          Invite a friend
        </button>
      </div>
    );

  return (
    <div className="lanes" data-panel>
      {beside(others[0], 'left')}
      <Lane player={own} ladder={ladder} mark={crown(own)} mine tag={children}>
        {party && !locked && (
          <Quiet onClick={() => void attempt(live.ask({ t: 'party.leave' }))}>
            Leave party
          </Quiet>
        )}
      </Lane>
      {beside(others[1], 'right')}
      <InviteFriend opened={picking} onClose={() => setPicking(false)} taken={[own.id, ...others.map((o) => o.player.id)]} />
    </div>
  );
}

function Lane(props: {
  player: PlayerCard;
  ladder: Ladder;
  mark: ReactNode;
  mine?: boolean;
  invited?: boolean;
  tag?: ReactNode;
  children?: ReactNode;
}) {
  const { player: p, ladder, mark, mine, invited, tag, children } = props;
  const rank = p.ranks[ladder];
  return (
    <div className={`lane ${mine ? 'mine' : ''} ${invited ? 'invited' : ''}`}>
      <span className="pane" />
      <Body src={p.bodyUrl} height={mine ? '31em' : '26em'} />
      {tag && <span className="tag num">{tag}</span>}
      {invited && <span className="tag">Invited</span>}
      <div className="plaque">
        <button type="button" onClick={() => openProfile(p.id)} aria-label={`Open ${p.name}'s profile`}>
          <Avatar src={p.avatarUrl} name={p.name} size="3em" />
          <PlayerName player={p} mark={mark} />
        </button>
        <span className="rank" title={rank.label}>
          <RankIcon rank={rank} size="6.6em" />
          {rank.label}
        </span>
      </div>
      <span className="out">{children}</span>
    </div>
  );
}

function InviteFriend({ opened, onClose, taken }: { opened: boolean; onClose: () => void; taken: string[] }) {
  const friends = useApp((s) => s.friends.friends);
  const around = friends.filter((f) => f.presence !== 'offline' && !taken.includes(f.id));
  return (
    <Modal opened={opened} onClose={onClose} title="Invite a friend">
      {around.length === 0 ? (
        <Empty title="None of your friends are online">
          <Quiet
            onClick={() => {
              onClose();
              go('friends');
            }}
          >
            Find players
          </Quiet>
        </Empty>
      ) : (
        <div className="list">
          {around.map((f) => (
            <Person
              key={f.id}
              player={f}
              detail={<Presence state={f.presence} />}
              end={
                <Quiet
                  onClick={() => {
                    onClose();
                    void attempt(live.ask({ t: 'party.invite', playerId: f.id }), `Invited ${f.name}`);
                  }}
                >
                  Invite
                </Quiet>
              }
            />
          ))}
        </div>
      )}
    </Modal>
  );
}
