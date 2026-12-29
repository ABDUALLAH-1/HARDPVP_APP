import { MODES, otherTeam, teamSize, type PrivateMatchView, type TeamIndex } from '@hardpvp/shared';
import { Action, Copy, Dialog, NumberBox, Person, Presence, Quiet, TextBox, clockText, count, facts, t } from '@hardpvp/ui';
import { Crown, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { live } from '../net/live.ts';
import { attempt, openProfile, useApp } from '../state.ts';
import { InviteFriend } from './InviteFriend.tsx';
import { useNow } from './clock.ts';

type Ask = Parameters<typeof live.ask>[0];
const ask = (message: Ask) => void attempt(live.ask(message));

/** Makes a Private Match, or joins one with its code. */
export function PrivateButton({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const join = () => void attempt(live.ask({ t: 'private.join', code }));
  return (
    <>
      <Quiet disabled={disabled} onClick={() => setOpen(true)}>
        {t('Private match')}
      </Quiet>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('Private match')}>
        <div className="stack" style={{ gap: '1.5rem' }}>
          <p className="soft">{t('Play with the people you choose. Everybody picks a team, and you pick the map and run the rounds. It counts for no rank.')}</p>
          <Action onClick={() => ask({ t: 'private.open', mode: '1v1' })}>{t('Create a private match')}</Action>
          <form
            className="row"
            style={{ alignItems: 'end' }}
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) join();
            }}
          >
            <TextBox className="grow" label={t('Or join with a code')} value={code} onChange={(next) => setCode(next.toUpperCase())} maxLength={12} autoComplete="off" spellCheck={false} dir="ltr" />
            <Quiet disabled={!code.trim()} onClick={join}>
              {t('Join')}
            </Quiet>
          </form>
        </div>
      </Dialog>
    </>
  );
}

/** Private Matches somebody asked you into. */
export function PrivateInvites() {
  const invites = useApp((s) => s.privateInvites);
  if (invites.length === 0) return null;
  return (
    <div>
      <h2>{t('Private match invites')}</h2>
      <div className="list challenges">
        {invites.map(({ code, from, mode }) => (
          <Person
            key={code}
            player={from}
            onOpen={() => openProfile(from.id)}
            detail={<span className="soft">{t('Invites you to a private {mode}', { mode })}</span>}
            end={
              <span className="row" style={{ gap: '.35rem' }}>
                <Quiet onClick={() => void attempt(live.ask({ t: 'private.join', code }), t('You joined the private match'))}>{t('Join')}</Quiet>
                <Quiet bare onClick={() => ask({ t: 'private.decline', code })}>
                  {t('Decline')}
                </Quiet>
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}

/** What the host can do with the running Match. `yours` is null for a host who does not play. */
export function HostControls({ phase, pausedUntil, yours }: { phase: string; pausedUntil: number | null; yours: TeamIndex | null }) {
  const now = useNow(500);
  const [ending, setEnding] = useState(false);
  const run = (what: Extract<Ask, { t: 'private.run' }>['what']) => ask({ t: 'private.run', what });
  const fighting = phase === 'live';
  const names: [string, string] = yours === null ? [t('Team {n}', { n: 1 }), t('Team {n}', { n: 2 })] : yours === 0 ? [t('Your team'), t('Opponents')] : [t('Opponents'), t('Your team')];
  const order: TeamIndex[] = yours === null ? [0, 1] : [yours, otherTeam(yours)];
  return (
    <section className="stack" style={{ justifyItems: 'start' }}>
      <h2>{t('You run this match')}</h2>
      <p className="soft num">
        {pausedUntil === null
          ? t('A pause starts after the round that is being fought.')
          : fighting
            ? t('The match pauses after this round.')
            : t('Paused. It goes on by itself in {time}.', { time: clockText(Math.max(0, pausedUntil - now)) })}
      </p>
      <div className="row wrap">
        {pausedUntil === null ? (
          <Quiet disabled={phase === 'accept' || phase === 'vote'} onClick={() => run('pause')}>
            {t('Pause')}
          </Quiet>
        ) : (
          <Action size="small" onClick={() => run('resume')}>
            {t('Go on')}
          </Action>
        )}
        <Quiet disabled={!fighting} onClick={() => run('replay')}>
          {t('Play this round again')}
        </Quiet>
        {order.map((team) => (
          <Quiet key={team} disabled={!fighting} onClick={() => run(team === 0 ? 'team1' : 'team2')}>
            {t('Round to: {team}', { team: names[team] })}
          </Quiet>
        ))}
        {ending ? (
          <>
            <Quiet danger onClick={() => run('end')}>
              {t('Yes, end it')}
            </Quiet>
            <Quiet bare onClick={() => setEnding(false)}>
              {t('Keep playing')}
            </Quiet>
          </>
        ) : (
          <Quiet danger onClick={() => setEnding(true)}>
            {t('End the match')}
          </Quiet>
        )}
      </div>
    </section>
  );
}

/** Where everybody picks a Team, and the host picks the rest and starts. */
export function PrivateRoom({ room }: { room: PrivateMatchView }) {
  const myId = useApp((s) => s.me?.id) ?? '';
  const [inviting, setInviting] = useState(false);
  const host = room.hostId === myId;
  const mine = room.members.find((m) => m.id === myId)?.team ?? null;
  const size = teamSize(room.mode);
  const { running } = room;
  const map = room.arenas.find((a) => a.id === room.arenaId);
  const ready = ([0, 1] as const).every((team) => room.members.some((m) => m.team === team));

  const people = (team: TeamIndex | null) =>
    room.members
      .filter((m) => m.team === team)
      .map((m) => (
        <Person
          key={m.id}
          player={m}
          onOpen={() => openProfile(m.id)}
          detail={
            <span className="row" style={{ gap: '.4rem' }}>
              {m.id === room.hostId && <Crown size="1em" color="var(--ice)" aria-label={t('Host')} />}
              <Presence state={m.presence} />
            </span>
          }
          end={
            host &&
            m.id !== myId && (
              <Quiet bare aria-label={t('Remove {name}', { name: m.name })} onClick={() => ask({ t: 'private.kick', playerId: m.id })}>
                <X size="1.1em" />
              </Quiet>
            )
          }
        />
      ));
  const side = (team: TeamIndex) => {
    const taken = room.members.filter((m) => m.team === team).length;
    return (
      <section>
        <div className="row between">
          <h2>
            {t('Team {n}', { n: team + 1 })} <span className="soft num">{t('{n} of {all}', { n: taken, all: size })}</span>
          </h2>
          {mine === team ? (
            <Quiet onClick={() => ask({ t: 'private.team', team: null })}>{t('Leave team')}</Quiet>
          ) : (
            <Quiet disabled={taken >= size} onClick={() => ask({ t: 'private.team', team })}>
              {t('Join team')}
            </Quiet>
          )}
        </div>
        <div className="list">{people(team)}</div>
        {taken === 0 && <p className="faint">{t('Nobody yet')}</p>}
      </section>
    );
  };

  return (
    <div className="page">
      <div className="row between wrap">
        <h1>{t('Private match')}</h1>
        <div className="row">
          <Copy label={t('Code')} value={room.code} />
          <Quiet onClick={() => setInviting(true)}>
            <UserPlus size="1.1rem" /> {t('Invite')}
          </Quiet>
          <Quiet danger onClick={() => ask({ t: 'private.leave' })}>
            {t('Leave')}
          </Quiet>
        </div>
      </div>
      <div className="scroll stack room">
        {running && (
          <div className="stack">
            <p className="num">
              {facts(t('The match is running'), running.round > 0 && t('Round {n}', { n: running.round }))}{' '}
              <bdi className="score">
                {running.score[0]}:{running.score[1]}
              </bdi>
            </p>
            {host && <HostControls phase={running.phase} pausedUntil={running.pausedUntil} yours={mine} />}
          </div>
        )}
        <div className="sides">
          {side(0)}
          {side(1)}
        </div>
        <section>
          <h2>{t('Map')}</h2>
          {room.arenas.length === 0 && <p className="soft">{t('There is no map ready for this mode yet.')}</p>}
          <div className="map-picks" role="group" aria-label={t('Map')}>
            {room.arenas.map((a) => (
              <button
                type="button"
                key={a.id}
                className="map-pick"
                style={a.imageUrl ? { backgroundImage: `url("${a.imageUrl}")` } : {}}
                aria-pressed={a.id === room.arenaId}
                disabled={!host}
                onClick={() => ask({ t: 'private.set', arenaId: a.id })}
              >
                <span className="cut">{a.name}</span>
              </button>
            ))}
          </div>
        </section>
        {(room.members.some((m) => m.team === null) || room.invited.length > 0) && (
          <section>
            <h2>{t('Without a team')}</h2>
            <div className="list">
              {people(null)}
              {room.invited.map((p) => (
                <Person
                  key={p.id}
                  player={p}
                  detail={<span className="faint">{t('Invited')}</span>}
                  end={
                    host && (
                      <Quiet bare aria-label={t('Take back the invite to {name}', { name: p.name })} onClick={() => ask({ t: 'private.kick', playerId: p.id })}>
                        <X size="1.1em" />
                      </Quiet>
                    )
                  }
                />
              ))}
            </div>
          </section>
        )}
      </div>
      <div className="row between wrap">
        {host ? (
          <div className="row" style={{ gap: '1.5rem' }}>
            <div className="modes" role="group" aria-label={t('Modes')}>
              {MODES.map((mode) => (
                <button type="button" className="shear score" key={mode} aria-pressed={mode === room.mode} onClick={() => ask({ t: 'private.set', mode })}>
                  {mode}
                </button>
              ))}
            </div>
            <div className="row">
              <span className="soft">{t('Rounds to win')}</span>
              <NumberBox name={t('Rounds to win')} min={1} max={room.maxRounds} value={room.roundsToWin} onChange={(roundsToWin) => ask({ t: 'private.set', roundsToWin })} style={{ width: '8rem' }} />
            </div>
          </div>
        ) : (
          <p className="soft num">{facts(room.mode, map?.name, count(room.roundsToWin, 'First to {n} round', 'First to {n} rounds'))}</p>
        )}
        {!running &&
          (host ? (
            <Action size="big" disabled={room.starting || !ready || !map} onClick={() => ask({ t: 'private.start' })}>
              {room.starting ? t('Waiting for the map') : ready ? t('Start the match') : t('Both teams need a player')}
            </Action>
          ) : (
            <span className="soft">{room.starting ? t('Waiting for the map') : t('The host starts the match.')}</span>
          ))}
      </div>
      <InviteFriend into="private" opened={inviting} onClose={() => setInviting(false)} taken={[...room.members, ...room.invited].map((p) => p.id)} />
    </div>
  );
}
