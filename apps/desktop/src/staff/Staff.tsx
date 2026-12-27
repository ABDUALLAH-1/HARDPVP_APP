import { Quiet, t } from '@hardpvp/ui';
import { StaffPanel, type StaffHost } from '@hardpvp/ui/staff';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, notify, openProfile, useApp } from '../state.ts';

/** The staff panel, asking the backend as the player who is signed in here. */
export default function Staff() {
  const me = useApp((s) => s.me)!;
  const dashboard = useApp((s) => s.links?.dashboard);
  const host: StaffHost = {
    access: me.access,
    robloxId: me.roblox?.id ?? null,
    see: (view, query) => api.get(`/v1/admin/see/${view}?${new URLSearchParams(query)}`),
    run: (action, input) => api.staff(action, input),
    notify: (tone, title) => notify({ tone, title }),
    openProfile,
  };
  return <StaffPanel host={host} end={dashboard && <Quiet onClick={() => void attempt(platform.openUrl(dashboard))}>{t('Dashboard')}</Quiet>} />;
}
