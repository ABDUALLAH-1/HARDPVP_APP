import type { Ladder, PlayerTrends } from '@hardpvp/shared';
import { count, facts, t, useLoad } from '@hardpvp/ui';
import { api } from '../net/api.ts';
import { RankChart } from '../ui/RankChart.tsx';

const share = (won: number, played: number): string => `${Math.round((won / played) * 100)}%`;

/** How somebody's rank went, where they win most, and how they do against you. */
export function Trends({ playerId, mine }: { playerId: string; mine: boolean }) {
  const { data } = useLoad(playerId, async () => (await api.get<{ trends: PlayerTrends }>(`/v1/players/${playerId}/trends`)).trends);
  if (!data) return null;
  const ladders = (['solo', 'team'] as const satisfies Ladder[]).filter((key) => data.bars[key].length >= 3);
  const maps = data.arenas.filter((a) => a.played >= 3).sort((a, b) => b.wins / b.played - a.wins / a.played || b.played - a.played);
  return (
    <>
      {data.versus && !mine && (
        <p style={{ fontSize: '1.1rem' }} className="num">
          {t('You against them:')}{' '}
          <strong>
            {facts(count(data.versus.wins, '{n} win', '{n} wins'), count(data.versus.losses, '{n} loss', '{n} losses'))}
          </strong>
        </p>
      )}
      {ladders.length > 0 && (
        <section>
          <h2>{t('How the rank went')}</h2>
          <div className="ladders">
            {ladders.map((key) => (
              <div key={key}>
                <span className="soft">{key === 'solo' ? '1v1' : t('2v2 and 3v3')}</span>
                <RankChart points={data.bars[key]} />
              </div>
            ))}
          </div>
        </section>
      )}
      {maps.length > 0 && (
        <section>
          <h2>{t('Best maps')}</h2>
          <ol className="maps num">
            {maps.slice(0, 5).map((a) => (
              <li key={a.name}>
                <bdi className="cut">{a.name}</bdi>
                <span className="soft">{count(a.played, '{n} match', '{n} matches')}</span>
                <span className="share" aria-hidden>
                  <i style={{ width: share(a.wins, a.played) }} />
                </span>
                <strong>{t('{share} won', { share: share(a.wins, a.played) })}</strong>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
