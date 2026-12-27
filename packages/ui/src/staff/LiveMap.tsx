import type { AdminPlayerRow, CountyMap as County, MapPlace, MapSpots, Point } from '@hardpvp/shared';
import { distance } from '@hardpvp/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { Avatar, Quiet, clockText } from '../bits.tsx';
import { CountyMap, PlayerDot } from '../CountyMap.tsx';
import { facts, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { InServer, appState } from './Players.tsx';

/** The map with everything that lies on it. Its pictures and places never change while the panel is open. */
export function useCounty() {
  const county = useView<County>('county');
  const spots = useView<MapSpots>('spots', undefined, 30_000);
  return { county: county.data, spots: spots.data, error: county.error, reload: spots.reload };
}

/** The postal code a point belongs to. */
export function postalAt(places: MapPlace[], point: Point): string | null {
  let best: { name: string; away: number } | null = null;
  for (const place of places) {
    if (place.kind !== 'postal') continue;
    const away = distance(place, point);
    if (!best || away < best.away) best = { name: place.name, away };
  }
  return best?.name ?? null;
}

/** Everybody in the Game Server where ER:LC last reported them, and the Arenas with the score of their Match. */
export function LiveMap({ picked, onPick, onKick }: { picked: string | null; onPick: (robloxId: string | null) => void; onKick: (player: AdminPlayerRow) => void }) {
  const { data, can, openFile } = useStaff();
  const { county, spots, error } = useCounty();
  const [following, setFollowing] = useState(false);
  if (!county) return <p className={error ? 'alarm' : 'soft'}>{error ?? t('Loading')}</p>;
  const seen = data.players.filter((p) => p.location);
  const player = data.players.find((p) => p.robloxId === picked);
  const inMatch = new Map(data.matches.flatMap((m) => m.players.map((p) => [p.id, { ...p, match: m }] as const)));
  const scores = Object.fromEntries(data.matches.flatMap((m) => (m.arena ? [[m.arena.id, `${m.score[0]}:${m.score[1]}`]] : [])));
  return (
    <section className="stack" style={{ gap: '.6rem' }}>
      <CountyMap
        county={county}
        spots={spots}
        live={scores}
        follow={following ? player?.location : null}
        onUnfollow={() => setFollowing(false)}
        onPick={() => onPick(null)}
      >
        {seen.map((p) => {
          const fighting = p.playerId ? inMatch.get(p.playerId) : undefined;
          return (
            <PlayerDot
              key={p.robloxId}
              at={p.location!}
              name={p.robloxName}
              src={p.avatarUrl}
              tone={fighting ? `${fighting.team === 0 ? 'first' : 'second'} ${fighting.alive ? '' : 'down'}` : ''}
              picked={p.robloxId === picked}
              onOpen={() => onPick(p.robloxId)}
            />
          );
        })}
      </CountyMap>
      {player ? (
        <div className="county-card">
          <div className="row wrap">
            <Avatar src={player.avatarUrl} name={player.robloxName} />
            <span className="grow">
              <strong>
                <bdi>{player.robloxName}</bdi>
              </strong>
              <span className="soft" style={{ display: 'block' }}>
                {facts(appState(player), player.location?.label)}
              </span>
            </span>
            <span className="deeds-row">
              {player.location && <Quiet onClick={() => setFollowing(!following)}>{following ? t('Stop following') : t('Follow')}</Quiet>}
              {player.playerId && can('players') && <Quiet onClick={() => openFile(player.playerId!)}>{t('Open file')}</Quiet>}
              <InServer player={player} onKick={() => onKick(player)} />
              <Quiet bare aria-label={t('Close')} onClick={() => onPick(null)}>
                <X size="1.1rem" aria-hidden />
              </Quiet>
            </span>
          </div>
        </div>
      ) : (
        <p className="soft num">
          {seen.length === 0 && t('Nobody in the server has a position yet.')}
          {seen.length > 0 && data.api.ageMs !== null && t('Positions from {time} ago. Click a player to see more.', { time: clockText(data.api.ageMs) })}
        </p>
      )}
    </section>
  );
}
