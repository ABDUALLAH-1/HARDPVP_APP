import React, { useId } from 'react';
import { WORDMARK } from './wordmark.js';

const DEEP = '#004AAD';
const ICE = '#5DE0E6';
// Traced from the HARDPVP brand files; the app uses the same shape (packages/shared/src/brand.ts).
const MARK_POINTS =
  '639,1143 762,887 557,887 432,1143 17,1143 444,257 862,255 737,517 848,708 1067,256 1483,255 1054,1144';

export function BotMark({ height = 28, className = '' }: { height?: number; className?: string }) {
  const gradient = `rh-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      height={height}
      width={(height * 1466) / 889}
      viewBox="17 255 1466 889"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <linearGradient id={gradient}>
        <stop stopColor={DEEP} />
        <stop offset="1" stopColor={ICE} />
      </linearGradient>
      <polygon points={MARK_POINTS} fill={`url(#${gradient})`} />
    </svg>
  );
}

/** HARDPVP as the website and the app write it. */
export function Wordmark({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { viewBox, transform, h, path } = WORDMARK;
  return (
    <svg className={className} viewBox={viewBox} role="img" aria-label="HARDPVP">
      <linearGradient id={`${id}h`}>
        <stop stopColor={DEEP} />
        <stop offset="1" stopColor={ICE} />
      </linearGradient>
      <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="0" y1="23200" x2="0" y2="0">
        <stop offset=".25" stopColor={ICE} />
        <stop offset=".85" stopColor={DEEP} />
      </linearGradient>
      <g transform={transform}>
        <path d={h} fill={`url(#${id}h)`} />
        <path d={path} fill={`url(#${id}t)`} />
      </g>
    </svg>
  );
}
