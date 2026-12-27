import { Quiet, t } from '@hardpvp/ui';
import { StaffPanel, type StaffHost } from '@hardpvp/ui/staff';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import type { ReactNode } from 'react';
import { attempt, notify, openProfile, useApp } from '../state.ts';

/** The staff panel, asking the backend as the player who is signed in here. */
export default function Staff({ end }: { end?: ReactNode }) {
  const me = useApp((s) => s.me)!;
  const dashboard = useApp((s) => s.links?.dashboard);
  const host: StaffHost = {
    access: me.access,
    robloxId: me.roblox?.id ?? null,
    see: (view, query) => api.get(`/v1/admin/see/${view}?${new URLSearchParams(query)}`),
    run: (action, input) => api.staff(action, input),
    notify: (tone, title) => notify({ tone, title }),
    openLink: (url) => void attempt(platform.openUrl(url)),
    openProfile: (id) => {
      openProfile(id);
      // In the overlay, profiles are in the menu.
      if (platform.surface === 'overlay') useApp.setState({ open: 'menu' });
    },
  };
  return (
    <StaffPanel
      host={host}
      end={
        <>
          {dashboard && <Quiet onClick={() => void attempt(platform.openUrl(dashboard))}>{t('Dashboard')}</Quiet>}
          {end}
        </>
      }
    />
  );
}
