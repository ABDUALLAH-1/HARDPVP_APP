import { z } from 'zod';

/** What owners put into the Store: things of their own, Bundles, and the tabs with their shelves. */

export const MEMBER_TIERS = ['plus', 'elite'] as const;
export type MemberTier = (typeof MEMBER_TIERS)[number];

/** The address of pictures owners uploaded, for the Store and for Arenas. */
export const PICTURES = '/picture/';
/** Pictures an owner uploads are cut to the shape they are shown in, in pixels. */
export const PICTURE_SHAPES = { panel: [900, 1200], banner: [1200, 400], arena: [1280, 400] } as const;
export type PictureShape = keyof typeof PICTURE_SHAPES;

const price = z.number().int().min(0).max(10_000_000);
const until = z.number().int().nullable().default(null);
const label = z.string().trim().min(1).max(40);
const made = (kind: string) => z.string().max(40).regex(new RegExp(`^${kind}-[a-z0-9-]+$`));

export const madeItemSchema = z.object({
  id: made('made'),
  part: z.enum(['panel', 'banner']),
  name: label,
  price,
  picture: z.string().trim().min(1).max(500),
});
export type MadeItem = z.infer<typeof madeItemSchema>;

export const bundleSchema = z.object({
  id: made('bundle'),
  name: label,
  /** 0 takes it off sale. */
  price,
  until,
  items: z.array(z.string().max(40)).min(1).max(12),
});
export type Bundle = z.infer<typeof bundleSchema>;

export const SHELF_SIZES = ['hero', 'big', 'small'] as const;
export const shelfSchema = z.object({
  name: z.string().trim().max(40).default(''),
  size: z.enum(SHELF_SIZES).default('small'),
  /** Cosmetics and Bundles by their id. */
  items: z.array(z.string().max(40)).max(40).default([]),
  /** Shows this many of the items, or of everything when there are none, and others every day. 0 shows them all. */
  daily: z.number().int().min(0).max(12).default(0),
  until,
});
export type Shelf = z.infer<typeof shelfSchema>;

/** `shelves` is filled by hand. The others fill themselves. */
export const TAB_KINDS = ['shelves', 'bundles', 'all', 'ids', 'members', 'clan'] as const;
export const storeTabSchema = z.object({
  id: z.string().min(1).max(24),
  kind: z.enum(TAB_KINDS),
  name: z.string().trim().min(1).max(24),
  /** One line under the name. */
  note: z.string().trim().max(120).default(''),
  shown: z.boolean().default(true),
  shelves: z.array(shelfSchema).max(12).default([]),
});
export type StoreTab = z.infer<typeof storeTabSchema>;

export const START_BUNDLES: Bundle[] = [
  { id: 'bundle-duty', name: 'On Duty', price: 790, until: null, items: ['panel-chevron', 'banner-sirens', 'frame-patrol', 'color-ocean'] },
  { id: 'bundle-gold', name: 'Hard Gold', price: 890, until: null, items: ['panel-facet', 'banner-stars', 'frame-crown', 'color-gold'] },
  { id: 'bundle-red', name: 'Hard Red', price: 690, until: null, items: ['panel-shards', 'banner-embers', 'frame-flame', 'color-fire'] },
  { id: 'bundle-zero', name: 'Zero Hour', price: 890, until: null, items: ['panel-burst', 'banner-aurora', 'frame-neon', 'color-ice'] },
];

const shelf = (name: string, size: Shelf['size'], items: string[], daily = 0): Shelf => ({ name, size, items, daily, until: null });
const tab = (id: string, kind: StoreTab['kind'], name: string, shelves: Shelf[] = [], shown = true): StoreTab => ({ id, kind, name, note: '', shown, shelves });
export const START_TABS: StoreTab[] = [
  tab('featured', 'shelves', 'Featured', [shelf('Featured items', 'big', ['bundle-duty', 'panel-burst']), shelf('Daily items', 'small', [], 6)]),
  tab('bundles', 'bundles', 'Bundles'),
  tab('themes', 'shelves', 'Themes', [
    shelf('Police', 'small', ['panel-chevron', 'banner-sirens', 'frame-patrol', 'color-ocean']),
    shelf('Fire', 'small', ['panel-shards', 'banner-embers', 'frame-flame', 'color-fire']),
    shelf('Gold', 'small', ['panel-facet', 'banner-stars', 'frame-crown', 'color-gold']),
  ]),
  tab('season', 'shelves', 'Season 1', [
    shelf('', 'hero', ['bundle-zero']),
    shelf('', 'small', ['panel-burst', 'banner-aurora', 'frame-neon', 'color-ice', 'font-lemonada', 'color-mint']),
  ]),
  // Hidden until there is a sponsor.
  tab('sponsored', 'shelves', 'Sponsored', [shelf('', 'hero', []), shelf('', 'small', [])], false),
  tab('all', 'all', 'All items'),
  tab('ids', 'ids', 'Random ID'),
  tab('members', 'members', 'Membership'),
  tab('clan', 'clan', 'Clan'),
];

const DAY = 86_400_000;
/** The next change of the daily items: midnight UTC. */
export const dailyEnd = (now: number): number => (Math.floor(now / DAY) + 1) * DAY;

/**
 * What a shelf shows today. Everybody gets the same without asking the backend, and nothing comes back
 * before everything else had its day.
 */
export function onShelf(shelf: Pick<Shelf, 'items' | 'daily'>, everything: readonly string[], now: number): string[] {
  if (shelf.daily === 0) return shelf.items;
  const from = shelf.items.length > 0 ? shelf.items : everything;
  if (from.length <= shelf.daily) return [...from];
  // A step without a common factor visits every place, so neighbours in the list are not shown together.
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  let step = Math.max(1, Math.floor(from.length * 0.618));
  while (gcd(step, from.length) !== 1) step++;
  const first = Math.floor(now / DAY) * shelf.daily;
  return Array.from({ length: shelf.daily }, (_, i) => from[((first + i) * step) % from.length]!);
}
