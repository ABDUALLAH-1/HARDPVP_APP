import React, { useId } from 'react';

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

export function BotLogo({ height = 22 }: { height?: number }) {
  return (
    <span dir="ltr" className="inline-flex items-center gap-2.5 select-none text-foreground">
      <BotMark height={height} />
      <span className="rh-name hidden text-lg leading-none min-[440px]:inline">RockHard Bot</span>
    </span>
  );
}
