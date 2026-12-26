import { roleAtLeast, type AdminOverview, type Role } from '@hardpvp/shared';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, useApp } from '../state.ts';
import { Empty, Quiet, Tabs } from '../ui/bits.tsx';
import { useLoad } from '../ui/useLoad.ts';
import { Live } from './Live.tsx';
import { Maps } from './Maps.tsx';
import { Players } from './Players.tsx';
import { EventsEditor, Log, Rules, SetupCheck } from './Rules.tsx';

type Tab = 'live' | 'players' | 'maps' | 'rules' | 'check' | 'events' | 'log';
const TABS: [Tab, string, Role][] = [
  ['live', 'Live', 'helper'],
  ['players', 'Players', 'helper'],
  ['maps', 'Maps', 'admin'],
  ['rules', 'Rules', 'admin'],
  ['check', 'Setup check', 'admin'],
  ['events', 'Events', 'admin'],
  ['log', 'Log', 'admin'],
];

export interface StaffProps {
  data: AdminOverview;
  can: (role: Role) => boolean;
  /** Runs a staff action and refreshes the screen. */
  act: (action: string, body: unknown, done?: string) => Promise<boolean>;
}

export default function Staff() {
  const role = useApp((s) => s.me?.role) ?? 'player';
  const dashboard = useApp((s) => s.links?.dashboard);
  const [tab, setTab] = useState<Tab>('live');
  const { data, error, reload } = useLoad('overview', () => api.get<AdminOverview>('/v1/admin/see/overview'), 1_500);
  const can = (needed: Role) => roleAtLeast(role, needed);
  const act: StaffProps['act'] = async (action, body, done) => {
    const ok = await attempt(api.staff(action, body), done);
    reload();
    return ok;
  };
  const props = data && { data, can, act };
  return (
    <div className="page">
      <div className="row between">
        <h1>Staff</h1>
        <Tabs label="Staff pages" value={tab} options={TABS.filter(([, , needed]) => can(needed)).map(([key, label]) => [key, label] as const)} onChange={setTab} />
        {dashboard && <Quiet onClick={() => void attempt(platform.openUrl(dashboard))}>Dashboard</Quiet>}
      </div>
      <div className="scroll">
        {!props && (
          <Empty title={error ? 'The staff page did not load' : 'Loading'}>
            {error && <span>{error}</span>}
            {error && <Quiet onClick={reload}>Try again</Quiet>}
          </Empty>
        )}
        {props && tab === 'live' && <Live {...props} />}
        {props && tab === 'players' && <Players {...props} />}
        {props && tab === 'maps' && <Maps {...props} />}
        {props && tab === 'rules' && <Rules {...props} />}
        {props && tab === 'check' && <SetupCheck {...props} />}
        {props && tab === 'events' && <EventsEditor {...props} />}
        {props && tab === 'log' && <Log />}
      </div>
    </div>
  );
}
