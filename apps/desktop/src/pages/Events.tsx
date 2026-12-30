import { LEVEL_LABEL, type CommunityEvent, type EventsPage } from '@hardpvp/shared';
import { Action, BracketView, Empty, Quiet, count, dateText, facts, listText, t, useLoad } from '@hardpvp/ui';
import { Pin } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { api } from '../net/api.ts';
import { attempt, useApp } from '../state.ts';
import { StarAmount } from '../ui/stars.tsx';

const when = (at: number) => dateText(at, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

export function Events() {
  const { data, error, reload } = useLoad('events', () => api.get('/v1/events'), 20_000);
  return (
    <div className="page">
      <h1>{t('Events')}</h1>
      <div className="scroll">
        {error && !data && (
          <Empty title={t('Events did not load')}>
            <span>{error}</span>
            <Quiet onClick={reload}>{t('Try again')}</Quiet>
          </Empty>
        )}
        {data?.events.length === 0 && (
          <Empty title={t('Nothing planned right now')}>
            <span>{t('Tournaments and special nights will be announced here and on Discord.')}</span>
          </Empty>
        )}
        <div className="list">
          {data?.events.map((e) => (
            <Event key={e.id} event={e} reload={reload} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Event({ event: e, reload }: { event: CommunityEvent; reload: () => void }) {
  const { me, party } = useApp();
  const [busy, setBusy] = useState(false);
  const own = e.teams.find((team) => team.players.some((p) => p.id === me?.id));
  const step = async (name: 'join' | 'leave', done: string) => {
    setBusy(true);
    if (await attempt(api.post(`/v1/events/:id/${name}`, { params: { id: e.id } }), done)) reload();
    setBusy(false);
  };
  const size = Number(e.mode[0]);
  const ranks =
    e.minRank && e.maxRank
      ? e.minRank === e.maxRank
        ? t('Only for {rank}', { rank: LEVEL_LABEL[e.minRank] })
        : t('For {low} to {high}', { low: LEVEL_LABEL[e.minRank], high: LEVEL_LABEL[e.maxRank] })
      : e.minRank
        ? t('For {rank} and above', { rank: LEVEL_LABEL[e.minRank] })
        : e.maxRank && t('For {rank} and below', { rank: LEVEL_LABEL[e.maxRank] });
  const full = e.teams.length >= e.maxTeams;
  const inParty = party?.members.length ?? 1;
  return (
    <article className={`row event ${e.importance}`} style={e.color ? ({ '--shade': e.color } as CSSProperties) : undefined}>
      <bdi className="score" style={{ fontSize: '1.9rem', width: '5rem' }}>
        {e.mode}
      </bdi>
      <div className="grow stack" style={{ gap: '.6rem' }}>
        {e.imageUrl && <img src={e.imageUrl} alt="" draggable={false} />}
        <div>
          {e.importance === 'featured' && (
            <span className="tag">
              <Pin size=".9rem" aria-hidden /> {t('Featured')}
            </span>
          )}
          <h2>
            <bdi>{e.title}</bdi>
          </h2>
          <p className="when">
            {facts(when(e.startsAt), e.signUp && t('{teams} of {max} teams', { teams: e.teams.length, max: e.maxTeams }))}
          </p>
          {ranks && <p className="soft">{ranks}</p>}
          {e.prize && <p>{t('Prize: {prize}', { prize: e.prize })}</p>}
          {e.prizeStars > 0 && (
            <p className="row">
              {t('For each winner')} <StarAmount amount={e.prizeStars} plus />
            </p>
          )}
        </div>
        {e.description && (
          <p className="soft" style={{ maxWidth: '60ch', userSelect: 'text', whiteSpace: 'pre-wrap' }}>
            <bdi>{e.description}</bdi>
          </p>
        )}
        {e.bracket ? (
          <BracketView event={e} own={own?.id ?? null} />
        ) : (
          e.signUp && (
            <>
              <div className="row">
                {own ? (
                  <>
                    <strong>{size === 1 ? t('You are signed up') : t('Your team is signed up')}</strong>
                    <Quiet disabled={busy} onClick={() => void step('leave', t('You are not signed up any more'))}>
                      {t('Take back')}
                    </Quiet>
                  </>
                ) : (
                  <Action size="small" disabled={busy || full || inParty !== size} onClick={() => void step('join', t('Signed up'))}>
                    {full ? t('Full') : t('Sign up')}
                  </Action>
                )}
                {!own && !full && size > 1 && inParty !== size && (
                  <span className="soft">{count(size, 'Make a party of {n} first. Its leader signs the team up.', 'Make a party of {n} first. Its leader signs the team up.')}</span>
                )}
                {!own && !full && size === 1 && inParty > 1 && <span className="soft">{t('Everybody plays alone here. Leave your party first.')}</span>}
              </div>
              {e.teams.length > 0 && <Teams event={e} />}
            </>
          )
        )}
      </div>
    </article>
  );
}

function Teams({ event }: { event: CommunityEvent }) {
  return (
    <details>
      <summary className="link">{t('Who takes part')}</summary>
      <ul className="stack" style={{ gap: '.2rem', margin: '.5rem 0 0', padding: 0, listStyle: 'none' }}>
        {event.teams.map((team) => (
          <li key={team.id}>
            <bdi>{team.players.length === 1 ? team.name : `${team.name}: ${listText(team.players.map((p) => p.name))}`}</bdi>
          </li>
        ))}
      </ul>
    </details>
  );
}
