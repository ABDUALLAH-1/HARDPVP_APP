import {
  BARS_PER_TIER,
  HARDINET_SLOTS,
  LEVELS,
  LEVEL_LABEL,
  PLACEMENT_MATCHES,
  type Board,
  type LeaderboardPage,
  type LeaderboardRow,
  type Tier,
} from '@hardpvp/shared';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { openProfile, useApp } from '../state.ts';
import { Avatar, Empty, Quiet, Tabs, ratio } from '../ui/bits.tsx';
import { RankBars, RankIcon } from '../ui/brand.tsx';
import { useLoad } from '../ui/useLoad.ts';

const BOARDS: readonly (readonly [Board, string])[] = [
  ['solo', '1v1 rank'],
  ['team', 'Team rank'],
  ['wins', 'Wins'],
  ['kills', 'Kills'],
  ['kd', 'K/D'],
  ['streak', 'Win streak'],
  ['street', 'Street kills'],
];
const VALUE: Record<Board, string> = {
  solo: 'Bars',
  team: 'Bars',
  wins: 'Wins',
  kills: 'Kills',
  kd: 'K/D',
  streak: 'Best streak',
  street: 'Street kills',
};
const NOBODY: Record<Board, string> = {
  solo: 'Play five ranked 1v1 matches to be the first name here.',
  team: 'Play five ranked 2v2 or 3v3 matches to be the first name here.',
  wins: 'The first win of any match puts you here.',
  kills: 'The first kill in any match puts you here.',
  kd: 'You need 20 kills in matches to appear here.',
  streak: 'Win two matches in a row to appear here.',
  street: 'Kills outside matches count here and never move your rank.',
};

export function Ranks() {
  const [board, setBoard] = useState<Board>('solo');
  const [guide, setGuide] = useState(false);
  const { data, error, reload } = useLoad(board, () => api.get<LeaderboardPage>(`/v1/leaderboard/${board}`), 20_000);
  const ladder = board === 'team' ? 'team' : 'solo';
  const outside = data?.you && !data.rows.some((r) => r.player.id === data.you!.player.id) ? data.you : null;

  const line = (row: LeaderboardRow, you: boolean) => (
    <tr key={row.player.id} className={you ? 'you' : ''} data-open>
      <td style={{ width: '3.4rem' }} className="score">
        {row.place}
      </td>
      <td>
        <button type="button" className="row" onClick={() => openProfile(row.player.id)}>
          <Avatar src={row.player.avatarUrl} name={row.player.name} size="2.1rem" />
          <strong>{row.player.name}</strong>
        </button>
      </td>
      <td>
        <span className="row" style={{ gap: '.6rem' }}>
          <RankIcon rank={row.player.ranks[ladder]} size="2.8rem" />
          <span className="soft">{row.player.ranks[ladder].label}</span>
        </span>
      </td>
      <td className="right soft">
        {row.wins} / {row.losses}
      </td>
      <td className="right soft">{ratio(row.kills, row.deaths)}</td>
      <td className="right">
        {board === ladder ? (
          <span className="row" style={{ justifyContent: 'end' }}>
            {row.player.ranks[ladder].level !== 'hardinet' && <RankBars rank={row.player.ranks[ladder]} className="short" />}
            <strong style={{ width: '2.4rem' }}>{row.value}</strong>
          </span>
        ) : (
          <strong>{board === 'kd' ? row.value.toFixed(2) : row.value}</strong>
        )}
      </td>
    </tr>
  );

  if (guide) return <Guide onBack={() => setGuide(false)} />;
  return (
    <div className="page">
      <div className="row between" style={{ flexWrap: 'wrap' }}>
        <span className="row" style={{ gap: '1.2rem' }}>
          <h1>Leaderboard</h1>
          <Quiet onClick={() => setGuide(true)}>All ranks</Quiet>
        </span>
        <Tabs label="Leaderboards" value={board} options={BOARDS} onChange={setBoard} />
      </div>
      <div className="scroll">
        {error && !data && (
          <Empty title="The leaderboard did not load">
            <span>{error}</span>
            <Quiet onClick={reload}>Try again</Quiet>
          </Empty>
        )}
        {data && data.rows.length === 0 && (
          <Empty title="Nobody is here yet">
            <span>{NOBODY[board]}</span>
          </Empty>
        )}
        {data && data.rows.length > 0 && (
          <table className="data">
            <thead>
              <tr>
                <th>Place</th>
                <th>Player</th>
                <th>Rank</th>
                <th className="right">Won / lost</th>
                <th className="right">K/D</th>
                <th className="right">{VALUE[board]}</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => line(row, row.player.id === data.you?.player.id))}
              {outside && line(outside, true)}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/** Every rank there is and what moves a player between them. */
function Guide({ onBack }: { onBack: () => void }) {
  const mine = useApp((s) => s.me?.card?.ranks);
  const here = (level: string, tier: Tier | null) =>
    (['solo', 'team'] as const).filter((l) => mine?.[l].level === level && mine[l].tier === tier).map((l) => (l === 'solo' ? '1v1' : 'Team'));
  return (
    <div className="page">
      <div className="row" style={{ gap: '1.2rem' }}>
        <h1>All ranks</h1>
        <Quiet onClick={onBack}>Back to the leaderboard</Quiet>
      </div>
      <div className="scroll stack" style={{ gap: '.8rem' }}>
        <div className="levels">
          {LEVELS.map((level) => (
            <section key={level} className={level}>
              <h2>{LEVEL_LABEL[level]}</h2>
              {level === 'hardinet' ? (
                <figure>
                  <RankIcon rank={{ level, tier: null, label: 'HARDINET' }} size="11rem" named />
                  <figcaption>{here(level, null).join(' and ')}</figcaption>
                </figure>
              ) : (
                ([3, 2, 1] as const).map((tier) => (
                  <figure key={tier}>
                    <RankIcon rank={{ level, tier, label: `${LEVEL_LABEL[level]} ${'I'.repeat(tier)}` }} size="5.1rem" named />
                    <figcaption>{here(level, tier).join(' and ')}</figcaption>
                  </figure>
                ))
              )}
              <span className="soft">{level === 'hardinet' ? `The best ${HARDINET_SLOTS}` : `${BARS_PER_TIER[level]} bars a tier`}</span>
            </section>
          ))}
        </div>
        <ul className="rules">
          <li>Your first {PLACEMENT_MATCHES} ranked matches place you between Bronze and Gold.</li>
          <li>A win fills one bar and a loss empties one. Fill them all to move up.</li>
          <li>From the third win in a row on, every win fills two bars.</li>
          <li>Beating a side a whole level above you fills one bar more. Losing to them costs nothing.</li>
          <li>In Bronze a loss never costs a bar.</li>
          <li>1v1 has its own rank. 2v2 and 3v3 share one.</li>
        </ul>
      </div>
    </div>
  );
}
