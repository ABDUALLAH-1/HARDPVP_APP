import type { AdminOverview } from '@hardpvp/shared';
import { useState, type ReactNode } from 'react';
import { Empty, Quiet, Tabs } from '../bits.tsx';
import { t } from '../texts.ts';
import { useLoad } from '../useLoad.ts';
import { Access } from './Access.tsx';
import { Clans } from './Clans.tsx';
import { Events } from './Events.tsx';
import { StaffContext, type Staff, type StaffHost } from './host.ts';
import { Live } from './Live.tsx';
import { Logs } from './Logs.tsx';
import { Maps } from './Maps.tsx';
import { PlayerFilePage } from './PlayerFile.tsx';
import { Players } from './Players.tsx';
import { Reports } from './Reports.tsx';
import { Rules, SetupCheck } from './Rules.tsx';
import { Shop } from './Shop.tsx';
import { STAFF_TABS, staffTabs, type StaffTab } from './tabs.ts';

const PAGES: Record<StaffTab, () => ReactNode> = {
  live: Live,
  players: Players,
  reports: Reports,
  events: Events,
  clans: Clans,
  shop: Shop,
  log: Logs,
  maps: Maps,
  rules: Rules,
  check: SetupCheck,
  access: Access,
};

/** The staff pages. Give `tab` where the page around it already has the tabs. `end` stands next to them. */
export function StaffPanel({ host, tab: fixed, end }: { host: StaffHost; tab?: StaffTab; end?: ReactNode }) {
  const [picked, setPicked] = useState<StaffTab | null>(null);
  const tabs = staffTabs(host.access);
  const tab = fixed ?? picked ?? tabs[0]?.id ?? 'live';
  /** The file stays with the tab it was opened from, so picking another tab closes it. */
  const [file, setFile] = useState<{ tab: StaffTab; playerId: string } | null>(null);
  const { data, error, reload } = useLoad('overview', () => host.see<AdminOverview>('overview'), 2_000);
  const can: Staff['can'] = (right) => host.access.includes(right);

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
  const allowed = can(STAFF_TABS.find((entry) => entry.id === tab)!.right);
  return (
    <div className="page">
      {fixed === undefined && (
        <div className="row between wrap">
          <h1>{t('Staff')}</h1>
          <Tabs
            label={t('Staff pages')}
            value={tab}
            options={tabs.map(({ id, label }) => [id, t(label), id === 'reports' ? waiting : 0] as const)}
            onChange={(next) => {
              setPicked(next);
              setFile(null);
            }}
          />
          {end}
        </div>
      )}
      <div className="scroll">
        {!allowed ? (
          <Empty title={t('Your Discord roles do not open this page.')} />
        ) : data ? (
          <StaffContext value={{ host, data, can, act, openFile: (playerId) => setFile({ tab, playerId }) }}>
            {error && <p className="alarm">{error}</p>}
            {file?.tab === tab ? <PlayerFilePage key={file.playerId} playerId={file.playerId} onBack={() => setFile(null)} /> : <Page />}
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
