import type { AuditRow, LogKind, ServerLogRow, StaffActivityRow } from '@hardpvp/shared';
import { useEffect, useState } from 'react';
import { Empty, Person, Presence, Quiet, Tabs, ago } from '../bits.tsx';
import { count, dateText, mark, t } from '../texts.ts';
import { Rollback } from './Rollback.tsx';
import { useStaff, useView } from './host.ts';
import { PlayerButton } from './Live.tsx';
import { ROLE_NAME } from './Players.tsx';

export function Logs() {
  const { can } = useStaff();
  const [tab, setTab] = useState<'game' | 'staff' | 'activity' | 'rollback'>('game');
  const options: (readonly [typeof tab, string])[] = [
    ['game', t('In the game')],
    ...(can('audit') ? ([['staff', t('Staff actions')]] as const) : []),
    ...(can('rollback') ? ([['rollback', t('Raid Rollback')]] as const) : []),
    ...(can('activity') ? ([['activity', t('Staff activity')]] as const) : []),
  ];
  return (
    <div className="stack">
      {options.length > 1 && <Tabs label={t('Logs')} value={tab} options={options} onChange={setTab} />}
      {tab === 'game' && <GameLog />}
      {tab === 'staff' && <StaffLog />}
      {tab === 'activity' && <Activity />}
      {tab === 'rollback' && <Rollback />}
    </div>
  );
}

const KIND: Record<LogKind | 'all', string> = {
  all: mark('Everything'),
  command: mark('Commands'),
  kill: mark('Kills'),
  join: mark('Joins'),
  leave: mark('Leaves'),
  call: mark('Mod calls'),
};
/** What ER:LC says happened in the server: who came and went, and what staff typed there. */
function GameLog() {
  const { host } = useStaff();
  const [kind, setKind] = useState<LogKind | 'all'>('all');
  const query: Record<string, string> = kind === 'all' ? {} : { kind };
  const { data, error } = useView<{ rows: ServerLogRow[] }>('log', query, 5_000);
  const [older, setOlder] = useState<ServerLogRow[]>([]);
  const [more, setMore] = useState(true);
  useEffect(() => {
    setOlder([]);
    setMore(true);
  }, [kind]);
  const rows = [...(data?.rows ?? []), ...older.filter((row) => !data?.rows.some((fresh) => fresh.id === row.id))];
  const load = async () => {
    try {
      const { rows: next } = await host.see<{ rows: ServerLogRow[] }>('log', { ...query, before: String(rows.at(-1)!.at) });
      setOlder((old) => [...old, ...next]);
      setMore(next.length >= 100);
    } catch (failure) {
      host.notify('bad', (failure as Error).message);
    }
  };
  return (
    <>
      <Tabs label={t('What to show')} value={kind} options={(Object.keys(KIND) as (keyof typeof KIND)[]).map((key) => [key, t(KIND[key])] as const)} onChange={setKind} />
      {error && !data && <p className="alarm">{error}</p>}
      {data && rows.length === 0 && <Empty title={t('Nothing in the log.')} />}
      <div className="list">
        {rows.map((row) => (
          <LogRow key={row.id} row={row} />
        ))}
      </div>
      {more && rows.length >= 100 && <Quiet onClick={() => void load()}>{t('Show older')}</Quiet>}
    </>
  );
}

export function LogRow({ row }: { row: ServerLogRow }) {
  const { openFile } = useStaff();
  return (
    <div className="row between" style={{ padding: '.4rem 0', alignItems: 'baseline' }}>
      <span className="grow">
        <PlayerButton id={row.player.playerId} name={row.player.name} onOpen={openFile} />{' '}
        {row.kind === 'kill' && <span className="soft">{t('killed {name}', { name: row.text })}</span>}
        {row.kind === 'join' && <span className="soft">{t('joined the server')}</span>}
        {row.kind === 'leave' && <span className="soft">{t('left the server')}</span>}
        {row.kind === 'call' && <span className="soft">{row.text ? t('called for a moderator, {name} answered', { name: row.text }) : t('called for a moderator')}</span>}
        {row.kind === 'command' && <bdi dir="ltr" style={{ userSelect: 'text', overflowWrap: 'anywhere' }}>{row.text}</bdi>}
      </span>
      <span className="faint" style={{ flex: 'none' }} title={dateText(row.at)}>
        {ago(row.at)}
      </span>
    </div>
  );
}

/** How the panel says what staff did: `{actor}` did it to `{detail}`. */
const ACTIONS: Record<string, string> = {
  heal: mark('Refreshed'),
  teleport: mark('Moved'),
  kick: mark('Kicked'),
  clearPenalty: mark('Cleared the search delay of'),
  voidMatch: mark('Cancelled match'),
  replayRound: mark('Replayed a round of'),
  awardRound: mark('Gave a point in'),
  decideMatch: mark('Decided'),
  ban: mark('Banned'),
  unban: mark('Lifted the ban of'),
  warn: mark('Warned'),
  removeWarning: mark('Took back a warning of'),
  addNote: mark('Wrote a note about'),
  deleteNote: mark('Deleted a note about'),
  closeReport: mark('Closed a report about'),
  closeAppeal: mark('Answered the appeal of'),
  deleteClan: mark('Deleted the clan'),
  announce: mark('Announced'),
  command: mark('Ran'),
  settings: mark('Changed rules'),
  setHub: mark('Set the hub'),
  saveArena: mark('Saved map'),
  deleteArena: mark('Deleted map'),
  saveEvent: mark('Saved event'),
  deleteEvent: mark('Deleted event'),
  removeTeam: mark('Removed the team'),
  startEvent: mark('Started the event'),
  playEventMatch: mark('Started an event match'),
  decideEventMatch: mark('Decided an event match'),
  teleportCheck: mark('Ran the teleport check'),
  setRank: mark('Set the rank of'),
  linkRoblox: mark('Linked'),
  linkByName: mark('Linked without a code'),
  unlinkRoblox: mark('Unlinked Roblox from'),
  punishMany: mark('Punished several players'),
  teamBan: mark('Gave a Team Ban to'),
  bolo: mark('Started a Bolo for'),
  undoPunishment: mark('Took back'),
  rollback: mark('Took back what this account did'),
  saveZone: mark('Saved the Safe Zone'),
  deleteZone: mark('Deleted the Safe Zone'),
  shift: mark('Changed their own Shift'),
  endShift: mark('Ended the Shift of'),
  endWave: mark('Ended the Wave'),
  askLeave: mark('Asked for a Leave'),
  decideLeave: mark('Decided about the Leave of'),
  endLeave: mark('Ended the Leave of'),
  infract: mark('Gave an Infraction to'),
  voidInfraction: mark('Took back an Infraction of'),
  promote: mark('Promoted'),
  recommend: mark('Recommended'),
  deleteFeedback: mark('Deleted Staff Feedback about'),
};

function StaffLog() {
  const { openFile } = useStaff();
  const { data, error } = useView<{ rows: AuditRow[] }>('audit', undefined, 10_000);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (data?.rows.length === 0) return <Empty title={t('Nothing has been done yet')} />;
  return (
    <div className="list">
      {data?.rows.map((row) => (
        <div className="row between" key={row.id} style={{ padding: '.45rem 0', alignItems: 'baseline' }}>
          <span className="grow" style={{ overflowWrap: 'anywhere' }}>
            <PlayerButton id={row.actorId ?? null} name={row.actor} onOpen={openFile} /> <span className="soft">{ACTIONS[row.action] ? t(ACTIONS[row.action]!) : row.action}</span>{' '}
            <bdi>{row.detail}</bdi>
          </span>
          <span className="faint" style={{ flex: 'none' }}>
            {ago(row.at)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Activity() {
  const { openFile } = useStaff();
  const { data, error } = useView<{ rows: StaffActivityRow[] }>('activity', undefined, 30_000);
  if (error && !data) return <p className="alarm">{error}</p>;
  if (data?.rows.length === 0) return <Empty title={t('No staff member has signed in to the app yet')} />;
  return (
    <>
      <p className="soft">{t('What each staff member did in the last 30 days.')}</p>
      <div className="list">
        {data?.rows.map((row) => (
          <Person
            key={row.player.id}
            player={row.player}
            onOpen={() => openFile(row.player.id)}
            detail={
              <>
                <span className="row wrap soft" style={{ gap: '.1rem .9rem', fontSize: '.92rem' }}>
                  <span>{t(ROLE_NAME[row.role])}</span>
                  {row.presence === 'offline' ? <span>{t('Last here {when}', { when: ago(row.lastSeenAt) })}</span> : <Presence state={row.presence} />}
                </span>
                <span className="soft num" style={{ display: 'block', fontSize: '.92rem' }}>
                  {[
                    count(row.reports, '{n} report closed', '{n} reports closed'),
                    count(row.warnings, '{n} warning', '{n} warnings'),
                    count(row.commands, '{n} command in the game', '{n} commands in the game'),
                    count(row.actions, '{n} action in all', '{n} actions in all'),
                  ].join(', ')}
                </span>
              </>
            }
          />
        ))}
      </div>
    </>
  );
}
