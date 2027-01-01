import type { AdminCommandRow, AdminPlayerRow, MatchView } from '@hardpvp/shared';
import { useState } from 'react';
import { Ask } from '../ask.tsx';
import { Avatar, Quiet, StaffRoleName, ago } from '../bits.tsx';
import { TextBox } from '../controls.tsx';
import { facts, listText, mark, t } from '../texts.ts';
import { LinkByHand, Reason } from './dialogs.tsx';
import { useStaff } from './host.ts';
import { LiveMap } from './LiveMap.tsx';
import { InServer, appState } from './Players.tsx';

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
  const { data, can, act, openFile } = useStaff();
  const { api, commands, matches, queues, alerts, calls, status, settings, players } = data;
  const [picked, setPicked] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ kind: 'kick' | 'link'; player: AdminPlayerRow } | null>(null);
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
      <Doors />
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

      <div className="watch">
      <LiveMap picked={picked} onPick={setPicked} onKick={(player) => setAsking({ kind: 'kick', player })} />

      <section className="stack">
        <h2>{t('Matches')}</h2>
        {queues.length > 0 && (
          <p className="soft">
            {t('Searching: {list}.', { list: listText(queues.map((q) => t('{players} in {mode}', { players: q.players, mode: modeText(q) }))) })}
          </p>
        )}
        {matches.length === 0 && <p className="soft">{t('No match is running.')}</p>}
        <div className="match-cards">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} picked={picked} onPick={setPicked} />
          ))}
        </div>
      </section>
      </div>

      <section>
        <h2>{t('In the server')}</h2>
        {players.length === 0 && <p className="soft">{t('Nobody is in the server.')}</p>}
        <div className="list">
          {players.map((p) => (
            <div className="entry" key={p.robloxId} style={{ alignItems: 'center' }}>
              <button type="button" className="row grow" disabled={!p.playerId || !can('players')} onClick={() => openFile(p.playerId!)}>
                <Avatar src={p.avatarUrl} name={p.robloxName} size="2rem" />
                <span style={{ textAlign: 'start' }}>
                  <strong>{p.robloxName}</strong> {p.staffRole && <StaffRoleName role={p.staffRole} />}
                  <span className="soft" style={{ display: 'block', fontSize: '.92rem' }}>
                    <span className={p.hasApp ? '' : 'alarm'}>{appState(p)}</span> {facts(p.location?.label)}
                  </span>
                </span>
              </button>
              <InServer player={p} onKick={() => setAsking({ kind: 'kick', player: p })} onLink={() => setAsking({ kind: 'link', player: p })} />
            </div>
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
      {asking?.kind === 'link' && <LinkByHand robloxId={asking.player.robloxId} name={asking.player.robloxName} onClose={() => setAsking(null)} />}
      {asking?.kind === 'kick' && <Reason kind="kick" id={asking.player.robloxId} name={asking.player.robloxName} onClose={() => setAsking(null)} />}
    </div>
  );
}

/** What is open for Players now, each with one button. Only who can change the settings gets the buttons. */
function Doors() {
  const { data, can, act } = useStaff();
  const { queueOpen, rankedOpen, privateOpen, challengesOpen, serverOpen } = data.settings;
  const [closing, setClosing] = useState(false);
  const doors = [
    {
      name: t('The server'),
      open: serverOpen,
      openText: t('Open the server'),
      closeText: t('Close the server'),
      change: () => (serverOpen ? setClosing(true) : void act('settings', { serverOpen: true }, t('The server is open'))),
    },
    {
      name: t('Ranked and matches'),
      open: queueOpen,
      openText: t('Open matches'),
      closeText: t('Close matches'),
      // Opening means both kinds, also when Ranked was switched off on its own.
      change: () =>
        void act('settings', queueOpen ? { queueOpen: false } : { queueOpen: true, rankedOpen: true }, queueOpen ? t('Matches are closed') : t('Matches are open')),
    },
    {
      name: t('Custom games'),
      open: privateOpen || challengesOpen,
      openText: t('Open custom games'),
      closeText: t('Close custom games'),
      change: () => {
        const open = !(privateOpen || challengesOpen);
        void act('settings', { privateOpen: open, challengesOpen: open }, open ? t('Custom games are open') : t('Custom games are closed'));
      },
    },
  ];
  return (
    <section>
      <h2>{t('Open and closed')}</h2>
      <div className="list">
        {doors.map((door) => (
          <div className="row between" key={door.name} style={{ padding: '.5rem 0' }}>
            <span className="grow">
              <strong>{door.name}</strong>
              <span className={door.open ? 'soft' : 'alarm'} style={{ display: 'block' }}>
                {door.open ? t('Open now') : t('Closed now')}
                {door.open && door.name === t('Ranked and matches') && !rankedOpen && ` ${t('Ranked is switched off in the settings.')}`}
              </span>
            </span>
            {can('settings') && (
              <Quiet danger={door.open} onClick={door.change}>
                {door.open ? door.closeText : door.openText}
              </Quiet>
            )}
          </div>
        ))}
      </div>
      {closing && (
        <Ask
          title={t('Close the server?')}
          button={t('Close the server')}
          danger
          onSend={() => act('settings', { serverOpen: false }, t('The server is closed'))}
          onClose={() => setClosing(false)}
        >
          <p>{t('Everybody who is not staff is kicked, and again whenever they join. Players in a match finish it first.')}</p>
        </Ask>
      )}
    </section>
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
                  void act('teleport', { robloxId: host.robloxId!, to: { kind: 'player', robloxId: caller.robloxId } }, t('Teleport is waiting in line'))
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

function MatchCard({ match: m, picked, onPick }: { match: Omit<MatchView, 'kind'>; picked: string | null; onPick: (robloxId: string | null) => void }) {
  const { data, can, act, openFile } = useStaff();
  const team = (side: 0 | 1) => m.players.filter((p) => p.team === side);
  const names = (side: 0 | 1) => listText(team(side).map((p) => p.name));
  const matchId = m.id;
  const point = (side: 0 | 1) => () => void act('awardRound', { matchId, team: side }, t('Point given'));
  /** Only who is in the server has a place on the map. */
  const onMap = m.players.flatMap((p) => data.players.find((row) => row.playerId === p.id && row.location)?.robloxId ?? []);
  const side = (which: 0 | 1) => (
    <span className="stack" style={{ gap: '.2rem' }}>
      {team(which).map((p) =>
        can('players') ? (
          <PlayerButton key={p.id} id={p.id} name={p.name} onOpen={openFile} />
        ) : (
          <strong key={p.id}>
            <bdi>{p.name}</bdi>
          </strong>
        ),
      )}
    </span>
  );
  return (
    <article className="match-card" data-picked={onMap.includes(picked ?? '')}>
      <span className="row between soft">
        <span>{facts(modeText(m), m.arena?.name)}</span>
        <span>{t('round {n}', { n: m.round })}</span>
      </span>
      <span className="sides">
        {side(0)}
        <bdi className="score num" style={{ fontSize: '1.8rem' }}>
          {m.score[0]}:{m.score[1]}
        </bdi>
        {side(1)}
      </span>
      <span className={m.phase === 'waiting' ? 'alarm' : 'soft'}>{t(PHASE[m.phase])}</span>
      <span className="deeds-row">
        {onMap[0] && <Quiet onClick={() => onPick(onMap[0]!)}>{t('Show on the map')}</Quiet>}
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
    </article>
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
