/** PROTOTYPE, throwaway. one blue gem in eight shapes, on a 160 by 160 board. */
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
function gemCut(outline: readonly P[], tableSize = 0.54): Facet[] {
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
function blockCut(outline: readonly P[], steps: readonly number[]): Facet[] {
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

const CRYSTAL: Facet[] = [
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
/** The tail of the star in the wordmark. */
const tail = (): Facet[] => [
  [[[-84, 82], [-34, -4], [-4, 14]], 0.12],
  [[[-84, 82], [-4, 14], [14, 34]], 0.3],
  [[[-84, 82], [-20, 6], [2, 22]], 0.62],
];
const moved = (facets: Facet[], x: number, y: number): Facet[] => facets.map(([ps, light]) => [ps.map(([a, b]) => [a + x, b + y] as const), light]);

/** Crystals that grew together. */
const cluster = (): Facet[] =>
  ([[-46, 0.7, 0.75], [46, 0.7, 0.7], [-23, 0.88, 0.85], [24, 0.86, 0.8], [0, 1.06, 1]] as const).flatMap(([degrees, size, dim]) =>
    moved(turned(moved(CRYSTAL, 0, -64), degrees, size, dim), 0, 62),
  );

interface Gem {
  name: string;
  size: number;
  facets: Facet[];
  glint?: P;
}
/** Only the shape tells them apart, so no two may share an outline. */
export const GEMS: readonly Gem[] = [
  { name: 'Shard', size: 0.86, facets: CRYSTAL, glint: [-13, -26] },
  { name: 'Drop', size: 0.92, facets: gemCut(pear), glint: [-20, -4] },
  { name: 'Block', size: 0.98, facets: blockCut(octagon, [1, 0.82, 0.64, 0.48]) },
  { name: 'Round', size: 1, facets: gemCut(round) },
  { name: 'Triangle', size: 1, facets: gemCut(trillion), glint: [-26, -20] },
  { name: 'Heart', size: 1.05, facets: gemCut(heart) },
  { name: 'Cluster', size: 1, facets: cluster(), glint: [-14, -40] },
  { name: 'Star', size: 1, facets: [...tail(), ...moved([...turned(rough(), 36, 0.74, 0.45), ...turned(brilliant(), 0, 0.88, 1)], 16, -16)], glint: [-8, -46] },
];
/** From the deep blue to the ice of the logo. */
export const BLUE = ['#00256e', '#004aad', '#1c93e0', '#5de0e6', '#f2feff'];

const mix = (shades: readonly string[], light: number): string => {
  const place = Math.min(0.9999, Math.max(0, light)) * (shades.length - 1);
  const [from, to] = [shades[Math.floor(place)]!, shades[Math.floor(place) + 1]!];
  const part = place % 1;
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part)).join(' ')})`;
};

const drawn = new Map<number, string>();
export function gemUrl(step: number): string {
  let url = drawn.get(step);
  if (!url) {
    const { facets, size, glint: [gx, gy] = [-34, -38] } = GEMS[step]!;
    const body = facets
      .map(([points, light]) => {
        const colour = mix(BLUE, light);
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
