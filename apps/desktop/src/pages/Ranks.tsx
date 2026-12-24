import type { Board, LeaderboardPage, LeaderboardRow } from '@hardpvp/shared';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { openProfile } from '../state.ts';
import { Avatar, Empty, Quiet, Tabs, ratio } from '../ui/bits.tsx';
import { RankEmblem } from '../ui/brand.tsx';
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
  solo: 'Rating',
  team: 'Rating',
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
          <RankEmblem rank={row.player.ranks[ladder]} size="2.3rem" />
          <span className="soft">{row.player.ranks[ladder].label}</span>
        </span>
      </td>
      <td className="right soft">
        {row.wins} / {row.losses}
      </td>
      <td className="right soft">{ratio(row.kills, row.deaths)}</td>
      <td className="right">
        <strong>{board === 'kd' ? row.value.toFixed(2) : row.value}</strong>
      </td>
    </tr>
  );

  return (
    <div className="page">
      <div className="row between" style={{ flexWrap: 'wrap' }}>
        <h1>Leaderboard</h1>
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
