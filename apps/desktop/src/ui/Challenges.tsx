import type { PlayerCard, PresenceState } from '@hardpvp/shared';
import { Person, Quiet, clockText, t } from '@hardpvp/ui';
import { live } from '../net/live.ts';
import { attempt, openProfile, useApp } from '../state.ts';
import { useNow } from './clock.ts';

/** Asks somebody for a 1v1 without the Queue. Only there when both of you could play right now. */
export function ChallengeButton({ player, presence }: { player: PlayerCard; presence: PresenceState }) {
  const { me, match, challenges } = useApp();
  if (presence !== 'ingame' || !me?.inServer || match || challenges.sent) return null;
  return (
    <Quiet onClick={() => void attempt(live.ask({ t: 'challenge.send', playerId: player.id }), t('You challenged {name}', { name: player.name }))}>
      {t('Challenge to a 1v1')}
    </Quiet>
  );
}

/** The challenges that wait for an answer, to you and from you. */
export function Challenges() {
  const { received, sent } = useApp((s) => s.challenges);
  const now = useNow(1_000);
  if (!sent && received.length === 0) return null;
  return (
    <div>
      <h2>{t('1v1 challenges')}</h2>
      <div className="list">
        {received.map(({ player, expiresAt }) => (
          <Person
            key={player.id}
            player={player}
            onOpen={() => openProfile(player.id)}
            detail={<span className="soft num">{t('Wants to fight you. {time} left', { time: clockText(expiresAt - now) })}</span>}
            end={
              <span className="row" style={{ gap: '.35rem' }}>
                <Quiet onClick={() => void attempt(live.ask({ t: 'challenge.accept', playerId: player.id }))}>{t('Fight')}</Quiet>
                <Quiet bare onClick={() => void attempt(live.ask({ t: 'challenge.decline', playerId: player.id }))}>
                  {t('Decline')}
                </Quiet>
              </span>
            }
          />
        ))}
        {sent && (
          <Person
            player={sent.player}
            onOpen={() => openProfile(sent.player.id)}
            detail={<span className="soft num">{t('Has not answered yet. {time} left', { time: clockText(sent.expiresAt - now) })}</span>}
            end={
              <Quiet bare onClick={() => void attempt(live.ask({ t: 'challenge.cancel' }))}>
                {t('Take back')}
              </Quiet>
            }
          />
        )}
      </div>
    </div>
  );
}
