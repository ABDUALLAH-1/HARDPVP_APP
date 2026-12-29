import { ACCESS_PRESETS, RIGHT_PAGES, withPages, type AccessPage, type AccessPreset, type DiscordRole, type Right, type RightPage, type StaffMember } from '@hardpvp/shared';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Ask } from '../ask.tsx';
import { Action, Empty, Quiet, StaffRoleName } from '../bits.tsx';
import { Choice, TextBox, Toggle } from '../controls.tsx';
import { count, facts, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';

const RIGHT_NAME: Record<Right, string> = {
  live: mark('Open this page'),
  heal: mark('Refresh players'),
  teleport: mark('Teleport players'),
  kick: mark('Kick players'),
  replayRound: mark('Replay a round'),
  voidMatch: mark('Cancel a match'),
  awardRound: mark('Give a point in a match'),
  decideMatch: mark('Decide a match'),
  announce: mark('Send messages to everyone'),
  command: mark('Run ER:LC commands'),
  players: mark('Open this page'),
  discord: mark('See Discord accounts'),
  addNote: mark('Write notes'),
  deleteNote: mark("Delete anyone's notes"),
  warn: mark('Give warnings'),
  removeWarning: mark('Take warnings back'),
  ban: mark('Ban players'),
  unban: mark('Lift bans'),
  clearPenalty: mark('Clear a search delay'),
  setRank: mark('Set ranks'),
  adjustStats: mark('Correct kills and deaths'),
  changeNumber: mark('Change IDs'),
  linkRoblox: mark('Link a player who is in the server'),
  linkByName: mark('Link any Roblox account by its name'),
  unlinkRoblox: mark('Unlink Roblox accounts'),
  giveStars: mark('Add and take Hard Stars, and set them as event prizes'),
  giveCosmetics: mark('Give and take back store items without Hard Stars'),
  removeBanner: mark('Remove profile banner pictures and stop uploads'),
  punishMany: mark('Warn, kick or ban up to five players at once'),
  bolo: mark('Ban Roblox accounts that never used HARDPVP'),
  teamBan: mark('Keep players out of an ER:LC team'),
  undoPunishment: mark('Take back Bolos and Team Bans'),
  reports: mark('Open this page'),
  closeReport: mark('Close reports'),
  appeals: mark('See appeals'),
  closeAppeal: mark('Answer appeals'),
  events: mark('Open this page'),
  saveEvent: mark('Add and edit events'),
  deleteEvent: mark('Delete events'),
  startEvent: mark('Start events'),
  removeTeam: mark('Remove teams'),
  playEventMatch: mark('Start matches of an event'),
  decideEventMatch: mark('Decide matches of an event'),
  clans: mark('Open this page'),
  deleteClan: mark('Delete clans'),
  shop: mark('Open this page'),
  saveShop: mark('Change items, prices, bundles and what playing gives'),
  team: mark('Open this page'),
  manageShifts: mark("End anyone's Shift, and start a new Wave"),
  decideLeave: mark('Accept and refuse Leaves'),
  infract: mark('Give staff Infractions and take them back'),
  promote: mark('Move staff to another Staff Rank'),
  deleteFeedback: mark('See who wrote Staff Feedback, and delete it'),
  log: mark('Open this page'),
  audit: mark('See what staff did'),
  activity: mark('See how active staff are'),
  rollback: mark('Undo what somebody did with commands'),
  maps: mark('Open this page'),
  saveArena: mark('Add and edit maps, and move the hub'),
  deleteArena: mark('Delete maps'),
  saveZone: mark('Draw and delete Safe Zones'),
  settings: mark('Open these pages and change the settings'),
  teleportCheck: mark('Open this page and run the check'),
};
/** Rights come in these bundles. Some pages of the panel hold two of them. */
const PAGE_NAME: Record<RightPage, string> = {
  live: mark('Live'),
  players: mark('Players'),
  reports: mark('Reports'),
  events: mark('Events'),
  clans: mark('Clans'),
  shop: mark('Store settings'),
  team: mark('Staff Team'),
  log: mark('Log'),
  maps: mark('Maps'),
  rules: mark('Game and matchmaking settings'),
  check: mark('Setup check'),
};
const PAGES = Object.keys(RIGHT_PAGES) as RightPage[];
const PRESET_NAME: Record<AccessPreset, string> = { helper: mark('Helper'), moderator: mark('Moderator'), admin: mark('Admin') };

/** Whoever has one of these can do harm that is hard to undo, or that touches everybody. */
const CAREFUL: readonly Right[] = [
  'command', 'ban', 'setRank', 'adjustStats', 'linkByName', 'unlinkRoblox', 'giveStars', 'giveCosmetics', 'deleteEvent', 'deleteClan', 'saveShop', 'deleteArena', 'settings',
];
const PRESETS = Object.keys(ACCESS_PRESETS) as AccessPreset[];
const ALL_RIGHTS = PAGES.reduce((n, page) => n + RIGHT_PAGES[page].length, 0);
const same = (a: readonly Right[], b: readonly Right[]) => a.length === b.length && a.every((right) => b.includes(right));

/** Which Discord role may do what. Only owners see this page. */
export function Access() {
  const { act } = useStaff();
  const { data, error, reload } = useView<AccessPage>('access', undefined, 15_000);
  const [editing, setEditing] = useState<DiscordRole | null>(null);
  const [removing, setRemoving] = useState<DiscordRole | null>(null);
  if (!data) return error ? <p className="alarm">{error}</p> : <Empty title={t('Loading')} />;
  const known = new Map(data.roles.map((role) => [role.id, role]));
  // As in Discord, highest first, and the ones Discord no longer has at the end.
  const given = [
    ...data.roles.filter((role) => data.rules[role.id]),
    ...Object.keys(data.rules).filter((id) => !known.has(id)).map((id): DiscordRole => ({ id, name: t('Deleted role {id}', { id }), color: '' })),
  ];
  const save = (role: DiscordRole, rights: Right[], done: string) =>
    act('saveAccess', { rules: { ...data.rules, [role.id]: rights } }, done).then((ok) => {
      if (ok) {
        setEditing(null);
        reload();
      }
      return ok;
    });
  const remove = removing && (
    <Ask
      title={t('Take all access from {role}?', { role: removing.name })}
      button={t('Take all access away')}
      danger
      onSend={() => save(removing, [], t('Access taken away'))}
      onClose={() => setRemoving(null)}
    >
      <p className="soft">{t('Its members keep the role in Discord, but it no longer opens anything here.')}</p>
    </Ask>
  );
  if (editing) {
    return (
      <>
        <Editor key={editing.id} role={editing} given={given} page={data} onSave={save} onRemove={() => setRemoving(editing)} onDone={() => setEditing(null)} />
        {remove}
      </>
    );
  }
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <p className="soft">
        {t('What staff may do here and in the app follows their Discord roles. Someone with several roles may do what any of them allows. Owners always have everything.')}{' '}
        {t('The highest of these roles is shown on their profile.')}
      </p>
      {!data.connected && (
        <p className="alarm">{t('RockHard Bot has not said lately who has which role, so only owners can open the staff pages right now.')}</p>
      )}
      <Choice
        label={t('Give access to a Discord role')}
        placeholder={t('Pick a role')}
        value={null}
        onChange={(id) => setEditing(known.get(id) ?? null)}
        options={data.roles.filter((role) => !data.rules[role.id]).map((role) => ({ value: role.id, label: role.name }))}
        style={{ maxWidth: '24rem' }}
      />
      <section>
        <h2>{t('Roles with access')}</h2>
        {given.length === 0 && <p className="soft">{t('No role has access yet, so only owners can open the staff pages.')}</p>}
        <div className="list">
          {given.map((role) => {
            const rights = data.rules[role.id]!;
            const preset = PRESETS.find((name) => same(rights, ACCESS_PRESETS[name]));
            return (
              <div className="entry" key={role.id} style={{ alignItems: 'center' }}>
                <span className="grow">
                  <StaffRoleName role={role} />
                  <span className="soft" style={{ display: 'block' }}>
                    {facts(
                      count(membersOf(data, role).length, '{n} member', '{n} members'),
                      preset ? t('same permissions as {preset}', { preset: t(PRESET_NAME[preset]) }) : t('{n} of {all} permissions', { n: rights.length, all: ALL_RIGHTS }),
                    )}
                  </span>
                  <span className="faint" style={{ display: 'block' }}>
                    {facts(...PAGES.filter((page) => rights.includes(RIGHT_PAGES[page][0])).map((page) => t(PAGE_NAME[page])))}
                  </span>
                </span>
                {known.has(role.id) && <Quiet onClick={() => setEditing(role)}>{t('Edit')}</Quiet>}
                <Quiet danger onClick={() => setRemoving(role)}>
                  {t('Remove')}
                </Quiet>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h2>{t('Who is staff')}</h2>
        <div className="list">
          {data.people.map((person) => (
            <Member key={person.discordId} person={person} roles={person.roleIds.flatMap((id) => known.get(id) ?? [])} />
          ))}
        </div>
      </section>
      {remove}
    </div>
  );
}

const membersOf = (page: AccessPage, role: DiscordRole): StaffMember[] => page.people.filter((person) => person.roleIds.includes(role.id));

function Member({ person, roles }: { person: StaffMember; roles: DiscordRole[] }) {
  const { openFile } = useStaff();
  return (
    <div className="entry" style={{ alignItems: 'center' }}>
      <span className="grow">
        <bdi>{person.name}</bdi>
        <span className="row wrap" style={{ gap: '.1rem .9rem', fontSize: '.92rem' }}>
          {person.owner && <StaffRoleName role={{ name: null, color: '' }} />}
          {roles.map((role) => (
            <StaffRoleName key={role.id} role={role} />
          ))}
        </span>
      </span>
      {person.playerId ? (
        <Quiet onClick={() => openFile(person.playerId!)}>{t('Open')}</Quiet>
      ) : (
        <span className="faint">{t('Never signed in to the app')}</span>
      )}
    </div>
  );
}

function Editor({ role, given, page, onSave, onRemove, onDone }: {
  role: DiscordRole;
  given: DiscordRole[];
  page: AccessPage;
  onSave: (role: DiscordRole, rights: Right[], done: string) => Promise<boolean>;
  onRemove: () => void;
  onDone: () => void;
}) {
  const saved = page.rules[role.id] ?? [];
  const [rights, setRights] = useState<Right[]>(saved);
  const [search, setSearch] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const changes = rights.filter((right) => !saved.includes(right)).length + saved.filter((right) => !rights.includes(right)).length;
  const members = membersOf(page, role);
  const others = given.filter((other) => other.id !== role.id);
  const wanted = search.trim().toLowerCase();
  const found = (page: RightPage) =>
    RIGHT_PAGES[page].filter((right) => !wanted || [RIGHT_NAME[right], PAGE_NAME[page]].some((text) => t(text).toLowerCase().includes(wanted)));
  const shown = PAGES.filter((id) => found(id).length > 0);
  const set = (id: RightPage, right: Right, on: boolean) => {
    const own: readonly Right[] = RIGHT_PAGES[id];
    // Without its page nothing on it can be used, so closing the page takes the rest away.
    setRights((old) => (on ? withPages([...old, right]) : old.filter((r) => r !== right && !(right === own[0] && own.includes(r)))));
  };
  const setAll = (id: RightPage, on: boolean) => {
    const own: readonly Right[] = RIGHT_PAGES[id];
    setRights((old) => (on ? withPages([...old, ...own]) : old.filter((r) => !own.includes(r))));
  };
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <div>
        <Quiet onClick={() => (changes > 0 ? setLeaving(true) : onDone())}>
          <ArrowLeft size="1.05rem" className="turns" /> {t('Back')}
        </Quiet>
      </div>
      <div>
        <h1>
          <StaffRoleName role={role} />
        </h1>
        {page.rules[role.id] && (
          <p className="soft">
            {members.length === 0 ? t('Nobody has this role right now.') : facts(...members.slice(0, 20).map((m) => m.name), members.length > 20 && t('and {n} more', { n: members.length - 20 }))}
          </p>
        )}
      </div>
      <div className="row wrap">
        <span className="soft">{t('Start from')}</span>
        {PRESETS.map((preset) => (
          <Quiet key={preset} aria-pressed={same(rights, ACCESS_PRESETS[preset])} onClick={() => setRights([...ACCESS_PRESETS[preset]])}>
            {t(PRESET_NAME[preset])}
          </Quiet>
        ))}
        <Quiet onClick={() => setRights([])}>{t('Nothing')}</Quiet>
      </div>
      <div className="fields">
        {others.length > 0 && (
          <Choice
            label={t('Copy from another role')}
            placeholder={t('Pick a role')}
            value={null}
            onChange={(id) => setRights([...page.rules[id]!])}
            options={others.map((other) => ({ value: other.id, label: other.name }))}
          />
        )}
        <TextBox label={t('Find a permission')} value={search} onChange={setSearch} />
      </div>
      {shown.length === 0 && <Empty title={t('No permission is called that')} />}
      <div className="staff">
        {shown.map((id) => {
          const own: readonly Right[] = RIGHT_PAGES[id];
          const on = own.filter((right) => rights.includes(right)).length;
          return (
            <section className="stack" key={id} style={{ gap: '.6rem', alignContent: 'start' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h2>
                  {t(PAGE_NAME[id])} <span className="faint num">{`${on}/${own.length}`}</span>
                </h2>
                {own.length > 1 && (
                  <Quiet bare onClick={() => setAll(id, on < own.length)}>
                    {on < own.length ? t('Turn all on') : t('Turn all off')}
                  </Quiet>
                )}
              </div>
              {found(id).map((right) => (
                <Toggle
                  key={right}
                  label={t(RIGHT_NAME[right])}
                  {...(CAREFUL.includes(right) && { hint: t('Only for people you trust a lot') })}
                  on={rights.includes(right)}
                  onChange={(next) => set(id, right, next)}
                />
              ))}
            </section>
          );
        })}
      </div>
      <div className="row wrap save-bar">
        <Action
          disabled={busy || changes === 0}
          onClick={() => {
            setBusy(true);
            void onSave(role, rights, t('Access saved')).then(() => setBusy(false));
          }}
        >
          {t('Save access')}
        </Action>
        <span className="soft">{changes > 0 ? count(changes, '{n} change not saved', '{n} changes not saved') : t('Nothing changed')}</span>
        {page.rules[role.id] && (
          <Quiet danger onClick={onRemove}>
            {t('Take all access away')}
          </Quiet>
        )}
      </div>
      {leaving && (
        <Ask title={t('Leave without saving?')} button={t('Leave without saving')} danger onSend={async () => (onDone(), true)} onClose={() => setLeaving(false)}>
          <p className="soft">{t('What you changed for {role} is lost.', { role: role.name })}</p>
        </Ask>
      )}
    </div>
  );
}
