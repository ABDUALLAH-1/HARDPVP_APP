import { useId, type CSSProperties } from 'react';
import { BRAND } from './index.ts';

interface ShapeProps {
  className?: string;
  style?: CSSProperties;
  /** `brand` uses the logo gradient, anything else is a plain colour. */
  fill?: string;
}

/** The H on its own. */
export function Mark({ className, style, fill = 'brand' }: ShapeProps) {
  const id = useId();
  return (
    <svg className={className} style={style} viewBox={BRAND.mark.viewBox} aria-hidden="true">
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

/** HARDPVP, written out. */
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
