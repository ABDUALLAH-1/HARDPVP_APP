import type { CommunityEvent } from '@hardpvp/shared';
import type { ReactNode } from 'react';
import { count, t } from './texts.ts';

/** The knockout of an Event. `under` adds something below one place in it, such as the buttons of staff. */
export function BracketView({ event, own, under }: { event: CommunityEvent; own?: string | null; under?: (round: number, index: number) => ReactNode }) {
  if (!event.bracket) return null;
  const names = new Map(event.teams.map((team) => [team.id, team.name]));
  const rounds = event.bracket.length;
  const title = (matches: number, round: number) =>
    round === rounds - 1 ? t('Final') : round === rounds - 2 ? t('Semi-finals') : count(matches * 2, 'Last {n}', 'Last {n}');
  return (
    <div className="bracket">
      {event.bracket.map((matches, round) => (
        <section key={round}>
          <h3>{title(matches.length, round)}</h3>
          {matches.map((match, index) => (
            <div className="bout" key={index}>
              {match.teams.map((team, side) => (
                <span key={side} className={match.winner === null ? '' : match.winner === team ? 'through' : 'out'}>
                  <bdi className="cut" style={team !== null && team === own ? { fontWeight: 750 } : undefined}>
                    {team ? (names.get(team) ?? t('Unknown')) : round === 0 ? t('Nobody') : t('Not known yet')}
                  </bdi>
                  {match.score && <span className="num">{match.score[side]}</span>}
                </span>
              ))}
              {event.playing[`${round}:${index}`] && <span className="soft">{t('Being played now')}</span>}
              {under?.(round, index)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
