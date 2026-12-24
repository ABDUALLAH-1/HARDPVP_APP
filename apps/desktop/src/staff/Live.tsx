import type { AdminCommandRow, MatchView } from '@hardpvp/shared';
import { TextInput } from '@mantine/core';
import { useState } from 'react';
import { Quiet, ago } from '../ui/bits.tsx';
import type { StaffProps } from './Staff.tsx';

const PHASE: Record<MatchView['phase'], string> = {
  accept: 'Waiting for players to accept',
  vote: 'Picking a map',
  transition: 'Starting the round',
  waiting: 'Waiting for a player to return',
  live: 'Fighting',
  finished: 'Finished',
  cancelled: 'Cancelled',
};
const STATE: Record<AdminCommandRow['state'], string> = {
  waiting: 'Waiting',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Failed',
  dropped: 'Not needed',
};

export function Live({ data, can, act }: StaffProps) {
  const { api, commands, matches, queues, alerts, status, settings } = data;
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <dl className="figures num" style={{ margin: 0, gridTemplateColumns: 'repeat(5, auto)' }}>
        {(
          [
            ['In the server', `${status.players} / ${status.maxPlayers}`],
            ['Apps connected', status.appPlayers],
            ['Searching', status.queued],
            ['Matches', `${status.liveMatches} / ${settings.maxMatches}`],
            ['Commands last minute', commands.perMinute],
          ] as const
        ).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={api.healthy ? 'soft num' : 'alarm num'}>
        {api.healthy
          ? `ER:LC answers, asked every ${(api.pollMs / 1000).toFixed(1)} s${api.remaining === null ? '' : `, ${api.remaining} of ${api.limit} requests left`}.`
          : `ER:LC does not answer. ${api.lastError ?? ''}`}
      </p>

      {alerts.length > 0 && (
        <section>
          <h2>Needs attention</h2>
          <div className="list">
            {alerts.slice(0, 6).map((a) => (
              <div className="row between" key={a.id} style={{ padding: '.5rem 0' }}>
                <span>{a.text}</span>
                <span className="faint">{ago(a.at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>Matches</h2>
        {matches.length === 0 && (
          <p className="soft">
            No match is running.{queues.length > 0 && ` Searching: ${queues.map((q) => `${q.players} in ${q.mode} ${q.ranked ? 'ranked' : 'unranked'}`).join(', ')}.`}
          </p>
        )}
        <div className="list">{matches.map((m) => <MatchRow key={m.id} match={m} can={can} act={act} />)}</div>
      </section>

      <div className="staff">
        <section className="stack">
          <h2>Commands</h2>
          <div className="list" style={{ maxHeight: '15rem', overflowY: 'auto' }}>
            {commands.recent.length === 0 && <p className="soft">Nothing has been sent yet.</p>}
            {commands.recent.map((c) => (
              <div className="row between" key={c.id} style={{ padding: '.35rem 0' }} title={c.detail}>
                <span className="grow">
                  <span className="cut" style={{ display: 'block', userSelect: 'text' }}>
                    {c.command}
                  </span>
                  <span className="faint cut" style={{ display: 'block', fontSize: '.88rem', lineHeight: 1.3 }}>
                    {c.label}
                  </span>
                </span>
                <span className={c.state === 'failed' ? 'alarm' : 'soft'}>{STATE[c.state]}</span>
              </div>
            ))}
          </div>
        </section>
        {can('admin') && (
          <section className="stack">
            <h2>Send</h2>
            <Sender label="Message to everyone with the app" button="Send" onSend={(text) => act('announce', { text, inGame: false }, 'Sent')} />
            <Sender label="Message in the game" button="Send" onSend={(text) => act('announce', { text, inGame: true }, 'Waiting in line')} />
            <Sender label="ER:LC command" placeholder=":h Welcome to HARDPVP" button="Run" onSend={(command) => act('command', { command }, 'Waiting in line')} />
          </section>
        )}
      </div>
    </div>
  );
}

function MatchRow({ match: m, can, act }: { match: MatchView } & Pick<StaffProps, 'can' | 'act'>) {
  const names = (team: 0 | 1) => m.players.filter((p) => p.team === team).map((p) => p.name).join(', ');
  const matchId = m.id;
  return (
    <div style={{ padding: '.7rem 0' }}>
      <div className="row" style={{ gap: '1rem' }}>
        <span className="score" style={{ fontSize: '1.4rem' }}>
          {m.score[0]}:{m.score[1]}
        </span>
        <span className="grow">
          <strong>{names(0)}</strong> <span className="soft">vs</span> <strong>{names(1)}</strong>
          <span className="soft" style={{ display: 'block' }}>
            {m.mode} {m.ranked ? 'ranked' : 'unranked'}
            {m.arena && ` on ${m.arena.name}`}, round {m.round}. {PHASE[m.phase]}.
          </span>
        </span>
        {can('moderator') && (
          <span className="row" style={{ gap: '.35rem', flexWrap: 'wrap', justifyContent: 'end' }}>
            {m.phase === 'live' && <Quiet onClick={() => void act('replayRound', { matchId }, 'Round restarted')}>Replay round</Quiet>}
            {m.phase === 'live' && can('admin') && (
              <>
                <Quiet onClick={() => void act('awardRound', { matchId, team: 0 })}>Point left</Quiet>
                <Quiet onClick={() => void act('awardRound', { matchId, team: 1 })}>Point right</Quiet>
              </>
            )}
            <Quiet danger onClick={() => void act('voidMatch', { matchId }, 'Match cancelled')}>
              Cancel match
            </Quiet>
          </span>
        )}
      </div>
    </div>
  );
}

function Sender({ label, button, placeholder, onSend }: { label: string; button: string; placeholder?: string; onSend: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  return (
    <form
      className="row"
      style={{ alignItems: 'end' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void onSend(text.trim()).then((ok) => ok && setText(''));
      }}
    >
      <TextInput className="grow" size="sm" label={label} placeholder={placeholder ?? ''} value={text} maxLength={160} onChange={(e) => setText(e.currentTarget.value)} />
      <Quiet type="submit">{button}</Quiet>
    </form>
  );
}
