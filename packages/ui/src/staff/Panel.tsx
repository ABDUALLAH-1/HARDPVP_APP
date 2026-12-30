import type { AdminOverview } from '@hardpvp/shared';
import { Search, Settings2, ShieldUser, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Empty, Quiet, Tabs } from '../bits.tsx';
import { TextBox } from '../controls.tsx';
import { t } from '../texts.ts';
import { useLoad } from '../useLoad.ts';
import { useSettled } from '../useSettled.ts';
import { Access } from './Access.tsx';
import { Community } from './Community.tsx';
import { FightRulesEditor } from './FightRules.tsx';
import { StaffContext, type Staff, type StaffHost } from './host.ts';
import { Live } from './Live.tsx';
import { Logs } from './Logs.tsx';
import { Maps } from './Maps.tsx';
import { PlayerFilePage } from './PlayerFile.tsx';
import { Found, Players } from './Players.tsx';
import { Reports } from './Reports.tsx';
import { AntiCheatRules, GameRules, MatchRules } from './Rules.tsx';
import { ServerRules, TeamRules } from './ServerRules.tsx';
import { SetupCheck } from './SetupCheck.tsx';
import { Shop } from './Shop.tsx';
import { Team } from './Team.tsx';
import { STAFF_TABS, opens, staffTabs, type StaffTab } from './tabs.ts';

const PAGES: Record<StaffTab, () => ReactNode> = {
  live: Live,
  players: Players,
  reports: Reports,
  community: Community,
  team: Team,
  log: Logs,
  game: GameRules,
  server: ServerRules,
  'anti-cheat': AntiCheatRules,
  'team-rules': TeamRules,
  matchmaking: MatchRules,
  'fight-rules': FightRulesEditor,
  maps: Maps,
  shop: Shop,
  check: SetupCheck,
  access: Access,
};

/** The staff pages. Give `tab` where the page around it already has the tabs. `end` stands next to them. */
export function StaffPanel({ host, tab: fixed, end }: { host: StaffHost; tab?: StaffTab; end?: ReactNode }) {
  const [picked, setPicked] = useState<StaffTab | null>(null);
  const tab = fixed ?? picked ?? staffTabs(host.access)[0]?.id ?? 'live';
  const menu = STAFF_TABS.find(({ id }) => id === tab)!.menu;
  const tabs = staffTabs(host.access, menu);
  const other = staffTabs(host.access, menu === 'staff' ? 'settings' : 'staff')[0];
  /** The file stays with the tab it was opened from, so picking another tab closes it. */
  const [file, setFile] = useState<{ tab: StaffTab; playerId: string } | null>(null);
  const [text, setText] = useState('');
  const query = useSettled(text.trim(), 250);
  const { data, error, reload } = useLoad('overview', () => host.see<AdminOverview>('overview'), 2_000);
  const can: Staff['can'] = (right) => host.access.includes(right);
  const open = (next: StaffTab) => {
    setPicked(next);
    setFile(null);
    setText('');
  };
  const openFile = (playerId: string) => {
    setFile({ tab, playerId });
    setText('');
  };

  const act: Staff['act'] = async (action, input, done) => {
    try {
      await host.run(action, input);
      if (done) host.notify('good', done);
      return true;
    } catch (failure) {
      host.notify('bad', failure instanceof Error ? failure.message : t('Something went wrong. Try again.'));
      return false;
    } finally {
      reload();
    }
  };

  const waiting = data ? data.open.reports + (can('appeals') ? data.open.appeals : 0) : 0;
  const Page = PAGES[tab];
  const finder = can('players') && (
    <TextBox
      className="finder"
      name={t('Find a player')}
      placeholder={t('Name, ID, Discord username or Discord ID')}
      icon={<Search size="1.1rem" aria-hidden />}
      value={text}
      onChange={setText}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !text) return;
        // The overlay would close too.
        event.stopPropagation();
        setText('');
      }}
    />
  );
  return (
    <div className="page">
      <div className="stack" style={{ gap: '.6rem' }}>
        {fixed === undefined && (
          <div className="row between wrap">
            <h1>{menu === 'staff' ? t('Staff') : t('Server settings')}</h1>
            <div className="row wrap panel-tools">
              {finder}
              {other && (
                <Quiet onClick={() => open(other.id)}>
                  {menu === 'staff' ? <Settings2 size="1.1rem" aria-hidden /> : <ShieldUser size="1.1rem" aria-hidden />}
                  {menu === 'staff' ? t('Server settings') : t('Staff')}
                </Quiet>
              )}
              {end}
            </div>
          </div>
        )}
        {fixed === undefined ? (
          <Tabs
            label={t('Staff pages')}
            value={tab}
            options={tabs.map(({ id, label }) => [id, t(label), id === 'reports' ? waiting : 0] as const)}
            onChange={open}
          />
        ) : (
          finder
        )}
      </div>
      <div className="scroll">
        {!opens(host.access, tab) ? (
          <Empty title={t('Your Discord roles do not open this page.')} />
        ) : data ? (
          <StaffContext value={{ host, data, can, act, openFile }}>
            {error && <p className="alarm">{error}</p>}
            {text && query && (
              <section className="stack">
                <div className="row between">
                  <h2>{t('Players found')}</h2>
                  <Quiet bare aria-label={t('Close the search')} onClick={() => setText('')}>
                    <X size="1.1rem" aria-hidden />
                  </Quiet>
                </div>
                <Found query={query} />
              </section>
            )}
            {/* Hidden, not gone: a half-written change survives a search. */}
            <div hidden={!!text && !!query}>
              {file?.tab === tab ? <PlayerFilePage key={file.playerId} playerId={file.playerId} onBack={() => setFile(null)} /> : <Page />}
            </div>
          </StaffContext>
        ) : (
          <Empty title={error ? t('The staff page did not load') : t('Loading')}>
            {error && <span>{error}</span>}
            {error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
          </Empty>
        )}
      </div>
    </div>
  );
}
