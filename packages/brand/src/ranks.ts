/** The same names as in `@hardpvp/shared`, which this package does not depend on: the bot reads it too. */
type Level = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'hardinet';
type Tier = 1 | 2 | 3;

/**
 * The rank icons, drawn as facets on a 160 by 160 board. Every level is its own weapon or armour
 * and gains parts with each tier, so a rank can be told from its outline alone.
 */
type Point = readonly [x: number, y: number];
/** a is the lightest shade of a level and e the darkest. k is black steel and w is a glint. */
type Tone = 'a' | 'b' | 'c' | 'd' | 'e' | 'k' | 'w';
type Shape = readonly [points: readonly Point[], tone: Tone];

/** The same shape on both sides, lit from the left. */
const both = (points: readonly Point[], left: Tone, right: Tone): Shape[] => [
  [points, left],
  [points.map(([x, y]) => [160 - x, y] as const), right],
];
const turn = (points: readonly Point[], degrees: number): Point[] => {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([x, y]) => [80 + (x - 80) * cos - (y - 80) * sin, 80 + (x - 80) * sin + (y - 80) * cos]);
};
const grow = (points: readonly Point[], by: number, [cx, cy]: Point = [80, 80]): Point[] =>
  points.map(([x, y]) => [cx + (x - cx) * by, cy + (y - cy) * by]);
const place = (shapes: Shape[], by: number, down = 0): Shape[] =>
  shapes.map(([points, tone]) => [grow(points, by).map(([x, y]) => [x, y + down] as const), tone]);

/** An arrowhead that gathers chevrons. */
function bronze(tier: Tier): Shape[] {
  const head = [
    ...both([[80, 14], [80, 40], [52, 96], [80, 82], [80, 98], [28, 122]], 'b', 'd'),
    ...both([[80, 40], [80, 82], [52, 96]], 'a', 'c'),
  ];
  const chevron = (y: number) => both([[80, y], [80, y + 13], [36, y + 33], [28, y + 24]], 'b', 'd');
  if (tier === 1) return place(head, 0.9, 12);
  if (tier === 2) return place([...head, ...chevron(106)], 0.95);
  return place([...head, ...chevron(106), ...chevron(127)], 0.98, -10);
}

/** A dagger, then its guard, then two more at its sides. */
function silver(tier: Tier): Shape[] {
  const blade = [
    ...both([[80, 6], [80, 152], [62, 58]], 'a', 'c'),
    ...both([[80, 6], [62, 58], [70, 30]], 'b', 'd'),
    ...both([[80, 44], [80, 70], [73, 57]], 'e', 'k'),
  ];
  const guard = [
    ...both([[62, 60], [66, 82], [44, 74], [14, 82], [30, 62], [46, 60]], 'b', 'd'),
    ...both([[62, 60], [46, 60], [30, 62], [14, 82], [26, 56], [44, 50], [60, 54]], 'a', 'c'),
  ];
  const small = (x: number): Shape[] => [
    [[[x, 62], [x, 134], [x - 9, 86]], 'a'],
    [[[x, 62], [x, 134], [x + 9, 86]], 'c'],
  ];
  if (tier === 1) return place(blade, 0.88);
  if (tier === 2) return place([...guard, ...blade], 0.94);
  return [...small(42), ...small(118), ...guard, ...blade];
}

/** A shield that armours up. */
function gold(tier: Tier): Shape[] {
  const shield = [
    ...both([[80, 34], [52, 22], [30, 34], [34, 88], [80, 142], [80, 126], [47, 84], [44, 43], [54, 38], [80, 50]], 'a', 'c'),
    ...both([[80, 50], [54, 38], [44, 43], [47, 84], [80, 126]], 'k', 'k'),
    ...both([[80, 62], [58, 52], [60, 80], [80, 104]], 'b', 'd'),
    ...both([[80, 74], [80, 92], [68, 78], [67, 68]], 'a', 'c'),
  ];
  const shoulders = [
    ...both([[26, 40], [6, 28], [14, 62], [28, 76]], 'b', 'd'),
    ...both([[26, 40], [6, 28], [22, 24], [30, 30]], 'a', 'c'),
  ];
  const plates = both([[29, 82], [12, 74], [22, 100], [44, 112], [32, 94]], 'b', 'd');
  const crest = [...both([[80, 28], [80, 2], [66, 18]], 'a', 'c'), ...both([[62, 21], [52, 6], [50, 17]], 'b', 'd')];
  if (tier === 1) return place(shield, 0.9);
  if (tier === 2) return place([...shoulders, ...shield], 0.96);
  return place([...shoulders, ...plates, ...crest, ...shield], 1, 6);
}

/** A throwing star that spins up. */
function platinum(tier: Tier): Shape[] {
  const quarters = [0, 90, 180, 270];
  const star = (from: number, size: number, [light, edge, dark]: readonly [Tone, Tone, Tone]) =>
    quarters.flatMap((q): Shape[] => {
      const at = (points: Point[]) => turn(grow(points, size), q + from);
      return [
        [at([[80, 80], [62, 62], [66, 34], [92, 6]]), light],
        [at([[80, 80], [92, 6], [96, 48], [98, 62]]), dark],
        [at([[66, 34], [92, 6], [56, 26]]), edge],
      ];
    });
  const hub: Shape[] = [
    [turn([[80, 64], [96, 80], [80, 96], [64, 80]], 12), 'k'],
    [turn([[80, 70], [90, 80], [80, 90], [70, 80]], 12), 'a'],
  ];
  const onCircle = (radius: number, degrees: number): Point => turn([[80, 80 - radius]], degrees)[0]!;
  const ring = quarters.map((q, i): Shape => {
    const steps = [0, 1, 2, 3, 4, 5];
    const outer = steps.map((s) => onCircle(68, q + 27 + s * 10.2));
    const inner = steps.map((s) => onCircle(58, q + 71 - s * 8.8));
    return [[...outer, ...inner], i % 2 ? 'c' : 'b'];
  });
  const front = star(0, 1, ['a', 'b', 'c']);
  if (tier === 1) return place([...front, ...hub], 0.88);
  if (tier === 2) return place([...ring, ...front, ...hub], 0.95);
  return [...ring, ...star(45, 0.8, ['c', 'd', 'e']), ...front, ...hub];
}

/** A gem, then claws that hold it, then shards above. */
function diamond(tier: Tier): Shape[] {
  const gem: Shape[] = [
    [[[52, 38], [68, 60], [34, 60]], 'b'],
    [[[52, 38], [80, 38], [68, 60]], 'a'],
    [[[80, 38], [92, 60], [68, 60]], 'w'],
    [[[80, 38], [108, 38], [92, 60]], 'b'],
    [[[108, 38], [126, 60], [92, 60]], 'c'],
    [[[34, 60], [68, 60], [80, 130]], 'c'],
    [[[68, 60], [92, 60], [80, 130]], 'a'],
    [[[92, 60], [126, 60], [80, 130]], 'd'],
  ];
  const claws = [
    ...both([[26, 52], [8, 64], [20, 104], [62, 140], [38, 104], [30, 78]], 'b', 'd'),
    ...both([[26, 52], [8, 64], [4, 34], [20, 44]], 'a', 'c'),
    ...both([[72, 134], [80, 142], [80, 156], [66, 140]], 'a', 'c'),
  ];
  const shards = [
    ...both([[80, 28], [80, 0], [70, 16]], 'a', 'c'),
    ...both([[62, 30], [50, 10], [48, 26]], 'b', 'd'),
    ...both([[40, 34], [24, 20], [30, 38]], 'b', 'd'),
  ];
  if (tier === 1) return place(gem, 1, -3);
  if (tier === 2) return place([...claws, ...gem], 0.96, -8);
  return [...claws, ...shards, ...gem];
}

const helmet = (): Shape[] => [
  ...both([[80, 34], [80, 60], [50, 66], [38, 56], [46, 38]], 'a', 'c'),
  ...both([[80, 60], [80, 74], [48, 78], [40, 60], [50, 66]], 'k', 'k'),
  ...both([[74, 66], [50, 69], [54, 76], [72, 72]], 'w', 'w'),
  ...both([[80, 74], [80, 92], [70, 96], [66, 76]], 'b', 'd'),
  ...both([[66, 76], [70, 96], [72, 136], [50, 112], [42, 80], [48, 78]], 'a', 'c'),
  ...both([[80, 92], [80, 150], [72, 136], [70, 96]], 'k', 'k'),
  ...both([[38, 56], [40, 60], [42, 80], [50, 112], [34, 94], [30, 66]], 'c', 'e'),
];

/** A helmet whose horns grow. */
function master(tier: Tier): Shape[] {
  const ridge = both([[80, 34], [80, 10], [72, 30]], 'b', 'd');
  const horns = (size: number) => {
    const root: Point = [40, 48];
    return [
      ...both(grow([[46, 38], [38, 58], [18, 52], [4, 30], [6, -2], [15, 22], [28, 34]], size, root), 'b', 'd'),
      ...both(grow([[46, 38], [28, 34], [15, 22], [6, -2], [24, 20], [36, 28]], size, root), 'a', 'c'),
    ];
  };
  const tusks = both([[31, 68], [35, 95], [50, 118], [30, 112], [10, 84], [22, 86]], 'b', 'd');
  const mane = [...both([[76, 30], [66, 34], [62, 8]], 'b', 'd'), ...both([[64, 34], [54, 37], [46, 16]], 'c', 'e')];
  if (tier === 1) return place([...ridge, ...helmet()], 0.94);
  if (tier === 2) return place([...horns(0.86), ...ridge, ...helmet()], 0.98, 4);
  return place([...horns(1.08), ...tusks, ...mane, ...ridge, ...helmet()], 1, 4);
}

/** The helmet again, now crowned and winged. */
function hardinet(): Shape[] {
  const spikes = [144, 216].flatMap((d): Shape[] => [
    [turn([[80, 80], [66, 60], [80, -4]], d), 'd'],
    [turn([[80, 80], [94, 60], [80, -4]], d), 'e'],
  ]);
  const wings = [
    ...both([[50, 96], [8, 96], [24, 116], [46, 120]], 'c', 'd'),
    ...both([[50, 78], [-4, 62], [14, 92], [44, 104]], 'b', 'c'),
    ...both([[54, 58], [-2, 12], [6, 60], [42, 86]], 'a', 'b'),
  ];
  const crown = [
    ...both([[80, 44], [80, -4], [69, 24]], 'w', 'a'),
    ...both([[66, 40], [68, 24], [54, 4], [54, 36]], 'a', 'b'),
    ...both([[52, 40], [52, 30], [36, 16], [41, 44]], 'b', 'c'),
  ];
  return [
    ...spikes,
    ...wings,
    ...crown,
    ...both([[80, 126], [80, 162], [68, 128]], 'a', 'c'),
    ...place(helmet(), 0.84, 8),
    ...both([[80, 46], [80, 66], [72, 56]], 'w', 'b'),
  ];
}

const DRAW: Record<Level, (tier: Tier) => Shape[]> = { bronze, silver, gold, platinum, diamond, master, hardinet };

/** Five shades per level, light to dark. HARDINET alone wears the brand gradient. */
export const LEVEL_SHADES: Record<Level, readonly [string, string, string, string, string]> = {
  bronze: ['#ffd2a6', '#e08f55', '#b2602c', '#7c3c17', '#4a200b'],
  silver: ['#ffffff', '#cbd5de', '#93a0ad', '#5e6a76', '#363f48'],
  gold: ['#fff0ae', '#ffc83d', '#db951b', '#96600d', '#5a3706'],
  platinum: ['#ddfff1', '#79f0c6', '#34bf95', '#17806a', '#0a4b40'],
  diamond: ['#f1deff', '#c08bff', '#8b4df2', '#5a25b5', '#33106f'],
  master: ['#ffd0cf', '#ff6b72', '#e32645', '#97102f', '#540719'],
  hardinet: ['#d9fcff', '#5de0e6', '#2c9ad2', '#0a5dbb', '#003a8c'],
};

const svg = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 172 172" width="172" height="172">${inside}</svg>`;

/** A complete SVG file for one rank. */
export function rankSvg(level: Level, tier: Tier): string {
  const [a, b, c, d, e] = LEVEL_SHADES[level];
  const tones: Record<Tone, [string, string]> = { a: [a, b], b: [b, c], c: [c, d], d: [d, e], e: [e, '#04060a'], k: ['#20242a', '#07080a'], w: ['#ffffff', a] };
  const gradients = Object.entries(tones)
    .map(([tone, [from, to]]) => `<linearGradient id="${tone}" x1=".2" y1="0" x2=".6" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`)
    .join('');
  const facets = DRAW[level](tier)
    .map(([points, tone]) => `<polygon points="${points.map((p) => p.map((v) => +v.toFixed(1)).join(',')).join(' ')}" fill="url(#${tone})"/>`)
    .join('');
  return svg(`<defs>${gradients}</defs><g stroke="#07090c" stroke-width="1.7" stroke-linejoin="round">${facets}</g>`);
}

/** An empty socket, for players who are still in placement matches. */
export const UNPLACED_SVG = svg(
  '<g fill="none" stroke="#fff" stroke-linejoin="round"><polygon points="80,8 142,44 142,116 80,152 18,116 18,44" fill="#fff" fill-opacity=".06" stroke-opacity=".5" stroke-width="5" stroke-dasharray="15 9"/>' +
    '<polygon points="80,50 88,70 110,71 93,85 99,106 80,94 61,106 67,85 50,71 72,70" stroke-opacity=".4" stroke-width="4"/></g>',
);
