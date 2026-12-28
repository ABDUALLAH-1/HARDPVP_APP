import { z } from 'zod';
import { rules, type Settings } from './settings.ts';
import { withSale } from './stars.ts';
import type { Bundle, MemberTier } from './store.ts';

/** What of a Player's look can be changed, one Cosmetic each. */
export const LOOKS = ['panel', 'banner', 'frame', 'color', 'font'] as const;
export type LookPart = (typeof LOOKS)[number];

export interface Cosmetic {
  /** Kept with whoever bought it, so it never changes. */
  id: string;
  /** `upload` is not worn. It lets a Player upload moving pictures. */
  part: LookPart | 'upload';
  /** A name of its own, the same in every language. */
  name: string;
  /** In Hard Stars, until an owner sets another one. */
  price: number;
  /** An owner made it, and this is what it shows. */
  picture?: string;
  /** Never sold. Whoever has this Membership may wear it. */
  members?: MemberTier;
}
const some = (part: LookPart, price: number, names: Record<string, string>, own: Record<string, number> = {}): Cosmetic[] =>
  Object.entries(names).map(([key, name]) => ({ id: `${part}-${key}`, part, name, price: own[key] ?? price }));

/** Whoever has this may upload moving pictures. */
export const MOVING_UPLOADS = 'upload-moving';
/** What comes with the app. Owners add more in the settings of the Store. */
export const COSMETICS: readonly Cosmetic[] = [
  ...some('panel', 250, {
    shards: 'Hard Red', facet: 'Hard Gold', hex: 'Blackout', bolt: 'Voltage', topo: 'Field Map', chevron: 'Pursuit', burst: 'Zero Hour',
  }, { bolt: 300, chevron: 300, facet: 400, burst: 400 }),
  ...some('banner', 300, {
    sirens: 'Sirens', night: 'Night Drive', embers: 'Embers', aurora: 'Aurora', storm: 'Storm', stars: 'Star Field',
  }, { storm: 400, aurora: 400 }),
  ...some('frame', 200, {
    steel: 'Steel', neon: 'Neon', patrol: 'Patrol', flame: 'Flame', crystal: 'Crystal', crown: 'Crown Gold',
  }, { patrol: 280, flame: 280, crown: 350 }),
  { id: 'frame-elite', part: 'frame', name: 'Elite', price: 0, members: 'elite' },
  ...some('color', 100, {
    ice: 'Ice', mint: 'Mint', rose: 'Rose', amber: 'Amber', fire: 'Fire', ocean: 'Ocean', violet: 'Violet', gold: 'Gold',
  }, { fire: 180, ocean: 180, violet: 180, gold: 250 }),
  ...some('font', 150, {
    lalezar: 'Lalezar', rakkas: 'Rakkas', kufi: 'Reem Kufi', ruqaa: 'Aref Ruqaa', lemonada: 'Lemonada', marhey: 'Marhey', handjet: 'Handjet', blaka: 'Blaka',
  }, { blaka: 200, handjet: 200 }),
  { id: MOVING_UPLOADS, part: 'upload', name: 'Moving Picture', price: 400 },
];
const byId = new Map(COSMETICS.map((cosmetic) => [cosmetic.id, cosmetic]));
/** Everything there is, with what owners made. */
export const allCosmetics = (from: Settings = rules): Cosmetic[] => [...COSMETICS, ...from.madeItems];
export const cosmetic = (id: string, from: Settings = rules): Cosmetic | null =>
  byId.get(id) ?? from.madeItems.find((made) => made.id === id) ?? null;

export interface Offer {
  price: number;
  /** The end of its sale. null while nobody set one. */
  until: number | null;
}
/** The price before any sale. 0 while it is not for sale. */
const priceOf = (known: Cosmetic, from: Settings): number => (known.members ? 0 : (from.cosmetics[known.id]?.price ?? known.price));
/** What a Cosmetic costs now, or null while it is not for sale. Whoever has it keeps it either way. `off` is what a Membership takes off. */
export function offerOf(id: string, now: number, from: Settings = rules, off = 0): Offer | null {
  const known = cosmetic(id, from);
  const price = known ? priceOf(known, from) : 0;
  const until = from.cosmetics[id]?.until ?? null;
  return price === 0 || (until !== null && until <= now) ? null : { price: withSale(price, now, off, from), until };
}

export interface BundleOffer extends Offer {
  /** What the missing items cost one by one. */
  full: number;
  /** What the Player would get. */
  missing: string[];
}
/** Whoever has a part of a Bundle already pays only for the share that is missing. null when it is not for sale or nothing is missing. */
export function bundleOffer(bundle: Bundle, owned: readonly string[], now: number, from: Settings = rules, off = 0): BundleOffer | null {
  if (bundle.price === 0 || (bundle.until !== null && bundle.until <= now)) return null;
  const items = [...new Set(bundle.items)].flatMap((id) => cosmetic(id, from) ?? []);
  const missing = items.filter(({ id }) => !owned.includes(id));
  if (missing.length === 0) return null;
  const worth = (some: Cosmetic[]) => some.reduce((sum, item) => sum + (priceOf(item, from) || 1), 0);
  const share = Math.max(1, Math.round((bundle.price * worth(missing)) / worth(items)));
  return {
    price: withSale(share, now, off, from),
    full: missing.reduce((sum, { id }) => sum + (offerOf(id, now, from, off)?.price ?? 0), 0),
    until: bundle.until,
    missing: missing.map(({ id }) => id),
  };
}

/** The parts of the look that stand next to a name. Missing parts are plain. */
export type Look = Partial<Record<Exclude<LookPart, 'banner' | 'panel'>, string>> & { member?: MemberTier };
/** A Profile Banner the Player uploaded themselves. */
export const OWN_BANNER = 'own';
export interface OwnBanner {
  url: string;
  moving: boolean;
}
export type ProfileBanner = { id: string } | OwnBanner;

export interface Member {
  tier: MemberTier;
  until: number;
}

/** What a Player has to dress up with. */
export interface Wardrobe {
  owned: string[];
  /** For the banner also `OWN_BANNER`. */
  wearing: Partial<Record<LookPart, string>>;
  picture: OwnBanner | null;
  /** Staff do not let them upload any more. */
  stopped: boolean;
  /** null without a Membership, or once it ran out. */
  member: Member | null;
}
/** Elite lends every Panel and Profile Banner while it lasts. */
export function mayWear(id: string, { owned, member }: Pick<Wardrobe, 'owned' | 'member'>, from: Settings = rules): boolean {
  if (owned.includes(id)) return true;
  const known = cosmetic(id, from);
  return member?.tier === 'elite' && !!known && (known.members === 'elite' || known.part === 'panel' || known.part === 'banner');
}
/** Own pictures come with a Membership, or for good with Moving Picture. */
export const mayUpload = ({ owned, member }: Pick<Wardrobe, 'owned' | 'member'>): boolean => member !== null || owned.includes(MOVING_UPLOADS);

/** The price agreed to travels with the purchase, as for an ID. */
export const buyCosmeticSchema = z.object({ id: z.string().max(40), price: z.number().int().min(1) });
/** null goes back to plain. */
export const wearSchema = z.object({ part: z.enum(LOOKS), id: z.string().max(40).nullable() });


const MAX_SIDE = 4096;
/**
 * What an uploaded picture is, from its first bytes, or null when it cannot be used. The app turns still pictures into
 * WebP before it sends them, so WebP and GIF are all there is. A picture with a huge side would freeze whoever sees it.
 */
export function pictureOf(bytes: Uint8Array): { type: 'webp' | 'gif'; moving: boolean } | null {
  if (bytes.length < 30) return null;
  const text = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
  const small = (at: number) => bytes[at]! | (bytes[at + 1]! << 8);
  const fits = (width: number, height: number) => width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE;
  if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return fits(small(6), small(8)) ? { type: 'gif', moving: true } : null;
  if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WEBP') return null;
  switch (text(12, 4)) {
    case 'VP8X': {
      const side = (at: number) => 1 + (small(at) | (bytes[at + 2]! << 16));
      return fits(side(24), side(27)) ? { type: 'webp', moving: (bytes[20]! & 2) !== 0 } : null;
    }
    case 'VP8 ':
      return fits(small(26) & 0x3fff, small(28) & 0x3fff) ? { type: 'webp', moving: false } : null;
    case 'VP8L':
      return fits(1 + (small(21) & 0x3fff), 1 + (((bytes[22]! >> 6) | (bytes[23]! << 2) | (bytes[24]! << 10)) & 0x3fff)) ? { type: 'webp', moving: false } : null;
    default:
      return null;
  }
}
