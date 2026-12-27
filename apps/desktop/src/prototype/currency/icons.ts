/** PROTOTYPE, throwaway. Hard Stars: three ways the star of the logo can show how many a Player has. */
type P = readonly [number, number];
/** A facet and how much light it returns, 0 to 1. */
type Facet = readonly [points: readonly P[], light: number, shades?: readonly string[]];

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
  return facets.map(([ps, light, c]) => [ps.map(([x, y]) => [(x * Math.cos(r) - y * Math.sin(r)) * size, (x * Math.sin(r) + y * Math.cos(r)) * size] as const), light * dim, c]);
};

/** Two flat faces per arm. */
const rough = (): Facet[] =>
  ARMS.flatMap((i) => {
    const { tip, left, right } = arm(i);
    return [face([tip, left, O], 0.22), face([tip, right, O], -0.22)];
  });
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
const moved = (facets: Facet[], x: number, y: number): Facet[] => facets.map(([ps, light, c]) => [ps.map(([a, b]) => [a + x, b + y] as const), light, c]);

/** Dark to light. */
export const BLUE = ['#00256e', '#004aad', '#1c93e0', '#5de0e6', '#f2feff'];
const STEEL = ['#0a0f18', '#1d2a3d', '#3a4f6b', '#8299b5', '#e6eff8'];
const metal = (points: P[], light: number): Facet => [points, light, STEEL];
/** The same on both sides, lit from the left. */
const both = (points: P[], left: number, right: number): Facet[] => [metal(points, left), metal(points.map(([x, y]) => [-x, y] as const), right)];

/** A small star with a dark rim, so that stars in a heap stay apart. */
const small = (x: number, y: number, size = 0.4, degrees = 0): Facet[] =>
  moved(turned([[STAR.map((p) => by(p, 1.16)), 0, ['#020817', '#020817']], ...rough()], degrees, size, 1), x, y);
const heap = (list: readonly (readonly [x: number, y: number, size?: number, degrees?: number])[]): Facet[] => list.flatMap((s) => small(...s));

const front = (): Facet[] => [
  ...both([[0, 8], [0, 74], [-52, 74], [-60, 8]], 0.52, 0.28),
  ...both([[-60, 8], [-52, 74], [-38, 74], [-43, 8]], 0.7, 0.16),
  ...both([[0, -6], [0, 12], [-66, 12], [-68, -6]], 0.86, 0.5),
  ...small(0, 43, 0.3),
];
const inside = (): Facet[] => [metal([[-64, -4], [-52, -22], [52, -22], [64, -4]], 0.04)];
const box = (stars: Facet[]): Facet[] => [...inside(), ...stars, ...front()];
/** Light that leaves an open box. */
const rays = (): Facet[] =>
  ([[-62, -60, -40, -78], [-24, -84, 2, -86], [30, -84, 50, -74], [70, -58, 80, -40]] as const).map(([a, b, c, d]): Facet => [[[0, 0], [a, b], [c, d]], 0.2, ['#003a8c', '#0a5dbb']]);

const bag = (): Facet[] => [
  ...heap([[-26, -40, 0.42, -20], [28, -42, 0.42, 16], [0, -54, 0.46]]),
  ...both([[0, -28], [0, -14], [-26, -14], [-40, -34], [-20, -26]], 0.62, 0.36),
  ...both([[0, -14], [0, 74], [-42, 74], [-64, 48], [-56, 14], [-26, -14]], 0.5, 0.26),
  ...both([[-26, -14], [-56, 14], [-64, 48], [-42, 74], [-40, 30]], 0.7, 0.12),
  [[[-30, -20], [30, -20], [28, -9], [-28, -9]], 0.66, BLUE],
  ...small(0, 34, 0.42),
];
const chest = (): Facet[] => [
  ...both([[0, -80], [0, -66], [-50, -62], [-58, -20], [-70, -20], [-64, -68], [-44, -80]], 0.8, 0.42),
  metal([[-50, -62], [0, -66], [50, -62], [58, -20], [-58, -20]], 0.06),
  ...heap([[-38, -24, 0.34, -14], [-13, -34, 0.38, 8], [15, -34, 0.38, -10], [40, -24, 0.34, 18], [-26, -10, 0.36, 20], [2, -14, 0.42], [29, -10, 0.36, -16]]),
  ...both([[0, 4], [0, 74], [-62, 74], [-66, 4]], 0.5, 0.26),
  ...both([[0, 0], [0, 14], [-72, 14], [-72, 0]], 0.88, 0.5),
  ...both([[-50, 14], [-50, 74], [-36, 74], [-36, 14]], 0.76, 0.4),
  ...both([[0, 8], [0, 48], [-12, 48], [-18, 40], [-18, 8]], 0.95, 0.62),
  ...small(0, 26, 0.2),
];
const vault = (): Facet[] => [
  metal([[-76, -72], [34, -72], [34, 68], [-76, 68]], 0.44),
  metal([[-76, -72], [34, -72], [26, -62], [-66, -62]], 0.92),
  metal([[-76, -72], [-66, -62], [-66, 58], [-76, 68]], 0.72),
  metal([[-66, -62], [26, -62], [26, 58], [-66, 58]], 0.03),
  ...heap([[-46, -30, 0.27, 10], [-20, -34, 0.29], [8, -30, 0.27, -14], [-48, -2, 0.29, -12], [-20, -6, 0.31, 14], [9, -2, 0.29], [-46, 32, 0.32, 8], [-19, 28, 0.34], [9, 32, 0.32, -10]]),
  metal([[26, -66], [76, -82], [76, 82], [26, 64]], 0.62),
  metal([[34, -54], [68, -65], [68, 65], [34, 52]], 0.3),
  metal([[-62, 68], [-40, 68], [-42, 80], [-60, 80]], 0.3),
  metal([[0, 68], [22, 68], [20, 80], [2, 80]], 0.2),
  ...small(51, 0, 0.27),
];

export type Variant = 'A' | 'B' | 'C';
interface Icon {
  name: string;
  facets: Facet[];
  size?: number;
  glint?: P;
}
export const SETS: Record<Variant, { title: string; icons: readonly Icon[] }> = {
  A: {
    title: 'one star that evolves',
    icons: [
      { name: 'Spark', size: 0.66, facets: rough() },
      { name: 'Star', size: 0.86, facets: stepped() },
      { name: 'Bright Star', size: 1.02, facets: brilliant(), glint: [-26, -20] },
      { name: 'Double Star', facets: [...turned(rough(), 36, 0.86, 0.4), ...brilliant()], glint: [-26, -20] },
      { name: 'Nova', facets: [...splinters(), ...turned(rough(), 36, 0.6, 0.3), ...brilliant()], glint: [-26, -20] },
      { name: 'Shooting Star', facets: [...tail(), ...moved([...turned(rough(), 36, 0.74, 0.45), ...turned(brilliant(), 0, 0.88, 1)], 16, -16)], glint: [-8, -46] },
    ],
  },
  B: {
    title: 'from one star to a vault',
    icons: [
      { name: 'One', size: 0.7, facets: brilliant() },
      { name: 'Handful', facets: heap([[-38, 22, 0.52, -12], [40, 24, 0.52, 14], [0, -22, 0.62]]) },
      { name: 'Pile', facets: heap([[0, -46, 0.42], [-25, -14, 0.42, 14], [25, -14, 0.42, -10], [-48, 22, 0.42, -12], [48, 22, 0.42, 16], [0, 18, 0.46], [-27, 46, 0.42, 20], [27, 46, 0.42, -18]]) },
      { name: 'Bag', facets: bag() },
      { name: 'Chest', facets: chest() },
      { name: 'Vault', facets: vault() },
    ],
  },
  C: {
    title: 'one box that fills up',
    icons: [
      { name: 'First star', facets: box(small(0, -12, 0.34)) },
      { name: 'A few', facets: box(heap([[-30, -10, 0.36, -14], [30, -10, 0.36, 14], [0, -16, 0.4]])) },
      { name: 'Half full', facets: box(heap([[-18, -36, 0.36, 12], [18, -36, 0.36, -12], [-42, -12, 0.38, -14], [42, -12, 0.38, 14], [0, -14, 0.42]])) },
      { name: 'Full', facets: box(heap([[0, -62, 0.36], [-24, -42, 0.38, 14], [24, -42, 0.38, -12], [-46, -14, 0.4, -14], [46, -14, 0.4, 14], [0, -20, 0.46]])) },
      { name: 'Overflowing', facets: [...box(heap([[0, -62, 0.4], [-28, -42, 0.42, 14], [28, -42, 0.42, -12], [-50, -14, 0.42, -14], [50, -14, 0.42, 14], [0, -20, 0.5]])), ...heap([[-62, 60, 0.34, -20], [62, 62, 0.34, 18], [-60, 20, 0.28, 30]])] },
      { name: 'Bursting', facets: [...rays(), ...box(heap([[-30, -36, 0.4, 14], [30, -36, 0.4, -12], [-50, -12, 0.4, -14], [50, -12, 0.4, 14]])), ...turned(moved(brilliant(), 0, -52), 0, 0.72, 1), ...heap([[-66, -58, 0.24, 20], [68, -54, 0.24, -20], [-64, 60, 0.34, -20], [64, 62, 0.34, 18]])], glint: [-18, -56] },
    ],
  },
};

const mix = (shades: readonly string[], light: number): string => {
  const place = Math.min(0.9999, Math.max(0, light)) * (shades.length - 1);
  const [from, to] = [shades[Math.floor(place)]!, shades[Math.floor(place) + 1]!];
  const part = place % 1;
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part)).join(' ')})`;
};

const drawn = new Map<string, string>();
export function starUrl(set: Variant, step: number): string {
  const key = `${set}${step}`;
  let url = drawn.get(key);
  if (!url) {
    const { facets, size = 1, glint } = SETS[set].icons[step]!;
    const body = facets
      .map(([points, light, shades = BLUE]) => {
        const colour = mix(shades, light);
        const shape = `points="${points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"`;
        // The edges go with their facet, so a layer in front hides the ones behind it.
        return `<polygon ${shape} fill="${colour}" stroke="${colour}"/><polygon ${shape} fill="none" stroke="#fff" stroke-opacity=".2"/>`;
      })
      .join('');
    const shine = ([x, y]: P, r: number) => `<path fill="#fff" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
    url = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-94 -94 188 188" width="188" height="188"><g transform="scale(${size})" stroke-linejoin="round" stroke-width=".8">${body}</g>${glint ? shine(glint, 17) : ''}</svg>`,
    )}`;
    drawn.set(key, url);
  }
  return url;
}
