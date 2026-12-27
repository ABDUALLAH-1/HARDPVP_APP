import { MODES, teamSize, type Ladder, type MatchView, type Mode, type PlayerCard } from '@hardpvp/shared';
import { Action, Avatar, Body, Dialog, Empty, Person, PlayerName, Presence, Quiet, clockText, count, facts, rankText, t } from '@hardpvp/ui';
import { Crown, Plus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { FightRules } from './FightRules.tsx';
import { live } from '../net/live.ts';
import { attempt, go, openProfile, useApp } from '../state.ts';
import { Challenges } from '../ui/Challenges.tsx';
import { RankIcon } from '../ui/ranks.tsx';
import { useNow } from '../ui/clock.ts';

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
  if (me?.rulesDue && !queue) {
    return (
      <div className="tablet" data-panel>
        <FightRules />
      </div>
    );
  }
  /** How many we have to find for them, in the largest Mode they picked. */
  const missing = Math.max(...modes.map(teamSize)) - size;
  const searching = (mode: Mode) => server?.searching?.find((s) => s.mode === mode && s.ranked === shown.ranked)?.players ?? 0;
  const ladder = modes.every((m) => m === '1v1') ? 'solo' : 'team';
  return (
    <div className="play">
      <Lanes ladder={ladder} locked={queue !== null} missing={missing}>
        {/* Only the leader's choice counts, and nobody else is told what it is before the search. */}
        {queue ? <Searching since={queue.since} /> : leader && facts(modes.join(' / '), shown.ranked ? t('Ranked') : t('Unranked'))}
      </Lanes>
      <div className="asks" data-panel>
        <Challenges />
      </div>
      <div className="controls" data-panel>
        <div className="choice" role="group" aria-label={t('Kind of match')}>
          {([true, false] as const).map((ranked) => (
            <button
              type="button"
              className="shear"
              key={String(ranked)}
              aria-pressed={shown.ranked === ranked}
              disabled={locked}
              onClick={() => setChoice((c) => ({ ...c, ranked }))}
            >
              {ranked ? t('Ranked') : t('Unranked')}
            </button>
          ))}
        </div>
        <div className="modes" role="group" aria-label={t('Modes')}>
          {MODES.map((mode) => (
            <button
              type="button"
              className="shear score"
              key={mode}
              aria-pressed={modes.includes(mode)}
              disabled={locked || !fits(mode)}
              title={fits(mode) ? undefined : t('Your party is too big')}
              onClick={() => toggle(mode)}
            >
              {mode}
              {searching(mode) > 0 && <small className="num">{count(searching(mode), '{n} searching', '{n} searching now')}</small>}
            </button>
          ))}
        </div>
        <p className="soft grow">
          {queue
            ? queue.holding
              ? t('Opponents are ready. Waiting for a free map.')
              : t('You can close this and keep playing while we search.')
            : server && !server.queueOpen
              ? t('Matchmaking is closed right now.')
              : missing > 0 && leader
                ? count(missing, 'We find you a teammate, or you invite a friend.', 'We find you {n} teammates, or you invite friends.')
                : choice.ranked
                  ? t('Best of 5. Pick more than one mode to find a match sooner.')
                  : t('Best of 5. Counts for your statistics, never for your rank.')}
        </p>
        {queue ? (
          <Action size="big" className="stop" onClick={() => void attempt(live.ask({ t: 'queue.leave' }))}>
            {t('Stop searching')}
          </Action>
        ) : (
          <Action
            size="big"
            disabled={!leader || server?.queueOpen === false}
            onClick={() => void attempt(live.ask({ t: 'queue.join', modes: ready, ranked: choice.ranked }))}
          >
            {leader ? t('Search') : t('Waiting for the leader')}
          </Action>
        )}
      </div>
    </div>
  );
}

/** During a match there is nothing to search for, only ways to fix or end it. */
function MatchControls({ match }: { match: MatchView }) {
  return match.practice ? <PracticeControls match={match} /> : <MatchWays match={match} />;
}

function PracticeControls({ match: m }: { match: MatchView }) {
  return (
    <div className="page">
      <h1>{m.arena ? t('Practice on {map}', { map: m.arena.name }) : t('Practice')}</h1>
      <div className="stack" style={{ justifyItems: 'start', maxWidth: '38rem' }}>
        <p className="soft">{t('Nothing counts here, and either of you can end it. It also ends by itself when another match needs the map.')}</p>
        <Quiet
          onClick={() => {
            useApp.setState({ open: null });
            void attempt(live.ask({ t: 'match.forfeit' }));
          }}
        >
          {t('End practice')}
        </Quiet>
      </div>
    </div>
  );
}

function MatchWays({ match: m }: { match: MatchView }) {
  const myId = useApp((s) => s.me?.id) ?? '';
  const [sure, setSure] = useState(false);
  const asked = m.replayVotes.includes(myId);
  const them = m.yourTeam === 0 ? 1 : 0;
  return (
    <div className="page">
      <h1>
        {m.arena
          ? t('{won} to {lost} on {map}', { won: m.score[m.yourTeam], lost: m.score[them], map: m.arena.name })
          : t('{won} to {lost}, the next map is being chosen', { won: m.score[m.yourTeam], lost: m.score[them] })}
      </h1>
      <div className="stack" style={{ gap: '2rem', maxWidth: '38rem' }}>
        <section className="stack" style={{ justifyItems: 'start' }}>
          <h2>{t('Something went wrong in this round')}</h2>
          <p className="soft">
            {t('If someone is stuck or died without being counted, ask to play the round again. It restarts without a point when both sides agree.')}
          </p>
          <Quiet disabled={asked || m.phase !== 'live'} onClick={() => void attempt(live.ask({ t: 'match.replay' }))}>
            {asked ? t('Waiting for the other side') : t('Ask to play this round again')}
          </Quiet>
        </section>
        <section className="stack" style={{ justifyItems: 'start' }}>
          <h2>{t('Give up')}</h2>
          <p className="soft">
            {m.mode === '1v1'
              ? t('Your opponent wins the match.')
              : t('You leave, your team plays on without you, and you cannot search for a while.')}
          </p>
          {sure ? (
            <div className="row">
              <Quiet
                danger
                onClick={() => {
                  useApp.setState({ open: null });
                  void attempt(live.ask({ t: 'match.forfeit' }));
                }}
              >
                {t('Yes, give up')}
              </Quiet>
              <Quiet onClick={() => setSure(false)}>{t('Keep playing')}</Quiet>
            </div>
          ) : (
            <Quiet danger onClick={() => setSure(true)}>
              {t('Give up the match')}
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
      {t('Searching')} <span className="score num">{clockText(now - since)}</span>
    </>
  );
}

/** The party, with you in the middle. `children` is what you are about to play. */
function Lanes({ ladder, locked, missing, children }: { ladder: Ladder; locked: boolean; missing: number; children: ReactNode }) {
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
    party?.leaderId === p.id && <Crown size="1.15em" color="var(--ice)" aria-label={t('Party leader')} />;
  const remove = (p: PlayerCard) => void attempt(live.ask({ t: 'party.kick', playerId: p.id }));

  const beside = (at: number, key: string) => {
    const seat = others[at];
    // The seats after the party are the ones we fill.
    const filled = at - others.length < missing;
    return seat ? (
      <Lane key={key} player={seat.player} ladder={ladder} mark={crown(seat.player)} invited={seat.invited}>
        {leader && !locked && (
          <Quiet
            bare
            aria-label={seat.invited ? t('Take back the invite to {name}', { name: seat.player.name }) : t('Remove {name}', { name: seat.player.name })}
            onClick={() => remove(seat.player)}
          >
            <X size="1.2em" />
          </Quiet>
        )}
      </Lane>
    ) : (
      <div className="lane free" key={key}>
        <button type="button" className="pane" disabled={locked} onClick={() => setPicking(true)}>
          <Plus size="2.6em" strokeWidth={1.6} />
          {t('Invite a friend')}
          {filled && <small>{t('or we find you a teammate')}</small>}
        </button>
      </div>
    );
  };

  return (
    <div className="lanes" data-panel>
      {beside(0, 'left')}
      <Lane player={own} ladder={ladder} mark={crown(own)} mine tag={children}>
        {party && !locked && (
          <Quiet onClick={() => void attempt(live.ask({ t: 'party.leave' }))}>
            {t('Leave party')}
          </Quiet>
        )}
      </Lane>
      {beside(1, 'right')}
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
      {invited && <span className="tag">{t('Invited')}</span>}
      <div className="plaque">
        <button type="button" onClick={() => openProfile(p.id)} aria-label={t('Open {name}', { name: p.name })}>
          <Avatar src={p.avatarUrl} name={p.name} size="3em" />
          <PlayerName player={p} mark={mark} />
        </button>
        <span className="rank" title={rankText(rank)}>
          <RankIcon rank={rank} size="6.6em" />
          {rankText(rank)}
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
    <Dialog open={opened} onClose={onClose} title={t('Invite a friend')}>
      {around.length === 0 ? (
        <Empty title={t('None of your friends are online')}>
          <Quiet
            onClick={() => {
              onClose();
              go('friends');
            }}
          >
            {t('Find players')}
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
                    void attempt(live.ask({ t: 'party.invite', playerId: f.id }), t('Invited {name}', { name: f.name }));
                  }}
                >
                  {t('Invite')}
                </Quiet>
              }
            />
          ))}
        </div>
      )}
    </Dialog>
  );
}
