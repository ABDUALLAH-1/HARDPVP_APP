import { BRAND, type Level, type Rank, type Tier } from '@hardpvp/shared';
import { useId, type CSSProperties } from 'react';
import { UNPLACED_SVG, rankSvg } from './rank-art.ts';

interface ShapeProps {
  className?: string;
  /** `brand` uses the logo gradient, anything else is a plain colour. */
  fill?: string;
}

export function Mark({ className, fill = 'brand' }: ShapeProps) {
  const id = useId();
  return (
    <svg className={className} viewBox={BRAND.mark.viewBox} aria-hidden>
      {fill === 'brand' && (
        <linearGradient id={id}>
          <stop stopColor={BRAND.deep} />
          <stop offset="1" stopColor={BRAND.ice} />
        </linearGradient>
      )}
      <polygon points={BRAND.mark.points} fill={fill === 'brand' ? `url(#${id})` : fill} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  const id = useId();
  const { viewBox, transform, h, path } = BRAND.wordmark;
  return (
    <svg className={className} viewBox={viewBox} role="img" aria-label="HARDPVP">
      <linearGradient id={`${id}h`}>
        <stop stopColor={BRAND.deep} />
        <stop offset="1" stopColor={BRAND.ice} />
      </linearGradient>
      <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0">
        <stop offset=".25" stopColor={BRAND.ice} />
        <stop offset=".85" stopColor={BRAND.deep} />
      </linearGradient>
      <g transform={transform}>
        <path d={h} fill={`url(#${id}h)`} />
        <path d={path} fill={`url(#${id}t)`} />
      </g>
    </svg>
  );
}

/** The star that trails through the wordmark. Marks the best player of a match and the HARD rank. */
export function Star({ className, fill = BRAND.ice }: ShapeProps) {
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
    <img src={iconUrl(rank.level, rank.tier)} alt={named ? rank.label : ''} draggable={false} style={{ width: size, height: size, flex: 'none', display: 'block' }} />
  );
}

/** The bars of this tier, cut at the logo's angle. The empty ones are the wins still to go. */
export function RankBars({ rank, className = '' }: { rank: Rank; className?: string }) {
  return (
    <span className={`bars ${className}`} role="img" aria-label={`${rank.filled} of ${rank.size} bars`}>
      {Array.from({ length: rank.size }, (_, i) => (
        <i key={i} className={i < rank.filled ? 'full' : ''} style={{ '--i': i } as CSSProperties} />
      ))}
    </span>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** What it takes to reach the rank above. */
export function nextRankText(rank: Rank): string {
  if (rank.placementsLeft > 0) return `${count(rank.placementsLeft, 'match', 'matches')} until your first rank`;
  if (rank.next) return `${count(rank.next.bars, 'win', 'wins')} to ${rank.next.label}`;
  return 'One of the best ten';
}
