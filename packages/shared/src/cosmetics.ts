import { z } from 'zod';
import { rules, type Settings } from './settings.ts';
import { withSale } from './stars.ts';

/** What of a Player's look can be changed, one Cosmetic each. */
export const LOOKS = ['banner', 'font', 'color', 'frame'] as const;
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
}
const some = (part: LookPart, price: number, names: Record<string, string>, own: Record<string, number> = {}): Cosmetic[] =>
  Object.entries(names).map(([key, name]) => ({ id: `${part}-${key}`, part, name, price: own[key] ?? price }));

/** Whoever has this may upload moving pictures. */
export const MOVING_UPLOADS = 'upload-moving';
export const COSMETICS: readonly Cosmetic[] = [
  ...some('banner', 2000, {
    sirens: 'Sirens', night: 'Night Drive', embers: 'Embers', aurora: 'Aurora', storm: 'Storm', stars: 'Star Field',
  }, { storm: 2500, aurora: 2500 }),
  { id: MOVING_UPLOADS, part: 'upload', name: 'Moving Picture', price: 3500 },
  ...some('font', 1000, {
    lalezar: 'Lalezar', rakkas: 'Rakkas', kufi: 'Reem Kufi', ruqaa: 'Aref Ruqaa', lemonada: 'Lemonada', marhey: 'Marhey', handjet: 'Handjet', blaka: 'Blaka',
  }, { blaka: 1500, handjet: 1500 }),
  ...some('color', 700, {
    ice: 'Ice', mint: 'Mint', rose: 'Rose', amber: 'Amber', fire: 'Fire', ocean: 'Ocean', violet: 'Violet', gold: 'Gold',
  }, { fire: 1200, ocean: 1200, violet: 1200, gold: 1800 }),
  ...some('frame', 1000, {
    steel: 'Steel', neon: 'Neon', patrol: 'Patrol', flame: 'Flame', crystal: 'Crystal', crown: 'Crown Gold',
  }, { patrol: 1400, flame: 1400, crown: 2000 }),
];
const byId = new Map(COSMETICS.map((cosmetic) => [cosmetic.id, cosmetic]));
export const cosmetic = (id: string): Cosmetic | null => byId.get(id) ?? null;

export interface Offer {
  price: number;
  /** The end of its sale. null while nobody set one. */
  until: number | null;
}
/** What a Cosmetic costs now, or null while it is not for sale. Whoever has it keeps it either way. */
export function offerOf(id: string, now: number, from: Settings = rules): Offer | null {
  const known = cosmetic(id);
  if (!known) return null;
  const { price, until } = from.cosmetics?.[id] ?? { price: known.price, until: null };
  return price === 0 || (until !== null && until <= now) ? null : { price: withSale(price, now), until };
}

/** The parts of the look that stand next to a name. Missing parts are plain. */
export type Look = Partial<Record<Exclude<LookPart, 'banner'>, string>>;
/** A Profile Banner the Player uploaded themselves. */
export const OWN_BANNER = 'own';
export interface OwnBanner {
  url: string;
  moving: boolean;
}
export type ProfileBanner = { id: string } | OwnBanner;

/** What a Player has to dress up with. */
export interface Wardrobe {
  owned: string[];
  /** For the banner also `OWN_BANNER`. */
  wearing: Partial<Record<LookPart, string>>;
  picture: OwnBanner | null;
  /** Staff do not let them upload any more. */
  stopped: boolean;
}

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
