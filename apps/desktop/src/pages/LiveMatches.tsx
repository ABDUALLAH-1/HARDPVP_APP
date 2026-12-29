import type { LiveMatch, LivePage, MatchKind, TeamIndex } from '@hardpvp/shared';
import { Avatar, Empty, Quiet, clockText, facts, mark, t, useLoad } from '@hardpvp/ui';
import { api } from '../net/api.ts';
import { openProfile } from '../state.ts';
import { useNow } from '../ui/clock.ts';

const KIND: Record<MatchKind, string> = {
  ranked: mark('Ranked'),
  casual: mark('Unranked'),
  friendly: mark('Between friends'),
  event: mark('Event'),
  war: mark('Clan war'),
  practice: mark('Practice'),
  private: mark('Private match'),
};

/** Every Match that is running, with its score. Never where somebody is: that would help the other Team. */
export function LiveMatches() {
  const { data, error, reload } = useLoad('live', () => api.get<LivePage>('/v1/live'), 5_000);
  return (
    <div className="page">
      <h1>{t('Live matches')}</h1>
      <div className="scroll">
        {!data && error && (
          <Empty title={t('Live matches did not load')}>
            <span>{error}</span>
            <Quiet onClick={reload}>{t('Try again')}</Quiet>
          </Empty>
        )}
        {data?.matches.length === 0 && (
          <Empty title={t('No match is running')}>
            <span>{t('As soon as one starts, you can follow its score here.')}</span>
          </Empty>
        )}
        <div className="list">
          {data?.matches.map((m) => (
            <Running key={m.id} match={m} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Running({ match: m }: { match: LiveMatch }) {
  const now = useNow(1_000);
  const side = (team: TeamIndex) => (
    <div className={`live-side ${team === 0 ? 'first' : ''}`}>
      {m.players
        .filter((p) => p.team === team)
        .map((p) => (
          <button type="button" className={`row ${p.alive && !p.forfeited ? '' : 'out'}`} key={p.id} onClick={() => openProfile(p.id)}>
            <Avatar src={p.avatarUrl} name={p.name} />
            <span className="cut">
              <strong>
                <bdi>{p.name}</bdi>
              </strong>
              <span className="soft num" style={{ display: 'block' }}>
                {p.forfeited ? t('Left the match') : t('Kills {kills}, deaths {deaths}', { kills: p.kills, deaths: p.deaths })}
              </span>
            </span>
          </button>
        ))}
    </div>
  );
  const starting = m.round === 0 || m.liveSince === null;
  return (
    <article className="live-match">
      {side(0)}
      <div className="live-score">
        {m.kind === 'practice' ? (
          <strong>{t('Practice')}</strong>
        ) : (
          <span className="score num">
            <bdi>
              {m.score[0]}:{m.score[1]}
            </bdi>
          </span>
        )}
        <span className="soft num">
          {facts(m.round > 0 && t('Round {n}', { n: m.round }), starting ? t('Getting ready') : clockText(Math.max(0, now - m.liveSince!)))}
        </span>
        <span className="faint">{facts(m.mode, t(KIND[m.kind]), m.arenaName)}</span>
      </div>
      {side(1)}
    </article>
  );
}
