import { MODES, type AuditRow, type CommunityEvent, type EventInput, type Settings, type TeleportCheckResult } from '@hardpvp/shared';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, useApp } from '../state.ts';
import { Action, Empty, Quiet, ago } from '../ui/bits.tsx';
import { Choice, LongText, NumberBox, TextBox, Toggle } from '../ui/controls.tsx';
import { useLoad } from '../ui/useLoad.ts';
import type { StaffProps } from './Staff.tsx';

type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
const NUMBERS: [NumberKey, string, string, number, number][] = [
  ['roundsToWin', 'Rounds to win', '3 means best of 5.', 1, 10],
  ['maxMatches', 'Matches at once', 'Every match shares one command line.', 1, 10],
  ['acceptSeconds', 'Seconds to accept', '', 5, 60],
  ['voteSeconds', 'Seconds to pick a map', '', 5, 60],
  ['countdownSeconds', 'Countdown before a round', '', 3, 15],
  ['returnSeconds', 'Seconds to come back after leaving', '', 15, 300],
  ['voiceEnterDistance', 'Voice starts at', 'Distance in the game.', 10, 2000],
  ['voiceLeaveDistance', 'Voice ends at', 'Farther than where it starts.', 10, 4000],
  ['voiceFullDistance', 'Full volume within', '', 1, 1000],
  ['requireAppSeconds', 'Seconds before a kick without the app', '', 30, 900],
];

export function Rules({ data, act }: StaffProps) {
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const value = { ...data.settings, ...draft };
  const change = (part: Partial<Settings>) => setDraft((d) => ({ ...d, ...part }));
  const dirty = Object.keys(draft).length > 0;
  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <div className="fields">
        <Toggle
          label="Players can search for matches"
          on={value.queueOpen}
          onChange={(queueOpen) => void act('settings', { queueOpen })}
        />
        <Toggle
          label="Kick players without the app"
          hint="Turn this on once your players have the app. Staff are never kicked."
          on={value.requireApp}
          onChange={(requireApp) => void act('settings', { requireApp })}
        />
      </div>
      <div className="fields">
        {NUMBERS.map(([key, label, hint, min, max]) => (
          <NumberBox key={key} label={label} hint={hint} min={min} max={max} value={value[key]} onChange={(v) => change({ [key]: v })} />
        ))}
        <TextBox
          label="Join link"
          hint="Leave empty to use the server's own join code."
          placeholder="https://"
          value={value.joinUrl}
          onChange={(joinUrl) => change({ joinUrl })}
        />
      </div>
      <div className="row">
        <Action disabled={!dirty} onClick={() => void act('settings', draft, 'Rules saved').then((ok) => ok && setDraft({}))}>
          Save rules
        </Action>
        {dirty && <Quiet onClick={() => setDraft({})}>Undo changes</Quiet>}
      </div>
    </div>
  );
}

export function SetupCheck({ data, act }: StaffProps) {
  const mine = useApp((s) => s.me?.roblox?.id) ?? null;
  const [first, setFirst] = useState<string | null>(mine);
  const [second, setSecond] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useLoad('check', () => api.get<{ lastCheck: TeleportCheckResult | null }>('/v1/admin/see/arenas'));
  const [result, setResult] = useState<TeleportCheckResult | null>(null);
  const shown = result ?? last.data?.lastCheck ?? null;
  const people = data.players.map((p) => ({ value: p.robloxId, label: p.robloxName }));
  const { settings, status } = data;
  const steps: [boolean, string][] = [
    [status.state === 'online', status.state === 'online' ? 'The game server is connected' : 'The game server is not connected, or nobody is in it'],
    [shown?.coordinates === 'works', 'Teleporting to a position works'],
    [settings.multiTarget !== null, settings.multiTarget === null ? 'Not known yet if one command can move two players' : settings.multiTarget ? 'One command can move several players' : 'Players are moved one at a time, so 2v2 and 3v3 rounds start more slowly'],
    [settings.hub !== null, 'The hub has a position'],
  ];
  const run = async () => {
    setBusy(true);
    await attempt(
      api.staff<TeleportCheckResult>('teleportCheck', { robloxIds: [first, second].filter(Boolean) }).then(setResult),
    );
    setBusy(false);
    void act;
  };
  return (
    <div className="stack" style={{ gap: '1.6rem', maxWidth: '46rem' }}>
      <div className="list">
        {steps.map(([done, text]) => (
          <div className="row" key={text} style={{ padding: '.5rem 0' }}>
            <i className={`dot ${done ? 'on' : ''}`} />
            <span className={done ? '' : 'soft'}>{text}</span>
          </div>
        ))}
      </div>
      <section className="stack">
        <h2>Teleport check</h2>
        <p className="soft">
          Moves two players around for about half a minute to learn how your server handles teleports. Do it once, with both players standing far apart and no match running.
        </p>
        <div className="row" style={{ alignItems: 'end' }}>
          <Choice label="First player" options={people} value={first} onChange={setFirst} />
          <Choice label="Second player" options={people.filter((p) => p.value !== first)} value={second} onChange={setSecond} />
          <Action disabled={busy || !first || !second} onClick={() => void run()}>
            {busy ? 'Checking' : 'Run the check'}
          </Action>
        </div>
        {shown && (
          <div>
            <p>
              {shown.coordinates === 'works' ? 'Teleports land where they should' : 'Teleports did not work'}
              {shown.offBy !== null && `, ${shown.offBy} units off`}.{' '}
              {shown.lagMs !== null && `ER:LC shows a new position after about ${Math.round(shown.lagMs / 1000)} seconds. `}
              {shown.multiTarget === 'works' && 'Group teleports work.'}
              {shown.multiTarget === 'failed' && 'Group teleports do not work, so players are moved one by one.'}
            </p>
            {shown.notes.map((n) => (
              <p className="soft" key={n}>
                {n}
              </p>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

const inputTime = (at: number): string => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function EventsEditor({ act }: StaffProps) {
  const list = useLoad('events', () => api.get<{ events: CommunityEvent[] }>('/v1/admin/see/events'));
  const [editing, setEditing] = useState<{ id: string | null; event: EventInput } | null>(null);
  const blank = (): EventInput => ({ title: '', description: '', mode: '1v1', startsAt: Date.now() + 86_400_000, published: false, signUp: false, maxTeams: 16, prize: '' });
  if (editing) {
    const { id, event } = editing;
    const change = (part: Partial<EventInput>) => setEditing({ id, event: { ...event, ...part } });
    const done = () => {
      setEditing(null);
      list.reload();
    };
    return (
      <div className="stack" style={{ gap: '1.2rem', maxWidth: '40rem' }}>
        <TextBox label="Title" value={event.title} maxLength={60} onChange={(title) => change({ title })} />
        <LongText label="Description" maxLength={600} value={event.description} onChange={(description) => change({ description })} />
        <div className="fields">
          <Choice label="Mode" options={MODES.map((mode) => ({ value: mode, label: mode }))} value={event.mode} onChange={(mode) => change({ mode })} />
          <TextBox type="datetime-local" label="Starts" value={inputTime(event.startsAt)} onChange={(time) => change({ startsAt: new Date(time).getTime() || event.startsAt })} />
        </div>
        <Toggle label="Show to players" on={event.published} onChange={(published) => change({ published })} />
        <div className="row">
          <Action disabled={event.title.trim().length < 3} onClick={() => void act('saveEvent', { id, event }, 'Event saved').then((ok) => ok && done())}>
            Save event
          </Action>
          <Quiet onClick={done}>Cancel</Quiet>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="row between">
        <p className="soft">Announce a date here. Brackets and results are not built yet.</p>
        <Quiet onClick={() => setEditing({ id: null, event: blank() })}>Add an event</Quiet>
      </div>
      {list.data?.events.length === 0 && <Empty title="No events yet" />}
      <div className="list">
        {list.data?.events.map(({ id, ...event }) => (
          <div className="row" key={id} style={{ padding: '.6rem 0' }}>
            <span className="grow">
              <strong>{event.title}</strong>
              <span className="soft" style={{ display: 'block' }}>
                {event.mode}, {new Date(event.startsAt).toLocaleString('en')}
                {!event.published && ', hidden from players'}
              </span>
            </span>
            <Quiet onClick={() => setEditing({ id, event })}>Edit</Quiet>
            <Quiet danger onClick={() => void act('deleteEvent', { id }, 'Event deleted').then(list.reload)}>
              Delete
            </Quiet>
          </div>
        ))}
      </div>
    </div>
  );
}

const ACTIONS: Record<string, string> = {
  heal: 'Healed',
  teleport: 'Moved',
  kick: 'Kicked',
  clearPenalty: 'Cleared the search delay of',
  voidMatch: 'Cancelled match',
  replayRound: 'Replayed a round of',
  awardRound: 'Gave a point in',
  decideMatch: 'Decided',
  ban: 'Banned',
  unban: 'Lifted the ban of',
  announce: 'Announced',
  command: 'Ran',
  settings: 'Changed rules',
  setHub: 'Set the hub',
  saveArena: 'Saved map',
  deleteArena: 'Deleted map',
  saveEvent: 'Saved event',
  deleteEvent: 'Deleted event',
  teleportCheck: 'Ran the teleport check',
  setRank: 'Set the rank of',
  linkRoblox: 'Linked',
  linkByName: 'Linked without a code',
  unlinkRoblox: 'Unlinked Roblox from',
};

export function Log() {
  const { data } = useLoad('audit', () => api.get<{ rows: AuditRow[] }>('/v1/admin/see/audit'), 10_000);
  if (data?.rows.length === 0) return <Empty title="Nothing has been done yet" />;
  return (
    <div className="list">
      {data?.rows.map((row) => (
        <div className="row between" key={row.id} style={{ padding: '.45rem 0' }}>
          <span className="cut">
            <strong>{row.actor}</strong> <span className="soft">{ACTIONS[row.action] ?? row.action}</span> {row.detail}
          </span>
          <span className="faint" style={{ flex: 'none' }}>
            {ago(row.at)}
          </span>
        </div>
      ))}
    </div>
  );
}
