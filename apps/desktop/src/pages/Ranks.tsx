import {
  barsPerTier,
  LEVELS,
  LEVEL_LABEL,
  rules,
  type BestWeekPage,
  type Board,
  type Ladder,
  type LeaderboardPage,
  type LeaderboardRow,
  type Tier,
} from '@hardpvp/shared';
import { Avatar, Body, Empty, Person, PlayerName, Quiet, Tabs, barsText, count, facts, listText, mark, ratio, t, useLoad } from '@hardpvp/ui';
import { Crown } from 'lucide-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { openProfile, useApp } from '../state.ts';
import { useNow } from '../ui/clock.ts';
import { RankIcon } from '../ui/ranks.tsx';

const BOARDS: readonly (readonly [Board, string])[] = [
  ['solo', mark('1v1 rank')],
  ['team', mark('Team rank')],
  ['wins', mark('Wins')],
  ['kills', mark('Kills')],
  ['kd', mark('K/D')],
  ['streak', mark('Win streak')],
  ['street', mark('Street kills')],
];
const VALUE: Record<Board, string> = {
  solo: mark('Bars'),
  team: mark('Bars'),
  wins: mark('Wins'),
  kills: mark('Kills'),
  kd: mark('K/D'),
  streak: mark('Best streak'),
  street: mark('Street kills'),
};
const inWords: Record<Board, (n: number) => string> = {
  solo: (n) => count(n, '{n} bar', '{n} bars'),
  team: (n) => count(n, '{n} bar', '{n} bars'),
  wins: (n) => count(n, '{n} win', '{n} wins'),
  kills: (n) => count(n, '{n} kill', '{n} kills'),
  kd: (n) => t('{ratio} K/D', { ratio: n.toFixed(2) }),
  streak: (n) => count(n, '{n} win in a row', '{n} wins in a row'),
  street: (n) => count(n, '{n} street kill', '{n} street kills'),
};
const NOBODY: Record<Board, () => string> = {
  solo: () => count(rules.placementMatches, 'Play {n} ranked 1v1 match to be the first name here.', 'Play {n} ranked 1v1 matches to be the first name here.'),
  team: () => count(rules.placementMatches, 'Play {n} ranked 2v2 or 3v3 match to be the first name here.', 'Play {n} ranked 2v2 or 3v3 matches to be the first name here.'),
  wins: () => t('The first win of any match puts you here.'),
  kills: () => t('The first kill in any match puts you here.'),
  kd: () => count(rules.boardKills, 'You need {n} kill in matches to appear here.', 'You need {n} kills in matches to appear here.'),
  streak: () => t('Win two matches in a row to appear here.'),
  street: () => t('Kills outside matches count here and never move your rank.'),
};

export function Ranks() {
  const [board, setBoard] = useState<Board>('solo');
  const [guide, setGuide] = useState(false);
  const [week, setWeek] = useState(false);
  const best = useLoad('week', () => api.get<BestWeekPage>('/v1/week'), 60_000).data;
  const { data, error, reload } = useLoad(board, () => api.get<LeaderboardPage>(`/v1/leaderboard/${board}`), 20_000);
  const ladder = board === 'team' ? 'team' : 'solo';
  const outside = data?.you && !data.rows.some((r) => r.player.id === data.you!.player.id) ? data.you : null;

  const podium = data?.rows.slice(0, 3) ?? [];
  const rest = data?.rows.slice(3) ?? [];

  const line = (row: LeaderboardRow, you: boolean) => (
    <tr key={row.player.id} className={you ? 'you' : ''} data-open>
      <td style={{ width: '3rem' }} className="score">
        {row.place}
      </td>
      <td>
        <button type="button" className="row" onClick={() => openProfile(row.player.id)}>
          <Avatar src={row.player.avatarUrl} name={row.player.name} frame={row.player.look?.frame} />
          <PlayerName player={row.player} dressed />
        </button>
      </td>
      <td>
        <RankIcon rank={row.player.ranks[ladder]} size="3.2rem" named />
      </td>
      <td className="right soft">
        <bdi>
          {row.wins} / {row.losses}
        </bdi>
      </td>
      <td className="right soft">{ratio(row.kills, row.deaths)}</td>
      <td className="right">
        <strong>{shownValue(board, row.value)}</strong>
      </td>
    </tr>
  );

  if (week && best) return <Week page={best} onBack={() => setWeek(false)} />;
  if (guide) return <Guide onBack={() => setGuide(false)} />;
  return (
    <div className="board-page">
      <Podium rows={podium} board={board} ladder={ladder} />
      <div className="page">
        <div className="stack" style={{ gap: '.8rem' }}>
          <div className="row between">
            <h1>{t('Leaderboard')}</h1>
            <Quiet onClick={() => setGuide(true)}>{t('All ranks')}</Quiet>
          </div>
          {best && (
            <div className="row best-week">
              <Crown size="1.5rem" color="var(--ice)" aria-hidden />
              {best.last ? (
                <button type="button" className="row grow" onClick={() => openProfile(best.last!.player.id)}>
                  <Avatar src={best.last.player.avatarUrl} name={best.last.player.name} frame={best.last.player.look?.frame} />
                  <span>
                    <span className="soft" style={{ display: 'block' }}>
                      {t('Player of the Week')}
                    </span>
                    <strong className="num">{facts(best.last.player.name, barsText(best.last.bars), count(best.last.matches, '{n} match', '{n} matches'))}</strong>
                  </span>
                </button>
              ) : (
                <span className="grow">{t('Nobody was Player of the Week last week.')}</span>
              )}
              <Quiet onClick={() => setWeek(true)}>{t('This week')}</Quiet>
            </div>
          )}
          <Tabs label={t('Leaderboards')} value={board} options={BOARDS.map(([key, text]) => [key, t(text)] as const)} onChange={setBoard} />
        </div>
        <div className="scroll">
          {error && !data && (
            <Empty title={t('The leaderboard did not load')}>
              <span>{error}</span>
              <Quiet onClick={reload}>{t('Try again')}</Quiet>
            </Empty>
          )}
          {data && data.rows.length === 0 && (
            <Empty title={t('Nobody is here yet')}>
              <span>{NOBODY[board]()}</span>
            </Empty>
          )}
          {data && data.rows.length > 0 && rest.length === 0 && <p className="soft">{t('Everyone on this list is on the podium.')}</p>}
          {(rest.length > 0 || outside) && (
            <table className="data">
              <thead>
                <tr>
                  <th>{t('Place')}</th>
                  <th>{t('Player')}</th>
                  <th>{t('Rank')}</th>
                  <th className="right">{t('Won / lost')}</th>
                  <th className="right">{t('K/D')}</th>
                  <th className="right">{t(VALUE[board])}</th>
                </tr>
              </thead>
              <tbody>
                {rest.map((row) => line(row, row.player.id === data?.you?.player.id))}
                {outside && line(outside, true)}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

const shownValue = (board: Board, value: number): string => (board === 'kd' ? value.toFixed(2) : String(value));

/** The best three with their whole avatar. Second stands left of the first and third right. */
function Podium({ rows, board, ladder }: { rows: LeaderboardRow[]; board: Board; ladder: Ladder }) {
  return (
    <div className="podium">
      {[1, 0, 2].map((i) => {
        const row = rows[i];
        return (
          <div key={i} className={`place${i + 1}`}>
            {row && <Body src={row.player.bodyUrl} height={i === 0 ? '20em' : '16.5em'} />}
            <button type="button" className="step" disabled={!row} onClick={() => row && openProfile(row.player.id)}>
              <span className="score">{i + 1}</span>
              {row ? (
                <>
                  <PlayerName player={row.player} center dressed />
                  <span className="row" style={{ gap: '.4rem' }}>
                    <RankIcon rank={row.player.ranks[ladder]} size="3em" named />
                    <strong className="num">
                      {inWords[board](row.value)}
                    </strong>
                  </span>
                </>
              ) : (
                <span className="faint">{t('Free')}</span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Who is ahead in the week that is running, and what it takes. */
function Week({ page, onBack }: { page: BestWeekPage; onBack: () => void }) {
  const now = useNow(60_000);
  const days = Math.max(1, Math.ceil((page.endsAt - now) / 86_400_000));
  return (
    <div className="page padded">
      <div>
        <div className="row" style={{ gap: '1.2rem' }}>
          <h1>{t('Player of the Week')}</h1>
          <Quiet onClick={onBack}>{t('Back to the leaderboard')}</Quiet>
        </div>
        <p className="soft" style={{ maxWidth: '60ch' }}>
          {count(rules.bestWeekMatches, 'Win the most bars from Monday to Monday. {n} ranked match is enough to take part.', 'Win the most bars from Monday to Monday. You need at least {n} ranked matches.')}{' '}
          {count(days, '{n} day left.', '{n} days left.')}
        </p>
      </div>
      <div className="scroll">
        {page.leaders.length === 0 && (
          <Empty title={t('Nobody is ahead yet')}>
            <span>{t('Everybody still has a chance.')}</span>
          </Empty>
        )}
        <div className="list" style={{ maxWidth: '44rem' }}>
          {page.leaders.map((row, i) => (
            <div className="row" key={row.player.id}>
              <span className="score num" style={{ minWidth: '2.2rem' }}>
                {i + 1}
              </span>
              <span className="grow">
                <Person
                  dressed
                  player={row.player}
                  onOpen={() => openProfile(row.player.id)}
                  detail={facts(count(row.matches, '{n} match', '{n} matches'), count(row.wins, '{n} win', '{n} wins'))}
                  end={<strong className="num">{barsText(row.bars)}</strong>}
                />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Every rank there is and what moves a player between them. */
function Guide({ onBack }: { onBack: () => void }) {
  const mine = useApp((s) => s.me?.card?.ranks);
  const here = (level: string, tier: Tier | null) =>
    (['solo', 'team'] as const).filter((l) => mine?.[l].level === level && mine[l].tier === tier).map((l) => (l === 'solo' ? '1v1' : t('Team')));
  return (
    <div className="page padded">
      <div className="row" style={{ gap: '1.2rem' }}>
        <h1>{t('All ranks')}</h1>
        <Quiet onClick={onBack}>{t('Back to the leaderboard')}</Quiet>
      </div>
      <div className="scroll stack" style={{ gap: '.8rem' }}>
        <div className="levels">
          {LEVELS.map((level) => (
            <section key={level} className={level}>
              <h2>{LEVEL_LABEL[level]}</h2>
              {level === 'hardinet' ? (
                <figure>
                  <RankIcon rank={{ level, tier: null, label: 'HARDINET' }} size="11rem" named />
                  <figcaption>{listText(here(level, null))}</figcaption>
                </figure>
              ) : (
                ([3, 2, 1] as const).map((tier) => (
                  <figure key={tier}>
                    <RankIcon rank={{ level, tier, label: `${LEVEL_LABEL[level]} ${'I'.repeat(tier)}` }} size="5.1rem" named />
                    <figcaption>{listText(here(level, tier))}</figcaption>
                  </figure>
                ))
              )}
              <span className="soft">{level === 'hardinet' ? t('The best {n}', { n: rules.hardinetSlots }) : count(barsPerTier()[level], '{n} bar a tier', '{n} bars a tier')}</span>
            </section>
          ))}
        </div>
        <ul className="rules">
          <li>{t('Your first {n} ranked matches place you in Bronze or Silver.', { n: rules.placementMatches })}</li>
          <li>{t('A win fills one bar and a loss empties one. Fill them all to move up.')}</li>
          <li>{t('Play above your rank and you climb faster: a win fills 2 bars and a loss costs nothing.')}</li>
          <li>{t('Play far below your rank and a loss costs 2 bars.')}</li>
          {rules.bronzeSafe && <li>{t('In Bronze a loss never costs a bar.')}</li>}
          <li>{t('1v1 has its own rank. 2v2 and 3v3 share one.')}</li>
        </ul>
      </div>
    </div>
  );
}
