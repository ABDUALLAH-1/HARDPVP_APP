import type { MatchDetail, PlayerCard, TeamIndex } from '@hardpvp/shared';
import { Avatar, Empty, Quiet, barsText, clockText, dateText, facts, listText, mark, t, useLoad } from '@hardpvp/ui';
import { ArrowLeft, Flag } from 'lucide-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { openMatch, openProfile, useApp } from '../state.ts';
import { ReportPlayer } from '../ui/ReportPlayer.tsx';
import { BARS_WHY } from '../ui/ranks.tsx';
import { ShareMatch } from '../share/ShareMatch.tsx';

const ENDED: Record<MatchDetail['reason'], string | null> = {
  score: null,
  forfeit: mark('The other side left or gave up.'),
  admin: mark('Staff ended this match.'),
  void: mark('This match was cancelled and counts for nothing.'),
};

/** One Match that is over: who played, what happened in each Round, and a way to report somebody with proof. */
export function MatchPage({ id }: { id: string }) {
  const myId = useApp((s) => s.me?.id);
  const { data, error, reload } = useLoad(id, () => api.get<{ match: MatchDetail }>(`/v1/matches/${id}`));
  const [reporting, setReporting] = useState<Pick<PlayerCard, 'id' | 'name'> | null>(null);
  const m = data?.match;
  const back = (
    <Quiet bare style={{ justifySelf: 'start' }} onClick={() => openMatch(null)}>
      <ArrowLeft className="turns" size="1.1rem" /> {t('Back')}
    </Quiet>
  );
  if (!m) {
    return (
      <div className="padded stack">
        {back}
        <Empty title={error ? t('This match did not load') : t('Loading match')}>
          {error && <span>{error}</span>}
          {error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
        </Empty>
      </div>
    );
  }
  const me = m.players.find((p) => p.id === myId);
  const first: TeamIndex = me?.team ?? 0;
  const second: TeamIndex = first === 0 ? 1 : 0;
  const players = (team: TeamIndex) => m.players.filter((p) => p.team === team);
  const names = (team: TeamIndex) => listText(players(team).map((p) => p.name));
  const nameOf = (playerId: string) => m.players.find((p) => p.id === playerId)?.name ?? '?';
  const ended = ENDED[m.reason];

  const side = (team: TeamIndex) => (
    <section className="stack" style={{ gap: '.2rem' }}>
      <h2 className={m.winner === team ? 'brand-text' : ''} style={{ justifySelf: 'start' }}>{m.winner === null ? t('No winner') : m.winner === team ? t('Won') : t('Lost')}</h2>
      {players(team).map((p) => (
        <div className="entry" key={p.id}>
          <Avatar src={p.avatarUrl} name={p.name} size="2.75rem" />
          <div className="grow">
            <button type="button" className="cut" style={{ fontWeight: 700 }} onClick={() => openProfile(p.id)}>
              <bdi>{p.name}</bdi>
            </button>
            <p className="soft num">{facts(t('Kills {kills}, deaths {deaths}', { kills: p.kills, deaths: p.deaths }), p.forfeited && t('Left the match'), !!p.bars && barsText(p.bars))}</p>
            {p.id === myId && p.why && <p className="faint">{t(BARS_WHY[p.why])}</p>}
          </div>
          {me && p.id !== myId && (
            <Quiet bare onClick={() => setReporting(p)}>
              <Flag size="1.1rem" /> {t('Report')}
            </Quiet>
          )}
        </div>
      ))}
    </section>
  );

  return (
    <div className="page">
      {back}
      <header className="match-head">
        {m.arenaImage && <img src={m.arenaImage} alt="" draggable={false} />}
        <span className="score num">
          <bdi>
            {m.score[first]}:{m.score[second]}
          </bdi>
        </span>
        <div>
          <strong>{m.arenaName}</strong>
          <p className="soft num">
            {facts(
              m.friendly ? t('{mode} between friends', { mode: m.mode }) : m.ranked ? t('{mode} ranked', { mode: m.mode }) : t('{mode} unranked', { mode: m.mode }),
              dateText(m.endedAt),
              clockText(m.durationMs),
            )}
          </p>
          {ended && <p className="soft">{t(ended)}</p>}
        </div>
        {m.winner !== null && (
          <span style={{ marginInlineStart: 'auto' }}>
            <ShareMatch id={m.id} />
          </span>
        )}
      </header>
      <div className="scroll stack" style={{ gap: '1.5rem' }}>
        <div className="halves">
          {side(first)}
          {side(second)}
        </div>
        <section>
          <h2>{t('Rounds')}</h2>
          {m.rounds.length === 0 && <p className="soft">{t('No round was finished.')}</p>}
          <ol className="list rounds num">
            {m.rounds.map((r) => (
              <li className="entry" key={r.number}>
                <span className="score">{r.number}</span>
                <div className="grow">
                  <strong>{r.winner === null ? t('Nobody won this round') : t('{names} won', { names: names(r.winner) })}</strong>
                  {r.kills.map((k, i) => (
                    <p className="soft" key={i}>
                      {t('{killer} killed {victim}', { killer: nameOf(k.killerId), victim: nameOf(k.victimId) })}
                    </p>
                  ))}
                </div>
                <span className="faint">{clockText(r.durationMs)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {reporting && <ReportPlayer players={[reporting]} matchId={m.id} onClose={() => setReporting(null)} />}
    </div>
  );
}
