import type { Cosmetic } from '@hardpvp/shared';
import { mark } from './texts.ts';

/** What kind of Cosmetic it is. */
export const COSMETIC_PART: Record<Cosmetic['part'], string> = {
  panel: mark('Profile panels'),
  banner: mark('Profile banners'),
  font: mark('Name fonts'),
  color: mark('Name colors'),
  frame: mark('Profile frames'),
  upload: mark('Your own moving picture'),
};
