import { BRAND } from '@hardpvp/brand';
import type { BarsReason, Level, Rank, Tier } from '@hardpvp/shared';
import { count, mark, rankText, t } from '@hardpvp/ui';
import type { CSSProperties } from 'react';
import { UNPLACED_SVG, rankSvg } from '@hardpvp/brand/ranks';

/** The star that trails through the wordmark. Marks the best player of a match and the HARD rank. */
export function Star({ className, fill = BRAND.ice }: { className?: string; fill?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden style={{ width: '1.1em', height: '1.1em' }}>
      <polygon fill={fill} points="58,2 65,36 98,42 69,58 75,93 50,69 20,86 34,56 6,36 41,34" />
    </svg>
  );
}

const drawn = new Map<string, string>();
/** Every icon is drawn once and then shared by all places that show it. */
function iconUrl(level: Level | null, tier: Tier | null): string {
  const key = `${level}${tier}`;
  let url = drawn.get(key);
  if (!url) {
    url = `data:image/svg+xml,${encodeURIComponent(level ? rankSvg(level, tier ?? 3) : UNPLACED_SVG)}`;
    drawn.set(key, url);
  }
  return url;
}

/** Pass `named` where the name of the rank is not written next to it. */
export function RankIcon({ rank, size = '3rem', named = false }: { rank: Pick<Rank, 'level' | 'tier' | 'label'>; size?: string; named?: boolean }) {
  return (
    <img src={iconUrl(rank.level, rank.tier)} alt={named ? rankText(rank) : ''} draggable={false} style={{ width: size, height: size, flex: 'none', display: 'block' }} />
  );
}

/** The bars of this tier, cut at the logo's angle. The empty ones are the wins still to go. */
export function RankBars({ rank, className = '' }: { rank: Rank; className?: string }) {
  return (
    <span className={`bars ${className}`} role="img" aria-label={t('{filled} of {size} bars', { filled: rank.filled, size: rank.size })}>
      {Array.from({ length: rank.size }, (_, i) => (
        <i key={i} className={i < rank.filled ? 'full' : ''} style={{ '--i': i } as CSSProperties} />
      ))}
    </span>
  );
}

/** Why a Match moved the Bars by something else than one. */
export const BARS_WHY: Record<BarsReason, string> = {
  placed: mark('Your first rank starts low on purpose, so you can climb from here.'),
  above: mark('You play above your rank, so you climb faster.'),
  shield: mark('You play above your rank, so this loss costs nothing.'),
  bronze: mark('In Bronze a loss never costs a bar.'),
  below: mark('You play below your rank, so a loss costs 2 bars.'),
};

/** What it takes to reach the rank above. */
export function nextRankText(rank: Rank): string {
  if (rank.placementsLeft > 0) return count(rank.placementsLeft, '{n} match until your first rank', '{n} matches until your first rank');
  if (rank.next) return count(rank.next.bars, '{n} win to {rank}', '{n} wins to {rank}', { rank: rank.next.label });
  return t('One of the best ten');
}
