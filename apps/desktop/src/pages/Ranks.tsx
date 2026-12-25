import {
  BARS_PER_TIER,
  HARDINET_SLOTS,
  LEVELS,
  LEVEL_LABEL,
  PLACEMENT_MATCHES,
  type Board,
  type Ladder,
  type LeaderboardPage,
  type LeaderboardRow,
  type Tier,
} from '@hardpvp/shared';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { openProfile, useApp } from '../state.ts';
import { Avatar, Body, Empty, PlayerName, Quiet, Tabs, ratio } from '../ui/bits.tsx';
import { RankIcon } from '../ui/brand.tsx';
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

  const podium = data?.rows.slice(0, 3) ?? [];
  const rest = data?.rows.slice(3) ?? [];

  const line = (row: LeaderboardRow, you: boolean) => (
    <tr key={row.player.id} className={you ? 'you' : ''} data-open>
      <td style={{ width: '3rem' }} className="score">
        {row.place}
      </td>
      <td>
        <button type="button" className="row" onClick={() => openProfile(row.player.id)}>
          <Avatar src={row.player.avatarUrl} name={row.player.name} />
          <PlayerName player={row.player} />
        </button>
      </td>
      <td className="more">
        <RankIcon rank={row.player.ranks[ladder]} size="3.2rem" named />
      </td>
      <td className="right soft more">
        {row.wins} / {row.losses}
      </td>
      <td className="right soft more">{ratio(row.kills, row.deaths)}</td>
      <td className="right">
        <strong>{shownValue(board, row.value)}</strong>
      </td>
    </tr>
  );

  if (guide) return <Guide onBack={() => setGuide(false)} />;
  return (
    <div className="board-page">
      <Podium rows={podium} board={board} ladder={ladder} />
      <div className="page">
        <div className="stack" style={{ gap: '.8rem' }}>
          <div className="row between">
            <h1>Leaderboard</h1>
            <Quiet onClick={() => setGuide(true)}>All ranks</Quiet>
          </div>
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
          {data && data.rows.length > 0 && rest.length === 0 && <p className="soft">Everyone on this list is on the podium.</p>}
          {(rest.length > 0 || outside) && (
            <table className="data">
              <thead>
                <tr>
                  <th>Place</th>
                  <th>Player</th>
                  <th className="more">Rank</th>
                  <th className="right more">Won / lost</th>
                  <th className="right more">K/D</th>
                  <th className="right">{VALUE[board]}</th>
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
                  <PlayerName player={row.player} center />
                  <span className="row" style={{ gap: '.4rem' }}>
                    <RankIcon rank={row.player.ranks[ladder]} size="3em" named />
                    <strong className="num">
                      {shownValue(board, row.value)} {VALUE[board].toLowerCase().replace('k/d', 'K/D')}
                    </strong>
                  </span>
                </>
              ) : (
                <span className="faint">Free</span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Every rank there is and what moves a player between them. */
function Guide({ onBack }: { onBack: () => void }) {
  const mine = useApp((s) => s.me?.card?.ranks);
  const here = (level: string, tier: Tier | null) =>
    (['solo', 'team'] as const).filter((l) => mine?.[l].level === level && mine[l].tier === tier).map((l) => (l === 'solo' ? '1v1' : 'Team'));
  return (
    <div className="page padded">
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
