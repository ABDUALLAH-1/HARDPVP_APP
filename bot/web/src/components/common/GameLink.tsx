import { useEffect, useState } from 'react';
import { Card } from '@heroui/react';
import { Gamepad2, TriangleAlert } from 'lucide-react';
import type { GameStatus } from '@rockhard/shared';
import { tx } from '../../i18n/tx.js';
import { apiFetch } from '../../lib/api.js';
import { useAuth } from '../../lib/authContext.js';

/** Whether RockHard Bot can reach the app, and how many Players are in this server. */
export function GameLink({ page }: { page: 'players' | 'ranks' }) {
  const { activeGuildId } = useAuth();
  const [status, setStatus] = useState<GameStatus | null>(null);

  useEffect(() => {
    if (!activeGuildId) return;
    apiFetch<GameStatus>(`/api/v1/guilds/${activeGuildId}/${page}/status`, { silent: true })
      .then(setStatus)
      .catch(() => null);
  }, [activeGuildId, page]);

  if (!status) return null;
  if (!status.connected) {
    return (
      <Card className="border border-warning/40 bg-warning/10" role="alert">
        <Card.Content className="flex items-start gap-2 text-sm">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p>{tx('RockHard Bot has not reached the HARDPVP app yet. Until then nobody gets a role or loses one.')}</p>
        </Card.Content>
      </Card>
    );
  }
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Gamepad2 className="h-4 w-4 shrink-0 text-accent" />
      {tx('Linked to the HARDPVP app. {here} of {players} Players are in this server.', {
        here: status.here,
        players: status.players,
      })}
    </p>
  );
}
