/** PROTOTYPE, throwaway. Hard Gems: every step has its own colour and its own cut, on a 160 by 160 board. */
type P = readonly [number, number];
/** A facet and how much light it returns, 0 to 1. */
type Facet = readonly [readonly P[], number];

const at = (degrees: number, radius: number): P => [Math.sin((degrees * Math.PI) / 180) * radius, -Math.cos((degrees * Math.PI) / 180) * radius];
const by = ([x, y]: P, size: number): P => [x * size, y * size];
const mean = (points: readonly P[]): P => [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
/** Lit from the top left. The spread makes neighbours differ, which is what sparkles. */
const lit = (points: readonly P[], spread: number): number => {
  const [x, y] = mean(points);
  const length = Math.hypot(x, y) || 1;
  return Math.min(1, Math.max(0, 0.5 - ((x * 0.55 + y * 0.83) / length) * 0.34 + spread));
};

/** A brilliant cut in any outline of an even number of points. */
function brilliant(outline: readonly P[], tableSize = 0.54): Facet[] {
  const n = outline.length / 2;
  const o = (i: number) => outline[(i + outline.length) % outline.length]!;
  const mid = (i: number) => by(o(2 * i + 1), 0.8);
  const table = (i: number) => by(o(2 * i), tableSize);
  const facets: Facet[] = [];
  const add = (points: P[], spread: number) => facets.push([points, lit(points, spread)]);
  for (let i = 0; i < n; i++) {
    add([o(2 * i), o(2 * i + 1), mid(i)], -0.2);
    add([o(2 * i + 1), o(2 * i + 2), mid(i)], -0.02);
    add([o(2 * i), mid(i), table(i), mid(i - 1)], i % 2 ? 0.08 : -0.06);
    add([mid(i), table(i), table(i + 1)], 0.24);
    // What the back of the stone throws forward through the table, so its light comes from the other side.
    const half = by(mean([table(i), table(i + 1)]), 0.52);
    const back = 1 - lit([table(i), table(i + 1)], 0);
    facets.push([[table(i), table(i + 1), half], back + 0.12]);
    facets.push([[table(i), half, [0, 0]], i % 2 ? 0.92 : 0.3]);
    facets.push([[table(i + 1), half, [0, 0]], i % 2 ? 0.55 : 0.12]);
  }
  return facets;
}
/** Long steps down to a table, as emeralds are cut. */
function stepped(outline: readonly P[], steps: readonly number[]): Facet[] {
  const facets: Facet[] = [];
  steps.slice(1).forEach((size, s) =>
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      const face = [by(p, steps[s]!), by(q, steps[s]!), by(q, size), by(p, size)];
      facets.push([face, lit(face, [-0.14, 0.12, -0.04][s % 3]!)]);
    }),
  );
  const last = steps.at(-1)!;
  const [a, b, c, d, e, f, g, h] = outline.map((p) => by(p, last)) as [P, P, P, P, P, P, P, P];
  facets.push([[a, b, c, g, h], 0.82], [[c, d, e, f, g], 0.42], [[b, c, g, f], 0.62]);
  return facets;
}

const QUARTZ: Facet[] = [
  [[[-8, -66], [-30, -30], [-10, -22]], 0.8],
  [[[-8, -66], [-10, -22], [14, -26]], 1],
  [[[-8, -66], [14, -26], [30, -36]], 0.45],
  [[[-30, -30], [-10, -22], [-12, 42], [-32, 30]], 0.62],
  [[[-10, -22], [14, -26], [14, 38], [-12, 42]], 0.86],
  [[[14, -26], [30, -36], [32, 26], [14, 38]], 0.3],
  [[[-32, 30], [-12, 42], [2, 64]], 0.36],
  [[[-12, 42], [14, 38], [2, 64]], 0.55],
  [[[14, 38], [32, 26], [2, 64]], 0.14],
  [[[-4, -16], [6, -18], [-2, 34], [-7, 35]], 1],
];
const pear: P[] = Array.from({ length: 16 }, (_, i) => {
  const [x, y] = at(i * 22.5, 50);
  return i === 0 ? [0, -78] : [x * (y < 0 ? 1 + y / 260 : 1.04), y < 0 ? y * 1.22 + 16 : y + 16];
});
const octagon: P[] = [[-30, -68], [30, -68], [52, -46], [52, 46], [30, 68], [-30, 68], [-52, 46], [-52, -46]];
const round: P[] = Array.from({ length: 16 }, (_, i) => at(i * 22.5, 68));
/** A triangle with full sides. */
const trillion: P[] = Array.from({ length: 12 }, (_, i) => {
  const [x, y] = at(i * 30, [80, 63, 56, 63][i % 4]!);
  return [x, y + 8];
});
const heart: P[] = [[0, -34], [14, -54], [38, -62], [60, -48], [68, -22], [58, 8], [34, 38], [0, 70], [-34, 38], [-58, 8], [-68, -22], [-60, -48], [-38, -62], [-14, -54]];
const oval: P[] = Array.from({ length: 20 }, (_, i) => {
  const [x, y] = at(i * 18, 1);
  return [x * 74, y * 57];
});
/** The star of the wordmark, cut as a stone. */
const star = (): Facet[] => {
  const tips = [0, 1, 2, 3, 4].map((i) => at(i * 72 + 8, i === 0 ? 84 : 80));
  const dents = [0, 1, 2, 3, 4].map((i) => at(i * 72 + 44, 40));
  return tips.flatMap((tip, i): Facet[] => {
    const [left, right] = [dents[(i + 4) % 5]!, dents[i]!];
    const [core, l, r] = [by(tip, 0.42), by(left, 0.56), by(right, 0.56)];
    const face = (points: P[], spread: number): Facet => [points, lit(points, spread)];
    return [
      face([tip, left, core], 0.2),
      face([tip, right, core], -0.26),
      face([left, l, core], -0.04),
      face([right, r, core], 0.14),
      [[core, l, [0, 0]], i % 2 ? 0.95 : 0.7],
      [[core, r, [0, 0]], i % 2 ? 0.4 : 0.98],
    ];
  });
};
const shards = (): Facet[] =>
  [44, 116, 188, 260, 332].flatMap((d): Facet[] => {
    const [tip, l, r, end] = [at(d, 82), at(d - 8, 64), at(d + 8, 64), at(d, 52)];
    return [[[tip, l, end], 0.9], [[tip, r, end], 0.35]];
  });

interface Gem {
  name: string;
  /** Dark to light. */
  shades: readonly string[];
  facets: Facet[];
  size: number;
  glint?: P;
}
export const GEMS: readonly Gem[] = [
  { name: 'Quartz', size: 0.86, glint: [-13, -26], facets: QUARTZ, shades: ['#4c5a68', '#8fa0b0', '#c9d5df', '#eef4f8', '#ffffff'] },
  { name: 'Topaz', size: 0.92, glint: [-20, -4], facets: brilliant(pear), shades: ['#7a3500', '#cf6a00', '#ff9d0a', '#ffce4a', '#fff6c9'] },
  { name: 'Emerald', size: 0.98, facets: stepped(octagon, [1, 0.82, 0.64, 0.48]), shades: ['#003d22', '#007a43', '#0fb768', '#5ff0a4', '#dcffe9'] },
  { name: 'Sapphire', size: 1, facets: brilliant(round), shades: ['#04145c', '#0b34b8', '#2466ff', '#76aaff', '#e4f0ff'] },
  { name: 'Ruby', size: 1, facets: brilliant(trillion), shades: ['#4d0012', '#a80026', '#f01040', '#ff6c84', '#ffe1e6'] },
  { name: 'Pink Heart', size: 1.05, facets: brilliant(heart), shades: ['#6b0048', '#c4107f', '#ff48b0', '#ff9dd6', '#fff0fa'] },
  { name: 'Opal', size: 1.04, facets: brilliant(oval), shades: [] },
  { name: 'Hard Star', size: 1, facets: [...shards(), ...star()], shades: ['#002a78', '#0060cc', '#14b0e6', '#7df0f4', '#ffffff'] },
];

const mix = (shades: readonly string[], light: number): string => {
  const place = Math.min(0.9999, Math.max(0, light)) * (shades.length - 1);
  const [from, to] = [shades[Math.floor(place)]!, shades[Math.floor(place) + 1]!];
  const part = place % 1;
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part)).join(' ')})`;
};
/** Opal has no colour of its own: each facet shows another one. */
const opal = (light: number, [x, y]: P): string => `hsl(${Math.round(170 + 95 * Math.sin(x / 23 + y / 31) + 70 * Math.sin(y / 15 - x / 40)) % 360} ${Math.round(62 + light * 25)}% ${Math.round(50 + light * 44)}%)`;

const drawn = new Map<number, string>();
export function gemUrl(step: number): string {
  let url = drawn.get(step);
  if (!url) {
    const { facets, shades, size, glint: [gx, gy] = [-34, -38] } = GEMS[step]!;
    const body = facets
      .map(([points, light]) => {
        const colour = shades.length ? mix(shades, light) : opal(light, mean(points));
        return `<polygon points="${points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="${colour}" stroke="${colour}"/>`;
      })
      .join('');
    const edges = facets.map(([points]) => `<polygon points="${points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`).join('');
    const glint = (x: number, y: number, r: number) => `<path fill="#fff" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
    url = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-86 -86 172 172" width="172" height="172"><g transform="scale(${size})" stroke-linejoin="round"><g stroke-width=".8">${body}</g><g fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".9">${edges}</g></g>${glint(gx, gy, 17)}${step > 2 ? glint(36, 26, 9) : ''}</svg>`,
    )}`;
    drawn.set(step, url);
  }
  return url;
}
