import { ACCESS_PRESETS, RIGHT_PAGES, withPages, type AccessPage, type AccessPreset, type DiscordRole, type Right, type RightPage } from '@hardpvp/shared';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Action, Empty, Quiet } from '../bits.tsx';
import { Choice, Toggle } from '../controls.tsx';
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

/** Which Discord role may do what. Only owners see this page. */
export function Access() {
  const { data, error, reload } = useView<AccessPage>('access', undefined, 15_000);
  const [editing, setEditing] = useState<DiscordRole | null>(null);
  if (!data) return error ? <p className="alarm">{error}</p> : <Empty title={t('Loading')} />;
  if (editing) {
    return (
      <Editor
        key={editing.id}
        role={editing}
        page={data}
        onDone={() => {
          setEditing(null);
          reload();
        }}
      />
    );
  }
  const known = new Map(data.roles.map((role) => [role.id, role]));
  const given = Object.keys(data.rules).map((id): DiscordRole => known.get(id) ?? { id, name: t('Deleted role {id}', { id }), color: '' });
  const others = data.roles.filter((role) => !data.rules[role.id]);
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <p className="soft">
        {t('What staff may do here and in the app follows their Discord roles. Someone with several roles may do what any of them allows. Owners always have everything.')}
      </p>
      {!data.connected && (
        <p className="alarm">{t('RockHard Bot has not said lately who has which role, so only owners can open the staff pages right now.')}</p>
      )}
      <Choice
        label={t('Give access to a Discord role')}
        placeholder={t('Pick a role')}
        value={null}
        onChange={(id) => setEditing(known.get(id) ?? null)}
        options={others.map((role) => ({ value: role.id, label: role.name }))}
        style={{ maxWidth: '24rem' }}
      />
      <section>
        <h2>{t('Roles with access')}</h2>
        {given.length === 0 && <p className="soft">{t('No role has access yet, so only owners can open the staff pages.')}</p>}
        <div className="list">
          {given.map((role) => (
            <div className="entry" key={role.id} style={{ alignItems: 'center' }}>
              <span className="grow">
                <strong style={role.color ? { color: role.color } : undefined}>
                  <bdi>{role.name}</bdi>
                </strong>
                <span className="soft" style={{ display: 'block' }}>
                  {facts(
                    count(data.members[role.id] ?? 0, '{n} member', '{n} members'),
                    ...PAGES.filter((page) => data.rules[role.id]!.includes(RIGHT_PAGES[page][0])).map((page) => t(PAGE_NAME[page])),
                  )}
                </span>
              </span>
              <Quiet onClick={() => setEditing(role)}>{t('Edit')}</Quiet>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Editor({ role, page, onDone }: { role: DiscordRole; page: AccessPage; onDone: () => void }) {
  const { act } = useStaff();
  const [rights, setRights] = useState<Right[]>(page.rules[role.id] ?? []);
  const save = (next: Right[], done: string) =>
    void act('saveAccess', { rules: { ...page.rules, [role.id]: next } }, done).then((ok) => ok && onDone());
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <div>
        <Quiet onClick={onDone}>
          <ArrowLeft size="1.05rem" className="turns" /> {t('Back')}
        </Quiet>
      </div>
      <h1>
        <bdi>{role.name}</bdi>
      </h1>
      <div className="row wrap">
        <span className="soft">{t('Start from')}</span>
        {(Object.keys(ACCESS_PRESETS) as AccessPreset[]).map((preset) => (
          <Quiet key={preset} onClick={() => setRights([...ACCESS_PRESETS[preset]])}>
            {t(PRESET_NAME[preset])}
          </Quiet>
        ))}
        <Quiet onClick={() => setRights([])}>{t('Nothing')}</Quiet>
      </div>
      <div className="staff">
        {PAGES.map((id) => {
          const [open, ...rest]: readonly Right[] = RIGHT_PAGES[id];
          return (
            <section className="stack" key={id} style={{ gap: '.6rem', alignContent: 'start' }}>
              <h2>{t(PAGE_NAME[id])}</h2>
              {[open!, ...rest].map((right) => (
                <Toggle
                  key={right}
                  label={t(RIGHT_NAME[right])}
                  on={rights.includes(right)}
                  // Without its page nothing on it can be used, so closing the page takes the rest away.
                  onChange={(on) =>
                    setRights((old) => (on ? withPages([...old, right]) : old.filter((r) => r !== right && !(right === open && rest.includes(r)))))
                  }
                />
              ))}
            </section>
          );
        })}
      </div>
      <div className="row">
        <Action onClick={() => save(rights, t('Access saved'))}>{t('Save access')}</Action>
        {page.rules[role.id] && (
          <Quiet danger onClick={() => save([], t('Access taken away'))}>
            {t('Take all access away')}
          </Quiet>
        )}
      </div>
    </div>
  );
}
