import { BRAND, type Rank, type Tier } from '@hardpvp/shared';
import { useId } from 'react';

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

const FILLED: Record<Tier, number> = { bronze: 1, silver: 2, gold: 3, platinum: 4, diamond: 5, master: 6, hard: 6 };
const BARS = 6;

/**
 * Six bars cut at the logo's angle, one more filled for every tier.
 * HARD swaps them for the logo itself.
 */
export function RankEmblem({ rank, size = '3rem' }: { rank: Rank; size?: string }) {
  const id = useId();
  if (rank.tier === 'hard') {
    return (
      <span role="img" aria-label="HARD" style={{ display: 'inline-grid', width: size, placeItems: 'center', flex: 'none' }}>
        <Mark />
      </span>
    );
  }
  const filled = rank.tier ? FILLED[rank.tier] : 0;
  const width = 9;
  const height = 48;
  const lean = height * 0.482;
  return (
    <svg viewBox="0 0 100 48" role="img" aria-label={rank.label} style={{ width: size, flex: 'none', display: 'block' }}>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="100">
        <stop stopColor={BRAND.deep} />
        <stop offset="1" stopColor={BRAND.ice} />
      </linearGradient>
      {Array.from({ length: BARS }, (_, i) => {
        const x = i * (width + 4.4);
        return (
          <polygon
            key={i}
            points={`${x + lean},0 ${x + lean + width},0 ${x + width},${height} ${x},${height}`}
            fill={i < filled ? `url(#${id})` : 'rgba(255,255,255,.16)'}
          />
        );
      })}
    </svg>
  );
}
