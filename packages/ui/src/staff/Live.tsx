import type { AdminCommandRow, MatchView } from '@hardpvp/shared';
import { useState } from 'react';
import { Quiet, ago } from '../bits.tsx';
import { TextBox } from '../controls.tsx';
import { facts, listText, mark, t } from '../texts.ts';
import { useStaff } from './host.ts';

const PHASE: Record<MatchView['phase'], string> = {
  accept: mark('Waiting for players to accept'),
  vote: mark('Picking a map'),
  transition: mark('Starting the round'),
  waiting: mark('Waiting for a player to return'),
  live: mark('Fighting'),
  finished: mark('Finished'),
  cancelled: mark('Cancelled'),
};
const STATE: Record<AdminCommandRow['state'], string> = {
  waiting: mark('Waiting'),
  sending: mark('Sending'),
  sent: mark('Sent'),
  failed: mark('Failed'),
  dropped: mark('Not needed'),
};

/** For example "1v1 ranked". */
export const modeText = ({ mode, ranked, friendly = false }: { mode: string; ranked: boolean; friendly?: boolean }): string =>
  friendly ? t('{mode} between friends', { mode }) : ranked ? t('{mode} ranked', { mode }) : t('{mode} unranked', { mode });

export function Live() {
  const { data, can, act } = useStaff();
  const { api, commands, matches, queues, alerts, calls, status, settings } = data;
  const seconds = (api.pollMs / 1000).toFixed(1);
  return (
    <div className="stack" style={{ gap: '1.8rem' }}>
      <dl className="figures num" style={{ margin: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, auto))' }}>
        {(
          [
            [t('In the server'), `${status.players} / ${status.maxPlayers}`],
            [t('Apps connected'), status.appPlayers],
            [t('Searching'), status.queued],
            [t('Matches'), `${status.liveMatches} / ${settings.maxMatches}`],
            [t('Commands last minute'), commands.perMinute],
          ] as const
        ).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className={api.healthy ? 'soft num' : 'alarm num'}>
        {!api.healthy && `${t('ER:LC does not answer.')} ${api.lastError ?? ''}`}
        {api.healthy && api.remaining === null && t('ER:LC answers, asked every {seconds} s.', { seconds })}
        {api.healthy &&
          api.remaining !== null &&
          t('ER:LC answers, asked every {seconds} s, {left} of {limit} requests left.', { seconds, left: api.remaining, limit: api.limit ?? '?' })}
      </p>

      {calls.length > 0 && <Calls />}

      {alerts.length > 0 && (
        <section>
          <h2>{t('Needs attention')}</h2>
          <div className="list">
            {alerts.slice(0, 6).map((a) => (
              <div className="row between" key={a.id} style={{ padding: '.5rem 0' }}>
                <span>{a.text}</span>
                <span className="faint" style={{ flex: 'none' }}>
                  {ago(a.at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>{t('Matches')}</h2>
        {matches.length === 0 && (
          <p className="soft">
            {t('No match is running.')}
            {queues.length > 0 &&
              ` ${t('Searching: {list}.', { list: listText(queues.map((q) => t('{players} in {mode}', { players: q.players, mode: modeText(q) }))) })}`}
          </p>
        )}
        <div className="list">
          {matches.map((m) => (
            <MatchRow key={m.id} match={m} />
          ))}
        </div>
      </section>

      <div className="staff">
        <section className="stack">
          <h2>{t('Commands')}</h2>
          <div className="list" style={{ maxHeight: '15rem', overflowY: 'auto' }}>
            {commands.recent.length === 0 && <p className="soft">{t('Nothing has been sent yet.')}</p>}
            {commands.recent.map((c) => (
              <div className="row between" key={c.id} style={{ padding: '.35rem 0' }} title={c.detail}>
                <span className="grow">
                  <bdi dir="ltr" className="cut" style={{ display: 'block', userSelect: 'text' }}>
                    {c.command}
                  </bdi>
                  <bdi className="faint cut" style={{ display: 'block', fontSize: '.88rem', lineHeight: 1.3 }}>
                    {c.label}
                  </bdi>
                </span>
                <span className={c.state === 'failed' ? 'alarm' : 'soft'}>{t(STATE[c.state])}</span>
              </div>
            ))}
          </div>
        </section>
        {(can('announce') || can('command')) && (
          <section className="stack">
            <h2>{t('Send')}</h2>
            {can('announce') && <Sender label={t('Message to everyone with the app')} button={t('Send')} onSend={(text) => act('announce', { text, inGame: false }, t('Sent'))} />}
            {can('announce') && <Sender label={t('Message in the game')} button={t('Send')} onSend={(text) => act('announce', { text, inGame: true }, t('Waiting in line'))} />}
            {can('command') && <Sender
              label={t('ER:LC command')}
              dir="ltr"
              placeholder=":h Welcome to HARDPVP"
              button={t('Run')}
              onSend={(command) => act('command', { command }, t('Waiting in line'))}
            />}
          </section>
        )}
      </div>
    </div>
  );
}

/** Players who asked for a moderator in the game. */
function Calls() {
  const { data, can, act, host, openFile } = useStaff();
  const here = (robloxId: string | null) => data.players.some((p) => p.robloxId === robloxId);
  return (
    <section>
      <h2>{t('Calls for a moderator')}</h2>
      <div className="list">
        {data.calls.map(({ id, at, caller, answeredBy }) => (
          <div className="entry" key={id}>
            <span className="grow">
              <PlayerButton id={caller.playerId} name={caller.name} onOpen={openFile} />
              <span className={answeredBy ? 'soft' : 'alarm'} style={{ display: 'block' }}>
                {answeredBy ? t('{name} answered', { name: answeredBy }) : t('Nobody has answered yet')}
              </span>
            </span>
            <span className="faint">{ago(at)}</span>
            {can('teleport') && here(host.robloxId) && here(caller.robloxId) && host.robloxId !== caller.robloxId && (
              <Quiet
                onClick={() =>
                  void act('teleport', { robloxId: host.robloxId, to: { kind: 'player', robloxId: caller.robloxId } }, t('Teleport is waiting in line'))
                }
              >
                {t('Go to them')}
              </Quiet>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/** A name that opens the player's file. Somebody who never linked an account has none. */
export function PlayerButton({ id, name, onOpen }: { id: string | null; name: string; onOpen: (id: string) => void }) {
  if (!id) return <strong><bdi>{name}</bdi></strong>;
  return (
    <button type="button" className="link" onClick={() => onOpen(id)}>
      <bdi>{name}</bdi>
    </button>
  );
}

function MatchRow({ match: m }: { match: MatchView }) {
  const { can, act } = useStaff();
  const names = (team: 0 | 1) => listText(m.players.filter((p) => p.team === team).map((p) => p.name));
  const matchId = m.id;
  const point = (team: 0 | 1) => () => void act('awardRound', { matchId, team }, t('Point given'));
  return (
    <div className="entry">
      <bdi className="score" style={{ fontSize: '1.4rem' }}>
        {m.score[0]}:{m.score[1]}
      </bdi>
      <span className="grow">
        <strong>{t('{one} against {two}', { one: names(0), two: names(1) })}</strong>
        <span className="soft" style={{ display: 'block' }}>
          {facts(modeText(m), m.arena?.name, t('round {n}', { n: m.round }), t(PHASE[m.phase]))}
        </span>
      </span>
      {(can('replayRound') || can('awardRound') || can('voidMatch')) && (
        <span className="deeds-row">
          {m.phase === 'live' && can('replayRound') && <Quiet onClick={() => void act('replayRound', { matchId }, t('Round restarted'))}>{t('Replay round')}</Quiet>}
          {m.phase === 'live' && can('awardRound') && (
            <>
              <Quiet onClick={point(0)}>{t('Point for {names}', { names: names(0) })}</Quiet>
              <Quiet onClick={point(1)}>{t('Point for {names}', { names: names(1) })}</Quiet>
            </>
          )}
          {can('voidMatch') && (
            <Quiet danger onClick={() => void act('voidMatch', { matchId }, t('Match cancelled'))}>
              {t('Cancel match')}
            </Quiet>
          )}
        </span>
      )}
    </div>
  );
}

function Sender({ label, button, placeholder, dir = 'auto', onSend }: { label: string; button: string; placeholder?: string; dir?: 'ltr' | 'auto'; onSend: (text: string) => Promise<boolean> }) {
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
      <TextBox className="grow" label={label} dir={dir} placeholder={placeholder} value={text} maxLength={160} onChange={setText} />
      <Quiet type="submit">{button}</Quiet>
    </form>
  );
}
