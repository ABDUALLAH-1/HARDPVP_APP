/** PROTOTYPE, throwaway. Hard Gems: always the star of the logo, with another colour and a richer cut at every step, on a 160 by 160 board. */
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

/** The star of the HARDPVP logo, point for point as `Star` in ui/ranks.tsx draws it. Tips and dents take turns. */
const STAR: P[] = ([[58, 2], [65, 36], [98, 42], [69, 58], [75, 93], [50, 69], [20, 86], [34, 56], [6, 36], [41, 34]] as P[]).map(([x, y]) => [(x - 52) * 1.6, (y - 48) * 1.6]);
const ARMS = [0, 1, 2, 3, 4];
const arm = (i: number) => ({ tip: STAR[2 * i]!, left: STAR[(2 * i + 9) % 10]!, right: STAR[2 * i + 1]! });
const face = (points: P[], spread: number): Facet => [points, lit(points, spread)];
const O: P = [0, 0];
const turned = (facets: Facet[], degrees: number, size: number, dim: number): Facet[] => {
  const r = (degrees * Math.PI) / 180;
  return facets.map(([ps, light]) => [ps.map(([x, y]) => [(x * Math.cos(r) - y * Math.sin(r)) * size, (x * Math.sin(r) + y * Math.cos(r)) * size] as const), light * dim]);
};

/** Two flat faces per arm. */
const rough = (): Facet[] =>
  ARMS.flatMap((i) => {
    const { tip, left, right } = arm(i);
    return [face([tip, left, O], 0.22), face([tip, right, O], -0.22)];
  });
/** The same, with a flat top. */
const tabled = (): Facet[] => [
  ...ARMS.flatMap((i) => {
    const { tip, left, right } = arm(i);
    return [face([tip, left, by(left, 0.66), by(tip, 0.42)], 0.2), face([tip, right, by(right, 0.66), by(tip, 0.42)], -0.24)];
  }),
  [STAR.map((p, i) => by(p, i % 2 ? 0.66 : 0.42)), 0.84],
];
/** Steps down to a smaller star, as emeralds are cut. */
const stepped = (): Facet[] => [
  ...[1, 0.78, 0.56].flatMap((size, s) =>
    STAR.map((p, i) => {
      const q = STAR[(i + 1) % 10]!;
      return face([by(p, size), by(q, size), by(q, size - 0.22), by(p, size - 0.22)], [i % 2 ? 0.02 : -0.2, i % 2 ? 0.22 : 0, i % 2 ? 0 : -0.12][s]!);
    }),
  ),
  ...STAR.map((p, i): Facet => [[by(p, 0.34), by(STAR[(i + 1) % 10]!, 0.34), O], i % 2 ? 0.95 : 0.6]),
];
/** Many small facets around a sparkling middle. */
const brilliant = (): Facet[] =>
  ARMS.flatMap((i): Facet[] => {
    const { tip, left, right } = arm(i);
    const [neck, core] = [by(tip, 0.62), by(tip, 0.34)];
    const [l, r] = [by(left, 0.62), by(right, 0.62)];
    const [el, er] = [mean([tip, left]), mean([tip, right])];
    return [
      face([tip, el, neck], 0.3),
      face([tip, er, neck], -0.1),
      face([el, left, neck], -0.08),
      face([er, right, neck], -0.32),
      face([left, l, core, neck], 0.16),
      face([right, r, core, neck], 0.02),
      [[core, l, O], i % 2 ? 0.95 : 0.25],
      [[core, r, O], i % 2 ? 0.35 : 0.98],
    ];
  });
/** Loose splinters in the gaps between the arms. */
const splinters = (): Facet[] =>
  ARMS.flatMap((i): Facet[] => {
    const { right } = arm(i);
    const [x, y] = by(right, 1 / Math.hypot(...right));
    const on = (out: number, side: number): P => [x * out - y * side, y * out + x * side];
    return [
      [[on(80, 0), on(61, -8), on(46, 0)], 0.92],
      [[on(80, 0), on(61, 8), on(46, 0)], 0.36],
    ];
  });
/** The tail of the star in the wordmark. */
const tail = (): Facet[] => [
  [[[-84, 82], [-34, -4], [-4, 14]], 0.12],
  [[[-84, 82], [-4, 14], [14, 34]], 0.3],
  [[[-84, 82], [-20, 6], [2, 22]], 0.62],
];
const moved = (facets: Facet[], x: number, y: number): Facet[] => facets.map(([ps, light]) => [ps.map(([a, b]) => [a + x, b + y] as const), light]);

interface Gem {
  name: string;
  /** Dark to light. */
  shades: readonly string[];
  facets: Facet[];
  size: number;
  glint?: P;
}
export const GEMS: readonly Gem[] = [
  { name: 'Quartz', size: 0.76, facets: rough(), shades: ['#4c5a68', '#8fa0b0', '#c9d5df', '#eef4f8', '#ffffff'] },
  { name: 'Topaz', size: 0.88, facets: tabled(), shades: ['#7a3500', '#cf6a00', '#ff9d0a', '#ffce4a', '#fff6c9'] },
  { name: 'Emerald', size: 0.96, facets: stepped(), shades: ['#003d22', '#007a43', '#0fb768', '#5ff0a4', '#dcffe9'] },
  { name: 'Sapphire', size: 1.02, facets: brilliant(), shades: ['#04145c', '#0b34b8', '#2466ff', '#76aaff', '#e4f0ff'] },
  { name: 'Ruby', size: 1, facets: [...turned(rough(), 36, 0.86, 0.5), ...brilliant()], shades: ['#4d0012', '#a80026', '#f01040', '#ff6c84', '#ffe1e6'] },
  { name: 'Pink Star', size: 1, facets: [...splinters(), ...brilliant()], shades: ['#6b0048', '#c4107f', '#ff48b0', '#ff9dd6', '#fff0fa'] },
  { name: 'Opal', size: 1, facets: [...turned(rough(), 24, 0.78, 0.1), ...turned(rough(), 48, 0.78, 0.25), ...brilliant()], shades: [] },
  { name: 'Hard Star', size: 1, facets: [...tail(), ...moved([...turned(rough(), 36, 0.74, 0.45), ...turned(brilliant(), 0, 0.88, 1)], 16, -16)], glint: [-8, -46], shades: ['#002a78', '#0060cc', '#14b0e6', '#7df0f4', '#ffffff'] },
];

const mix = (shades: readonly string[], light: number): string => {
  const place = Math.min(0.9999, Math.max(0, light)) * (shades.length - 1);
  const [from, to] = [shades[Math.floor(place)]!, shades[Math.floor(place) + 1]!];
  const part = place % 1;
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part)).join(' ')})`;
};
/** Opal has no colour of its own: each facet shows another one. */
const opal = (light: number, [x, y]: P): string => `hsl(${Math.round(170 + 95 * Math.sin(x / 23 + y / 31) + 70 * Math.sin(y / 15 - x / 40)) % 360} ${Math.round(62 + light * 25)}% ${Math.round(34 + light * 58)}%)`;

const drawn = new Map<number, string>();
export function gemUrl(step: number): string {
  let url = drawn.get(step);
  if (!url) {
    const { facets, shades, size, glint: [gx, gy] = [-26, -20] } = GEMS[step]!;
    const body = facets
      .map(([points, light]) => {
        const colour = shades.length ? mix(shades, light) : opal(light, mean(points));
        const shape = `points="${points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"`;
        // The edges go with their facet, so a layer in front hides the ones behind it.
        return `<polygon ${shape} fill="${colour}" stroke="${colour}"/><polygon ${shape} fill="none" stroke="#fff" stroke-opacity=".28"/>`;
      })
      .join('');
    const glint = (x: number, y: number, r: number) => `<path fill="#fff" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
    url = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-86 -86 172 172" width="172" height="172"><g transform="scale(${size})" stroke-linejoin="round"><g stroke-width=".8">${body}</g></g>${glint(gx, gy, 17)}${step > 2 ? glint(24, 30, 9) : ''}</svg>`,
    )}`;
    drawn.set(step, url);
  }
  return url;
}
