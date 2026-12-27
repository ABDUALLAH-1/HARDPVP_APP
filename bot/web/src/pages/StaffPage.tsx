import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { toast } from '@heroui/react';
import { STAFF_TABS, opens } from '@hardpvp/ui';
import { StaffPanel, type StaffHost } from '@hardpvp/ui/staff';
import { AppShell } from '../components/layout/AppShell.js';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/authContext.js';
import { tx } from '../i18n/tx.js';

/** The staff pages of the app, for a browser or a phone. The bot passes every question on to the backend of the app. */
export function StaffPage() {
  const { guildId, tab: slug } = useParams();
  const { guildSummary, guildLoading, lang } = useAuth();
  const game = guildSummary?.game;

  const host = useMemo<StaffHost | null>(() => {
    if (!game) return null;
    const url = `/api/v1/guilds/${guildId}/game`;
    const options = { silent: true, headers: { 'X-Language': lang } };
    return {
      access: game.access,
      robloxId: game.robloxId,
      openLink: (url) => void window.open(url, '_blank', 'noopener,noreferrer'),
      see: (view, query) => apiFetch(`${url}/see/${view}?${new URLSearchParams(query)}`, options),
      run: (action, input) =>
        apiFetch(`${url}/do/${action}`, { ...options, method: 'POST', body: JSON.stringify(input) }),
      notify: (tone, title) => (tone === 'good' ? toast.success(title) : toast.danger(title)),
    };
  }, [game, guildId, lang]);

  const tab = STAFF_TABS.find((entry) => entry.id === slug);
  if (!tab || (game && !opens(game.access, tab.id))) return <Navigate to={`/dashboard/${guildId}`} replace />;
  return (
    <AppShell>
      {host ? (
        <div className="hp rh-game">
          <StaffPanel host={host} tab={tab.id} />
        </div>
      ) : (
        <p className="py-16 text-muted">
          {guildLoading ? tx('Loading RockHard Bot...') : tx('The dashboard did not load. Reload the page.')}
        </p>
      )}
    </AppShell>
  );
}
