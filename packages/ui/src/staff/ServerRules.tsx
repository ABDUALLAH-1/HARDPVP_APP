import {
  GAME_TEAMS, GIVEN_ROLES, POST_KINDS, WEATHERS, ZONE_ACTIONS,
  type DeskPage, type GameLimit, type GivenRole, type PostKind, type Settings, type ZoneAction,
} from '@hardpvp/shared';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';
import { Quiet } from '../bits.tsx';
import { Choice, LongText, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import type { Group } from './numbers.tsx';
import { TEAM_NAME } from './Punish.tsx';
import { Rules } from './Rules.tsx';

const SERVER: Group[] = [
  [
    mark('Safe Zones'),
    [
      ['zoneWarnings', mark('Kills a day that are only warned about'), mark('In any Safe Zone. The next one brings what you picked below.')],
      ['zoneBanHours', mark('Hours of a Safe Zone ban'), ''],
    ],
    mark('Draw them on the Maps page. ER:LC reports kills and no shots, so only a kill can be noticed.'),
  ],
  [
    mark('Teams and vehicles'),
    [['limitSeconds', mark('Seconds to leave a team or vehicle'), mark('After that they are kicked.')]],
  ],
  [mark('Time and weather'), [['skyMinutes', mark('Minutes until they are set again'), '']]],
  [
    mark('Linking a Roblox account'),
    [['minAccountDays', mark('Days old a Roblox account has to be'), mark('0 lets every account in.')]],
  ],
];
const TEAM: Group[] = [
  [
    mark('Shifts'),
    [
      ['waveDays', mark('Days in a Wave'), mark('A Wave is the time over which Shifts are added up.')],
      ['quotaMinutes', mark('Minutes everyone works in a Wave'), mark('0 asks for nothing.')],
      ['shiftMinutes', mark('Minutes before a Shift counts'), ''],
      ['shiftAwayMinutes', mark('Minutes outside the server before a Shift ends'), ''],
      ['afkMinutes', mark('Minutes without moving before staff are AFK'), ''],
      ['afkAgainMinutes', mark('Minutes more before it is said again'), ''],
    ],
  ],
  [
    mark('Leaves, Infractions and Staff Promotions'),
    [
      ['leaveDays', mark('Days a Leave can last'), ''],
      ['infractionDays', mark('Days an Infraction counts'), ''],
      ['promotionDays', mark('Days between two Staff Promotions'), mark('Owners can ignore this.')],
    ],
  ],
];
const ZONE_ACTION: Record<ZoneAction, string> = { warn: mark('Only warn'), kick: mark('Kick'), ban: mark('Ban') };
const WEATHER: Record<(typeof WEATHERS)[number], string> = {
  clear: mark('Clear'),
  rain: mark('Rain'),
  thunderstorm: mark('Thunderstorm'),
  fog: mark('Fog'),
  snow: mark('Snow'),
};
const POST: Record<PostKind, string> = {
  call: mark('Mod calls'),
  kill: mark('Kills'),
  command: mark('Commands'),
  join: mark('Joins and leaves'),
  zone: mark('Kills in Safe Zones'),
  punishment: mark('Punishments'),
  report: mark('Reports and appeals'),
  shift: mark('Shifts'),
  afk: mark('Staff who are AFK'),
  leave: mark('Leaves of staff'),
  infraction: mark('Infractions'),
  promotion: mark('Staff Promotions'),
  feedback: mark('Staff Feedback'),
  match: mark('Matches'),
  search: mark('Players searching'),
  account: mark('Accounts and sign-ins'),
  clan: mark('Clans'),
  event: mark('Events'),
  store: mark('Store and Hard Stars'),
  staff: mark('Everything staff do'),
};
const GIVEN: Record<GivenRole, string> = {
  inServer: mark('In the game server'),
  onShift: mark('On Shift'),
  onBreak: mark('On a break'),
  onLeave: mark('On Leave'),
};

type Part = { value: Settings; change: (part: Partial<Settings>) => void };
/** Channels and roles as Discord has them. A deleted one stays visible as its number. */
function useDesk() {
  const { data } = useView('desk', undefined, 30_000);
  const options = (list: { id: string; name: string }[] = [], sign: string, chosen?: string) => [
    ...list.map(({ id, name }) => ({ value: id, label: `${sign}${name}` })),
    ...(chosen && !list.some(({ id }) => id === chosen) ? [{ value: chosen, label: chosen }] : []),
  ];
  return {
    silent: data ? !data.connected : false,
    nameOf: (id: string) => data?.roles.find((role) => role.id === id)?.name ?? id,
    roles: (chosen?: string) => options(data?.roles, '@', chosen),
    channels: (chosen?: string) => options(data?.channels, '#', chosen),
  };
}
type Desk = ReturnType<typeof useDesk>;
const Silent = ({ desk }: { desk: Desk }) =>
  desk.silent ? <p className="alarm">{t('RockHard Bot does not answer right now, so its channels and roles may be missing here.')}</p> : null;

function Roles({ value, onChange, desk }: { value: readonly string[]; onChange: (value: string[]) => void; desk: Desk }) {
  return (
    <span className="deeds-row">
      {value.map((id) => (
        <Quiet key={id} aria-label={t('Remove {name}', { name: desk.nameOf(id) })} onClick={() => onChange(value.filter((other) => other !== id))}>
          <bdi>{desk.nameOf(id)}</bdi> <X size=".9rem" aria-hidden />
        </Quiet>
      ))}
      <Choice
        key={value.length}
        name={t('Add a role')}
        placeholder={t('Add a role')}
        value={null}
        onChange={(id) => onChange([...value, id])}
        options={desk.roles().filter((role) => !value.includes(role.value))}
        style={{ minWidth: '11rem' }}
      />
    </span>
  );
}

function Limits({ value, change, desk }: Part & { desk: Desk }) {
  const { limits } = value;
  const put = (at: number, part: Partial<GameLimit>) => change({ limits: limits.map((limit, i) => (i === at ? { ...limit, ...part } : limit)) });
  return (
    <section className="stack">
      <h2>{t('Who may use what')}</h2>
      <p className="soft">{t('A team or vehicle in this list is only for members with one of its Discord roles. Staff may use everything.')}</p>
      <div className="list">
        {limits.map((limit, i) => (
          <div className="stack" key={i} style={{ padding: '.7rem 0' }}>
            <div className="row wrap">
              {limit.kind === 'team' ? (
                <Choice name={t('ER:LC team')} value={limit.name} onChange={(name) => put(i, { name })} options={GAME_TEAMS.map((team) => ({ value: team as string, label: t(TEAM_NAME[team]) }))} style={{ flex: 1 }} />
              ) : (
                <TextBox name={t('Vehicle')} placeholder={t('The name of the vehicle, as ER:LC writes it')} dir="ltr" value={limit.name} maxLength={60} onChange={(name) => put(i, { name })} style={{ flex: 1 }} />
              )}
              <Quiet bare danger aria-label={t('Delete')} onClick={() => change({ limits: limits.filter((_, n) => n !== i) })}>
                <X size="1rem" aria-hidden />
              </Quiet>
            </div>
            <Roles value={limit.roles} onChange={(roles) => put(i, { roles })} desk={desk} />
          </div>
        ))}
      </div>
      <span className="deeds-row">
        <Quiet onClick={() => change({ limits: [...limits, { kind: 'team', name: 'Police', roles: [] }] })}>{t('Limit a team')}</Quiet>
        <Quiet onClick={() => change({ limits: [...limits, { kind: 'vehicle', name: '', roles: [] }] })}>{t('Limit a vehicle')}</Quiet>
      </span>
    </section>
  );
}

function Reminders({ value, change }: Part) {
  const { reminders } = value;
  const put = (at: number, part: Partial<Settings['reminders'][number]>) => change({ reminders: reminders.map((one, i) => (i === at ? { ...one, ...part } : one)) });
  return (
    <section className="stack">
      <h2>{t('Messages in the game')}</h2>
      <p className="soft">{t('Everyone in the server sees them, again and again. Nothing is sent while the server is empty.')}</p>
      {reminders.map((one, i) => (
        <div className="row" key={i}>
          <TextBox name={t('Message')} value={one.text} maxLength={160} onChange={(text) => put(i, { text })} style={{ flex: 1, minWidth: 0 }} />
          <NumberBox name={t('Minutes between')} min={5} max={1440} value={one.minutes} onChange={(minutes) => put(i, { minutes })} style={{ width: '9rem', flex: 'none' }} />
          <Quiet bare danger aria-label={t('Delete')} onClick={() => change({ reminders: reminders.filter((_, n) => n !== i) })}>
            <X size="1rem" aria-hidden />
          </Quiet>
        </div>
      ))}
      {reminders.length < 10 && (
        <div>
          <Quiet onClick={() => change({ reminders: [...reminders, { text: '', minutes: 30 }] })}>{t('Add a message')}</Quiet>
        </div>
      )}
    </section>
  );
}

function ReadyReasons({ value, change }: Part) {
  // What is typed is kept as it is, or an empty line would vanish under the cursor.
  const [text, setText] = useState(value.readyReasons.join('\n'));
  return (
    <section className="stack">
      <h2>{t('Ready reasons')}</h2>
      <LongText
        name={t('Ready reasons')}
        hint={t('One on each line. Staff can pick them when they warn, kick or ban.')}
        rows={6}
        value={text}
        onChange={(next) => {
          setText(next);
          change({ readyReasons: next.split('\n').map((line) => line.trim().slice(0, 120)).filter((line) => line.length >= 2).slice(0, 30) });
        }}
      />
    </section>
  );
}

const NONE = 'none';
function ServerRest({ value, change }: Part) {
  const desk = useDesk();
  return (
    <>
      <section className="fields">
        <Choice
          label={t('After too many kills in a Safe Zone')}
          value={value.zoneAction}
          onChange={(zoneAction) => change({ zoneAction })}
          options={ZONE_ACTIONS.map((action) => ({ value: action, label: t(ZONE_ACTION[action]) }))}
        />
        <Choice
          label={t('Time in the game')}
          value={value.gameTime === null ? NONE : String(value.gameTime)}
          onChange={(hour) => change({ gameTime: hour === NONE ? null : Number(hour) })}
          options={[{ value: NONE, label: t('Leave it alone') }, ...Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: `${hour}:00` }))]}
        />
        <Choice
          label={t('Weather in the game')}
          value={value.gameWeather ?? NONE}
          onChange={(weather) => change({ gameWeather: WEATHERS.find((one) => one === weather) ?? null })}
          options={[{ value: NONE as string, label: t('Leave it alone') }, ...WEATHERS.map((one) => ({ value: one as string, label: t(WEATHER[one]) }))]}
        />
        <TextBox
          label={t('Roblox Group they have to be in')}
          hint={t('The number in the address of the Group. Empty lets everyone in.')}
          dir="ltr"
          inputMode="numeric"
          value={value.robloxGroup}
          maxLength={15}
          onChange={(group) => change({ robloxGroup: group.replace(/\D/g, '') })}
        />
      </section>
      <Reminders value={value} change={change} />
      <Silent desk={desk} />
      <Limits value={value} change={change} desk={desk} />
      <ReadyReasons value={value} change={change} />
    </>
  );
}

export const ServerRules = () => (
  <Rules
    groups={SERVER}
    switches={(value, now) => (
      <Toggle
        label={t('Kick accounts with the name of a command')}
        hint={t('An account called "all" or "others" makes a command for one player hit everyone.')}
        on={value.nameFilter}
        onChange={(nameFilter) => now({ nameFilter })}
      />
    )}
    rest={({ value, change, fits }) => (fits('') ? <ServerRest value={value} change={change} /> : null)}
  />
);

function StaffRanks({ value, change, desk }: Part & { desk: Desk }) {
  const { staffRanks } = value;
  const swap = (a: number, b: number) => change({ staffRanks: staffRanks.map((id, i) => (i === a ? staffRanks[b]! : i === b ? staffRanks[a]! : id)) });
  return (
    <section className="stack">
      <h2>{t('Staff Ranks')}</h2>
      <p className="soft">{t('Discord roles from the lowest to the highest. A Staff Promotion or a demotion moves somebody between them. What each role may do is set on the Access page.')}</p>
      <div className="list">
        {staffRanks.map((id, i) => (
          <div className="row" key={id} style={{ padding: '.4rem 0' }}>
            <span className="num faint">{i + 1}</span>
            <strong className="grow"><bdi>{desk.nameOf(id)}</bdi></strong>
            <Quiet bare disabled={i === 0} aria-label={t('Lower')} onClick={() => swap(i, i - 1)}><ArrowUp size="1rem" aria-hidden /></Quiet>
            <Quiet bare disabled={i === staffRanks.length - 1} aria-label={t('Higher')} onClick={() => swap(i, i + 1)}><ArrowDown size="1rem" aria-hidden /></Quiet>
            <Quiet bare danger aria-label={t('Remove {name}', { name: desk.nameOf(id) })} onClick={() => change({ staffRanks: staffRanks.filter((other) => other !== id) })}><X size="1rem" aria-hidden /></Quiet>
          </div>
        ))}
      </div>
      <div>
        <Choice
          key={staffRanks.length}
          name={t('Add a Staff Rank')}
          placeholder={t('Add a Staff Rank')}
          value={null}
          onChange={(id) => change({ staffRanks: [...staffRanks, id] })}
          options={desk.roles().filter((role) => !staffRanks.includes(role.value))}
          style={{ maxWidth: '20rem' }}
        />
      </div>
    </section>
  );
}

function Quotas({ value, change, desk }: Part & { desk: Desk }) {
  const { quotas } = value;
  return (
    <section className="stack">
      <h2>{t('Quotas by role')}</h2>
      <p className="soft">{t('Minutes a Wave asks of a Discord role instead of the number above. Somebody with several of them has the highest.')}</p>
      {Object.entries(quotas).map(([id, minutes]) => (
        <div className="row" key={id}>
          <strong className="grow"><bdi>{desk.nameOf(id)}</bdi></strong>
          <NumberBox name={t('Minutes')} min={0} max={10_000} value={minutes} onChange={(next) => change({ quotas: { ...quotas, [id]: next } })} style={{ width: '10rem', flex: 'none' }} />
          <Quiet bare danger aria-label={t('Delete')} onClick={() => change({ quotas: Object.fromEntries(Object.entries(quotas).filter(([other]) => other !== id)) })}>
            <X size="1rem" aria-hidden />
          </Quiet>
        </div>
      ))}
      <div>
        <Choice
          key={Object.keys(quotas).length}
          name={t('Add a role')}
          placeholder={t('Add a role')}
          value={null}
          onChange={(id) => change({ quotas: { ...quotas, [id]: value.quotaMinutes || 60 } })}
          options={desk.roles().filter((role) => !(role.value in quotas))}
          style={{ maxWidth: '20rem' }}
        />
      </div>
    </section>
  );
}

/** One pick for each thing, where nothing picked turns it off. */
function Picks<K extends string>({ names, value, onChange, options }: {
  names: readonly (readonly [K, string])[];
  value: Partial<Record<K, string>>;
  onChange: (value: Partial<Record<K, string>>) => void;
  options: (chosen?: string) => { value: string; label: string }[];
}) {
  return (
    <div className="fields">
      {names.map(([key, name]) => (
        <Choice
          key={key}
          label={t(name)}
          value={value[key] ?? NONE}
          onChange={(picked) => {
            const { [key]: _, ...others } = value;
            onChange((picked === NONE ? others : { ...others, [key]: picked }) as Partial<Record<K, string>>);
          }}
          options={[{ value: NONE, label: t('Off') }, ...options(value[key])]}
        />
      ))}
    </div>
  );
}

function TeamRest({ value, change }: Part) {
  const { can } = useStaff();
  const desk = useDesk();
  return (
    <>
      <Silent desk={desk} />
      <Quotas value={value} change={change} desk={desk} />
      {can('owner') && (
        <>
          <StaffRanks value={value} change={change} desk={desk} />
          <section className="stack">
            <h2>{t('What RockHard Bot writes on Discord')}</h2>
            <p className="soft">{t('Pick a channel for each. It writes only where it is allowed to, so check that it can see the channel.')}</p>
            <Picks names={POST_KINDS.map((kind) => [kind, POST[kind]] as const)} value={value.posts} onChange={(posts) => change({ posts })} options={desk.channels} />
          </section>
          <section className="stack">
            <h2>{t('Roles it gives and takes')}</h2>
            <p className="soft">{t('It only takes a role back from people it gave it to. Its own role has to be above these.')}</p>
            <Picks names={GIVEN_ROLES.map((role) => [role, GIVEN[role]] as const)} value={value.givenRoles} onChange={(givenRoles) => change({ givenRoles })} options={desk.roles} />
          </section>
        </>
      )}
    </>
  );
}
export const TeamRules = () => (
  <Rules
    groups={TEAM}
    switches={(value, now) => (
      <Toggle
        label={t('Shifts only count in the game server')}
        hint={t('A Shift starts there and ends when they are gone for a while.')}
        on={value.shiftInGame}
        onChange={(shiftInGame) => now({ shiftInGame })}
      />
    )}
    rest={({ value, change, fits }) => (fits('') ? <TeamRest value={value} change={change} /> : null)}
  />
);
