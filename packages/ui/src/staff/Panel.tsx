import { roleAtLeast, type AdminOverview, type Role } from '@hardpvp/shared';
import { useState, type ReactNode } from 'react';
import { Empty, Quiet, Tabs } from '../bits.tsx';
import { t } from '../texts.ts';
import { useLoad } from '../useLoad.ts';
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
import { STAFF_TABS, type StaffTab } from './tabs.ts';

const PAGES: Record<StaffTab, () => ReactNode> = {
  live: Live,
  players: Players,
  reports: Reports,
  events: Events,
  clans: Clans,
  log: Logs,
  maps: Maps,
  rules: Rules,
  check: SetupCheck,
};

/** The staff pages. Give `tab` where the page around it already has the tabs. `end` stands next to them. */
export function StaffPanel({ host, tab: fixed, end }: { host: StaffHost; tab?: StaffTab; end?: ReactNode }) {
  const [picked, setPicked] = useState<StaffTab>('live');
  const tab = fixed ?? picked;
  /** The file stays with the tab it was opened from, so picking another tab closes it. */
  const [file, setFile] = useState<{ tab: StaffTab; playerId: string } | null>(null);
  const { data, error, reload } = useLoad('overview', () => host.see<AdminOverview>('overview'), 2_000);
  const can = (needed: Role) => roleAtLeast(host.role, needed);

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

  const waiting = data ? data.open.reports + (can('moderator') ? data.open.appeals : 0) : 0;
  const Page = PAGES[tab];
  const allowed = can(STAFF_TABS.find((entry) => entry.id === tab)!.role);
  return (
    <div className="page">
      {fixed === undefined && (
        <div className="row between wrap">
          <h1>{t('Staff')}</h1>
          <Tabs
            label={t('Staff pages')}
            value={tab}
            options={STAFF_TABS.filter((entry) => can(entry.role)).map(({ id, label }) => [id, t(label), id === 'reports' ? waiting : 0] as const)}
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
          <Empty title={t('Your staff role does not include this page.')} />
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
