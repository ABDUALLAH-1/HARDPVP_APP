import { LEVELS, LEVEL_LABEL, barsAt, rankOf } from '@hardpvp/shared';
import { count, dateText, t } from '@hardpvp/ui';
import { useState, type PointerEvent } from 'react';

type Point = { at: number; bars: number };

const nameOf = (bars: number): string => rankOf({ bars, played: Infinity }).label;

const tiers = () => LEVELS.flatMap((level) => (level === 'hardinet' ? [] : ([1, 2, 3] as const).map((tier) => ({ bars: barsAt(level, tier), name: nameOf(barsAt(level, tier)) }))));
const tops = () => LEVELS.map((level) => ({ bars: barsAt(level, 1), name: LEVEL_LABEL[level] }));
/** Where a rank begins, as lines across the chart. Every tier while those fit, whole levels when they do not. */
function steps(low: number, high: number) {
  const inside = (all: { bars: number; name: string }[]) => all.filter(({ bars }) => bars > low && bars < high);
  const close = inside(tiers());
  return close.length <= 4 ? close : inside(tops());
}

/** How the bars went over the last ranked matches, against the ranks they stand for. */
export function RankChart({ points }: { points: readonly Point[] }) {
  const [near, setNear] = useState<number | null>(null);
  const all = points.map((p) => p.bars);
  const low = Math.min(...all) - 2;
  const high = Math.max(...all) + 2;
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (bars: number) => 100 - ((bars - low) / (high - low)) * 100;
  const shown = near ?? points.length - 1;
  const point = points[shown]!;
  const last = points.at(-1)!;
  const change = last.bars - points[0]!.bars;
  const find = (e: PointerEvent<HTMLDivElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    setNear(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - left) / width) * (points.length - 1)))));
  };
  return (
    <figure className="chart">
      <figcaption className="row between num">
        <strong>
          <bdi>{nameOf(point.bars)}</bdi>
        </strong>
        <span className="soft">{near === null ? count(points.length, 'Your last match', 'The last {n} matches') : dateText(point.at)}</span>
      </figcaption>
      <div
        className="plot"
        dir="ltr"
        role="img"
        tabIndex={0}
        aria-label={t('From {from} to {to}', { from: nameOf(last.bars - change), to: nameOf(last.bars) })}
        onPointerMove={find}
        onPointerLeave={() => setNear(null)}
        onBlur={() => setNear(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (step) setNear(Math.max(0, Math.min(points.length - 1, shown + step)));
        }}
      >
        {steps(low, high).map(({ bars, name }) => (
          <span className="rung" key={bars} style={{ top: `${y(bars)}%` }}>
            {name}
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={points.map((p, i) => `${x(i)},${y(p.bars)}`).join(' ')} />
        </svg>
        {near !== null && <i className="hair" style={{ left: `${x(shown)}%` }} />}
        <i className="point" style={{ left: `${x(shown)}%`, top: `${y(point.bars)}%` }} />
      </div>
    </figure>
  );
}
