import { MEMBER_TIERS, cosmetic, type Bundle, type Cosmetic, type LookPart, type MemberTier } from '@hardpvp/shared';
import { mark } from '@hardpvp/ui';
import { Mark } from '@hardpvp/brand/logo';
import { memo, type CSSProperties } from 'react';
import { BannerPicture } from './look.tsx';

/** One Cosmetic by itself, for its name on a card. */
export const PART_NAME: Record<Cosmetic['part'], string> = {
  panel: mark('Profile panel'),
  banner: mark('Profile banner'),
  frame: mark('Profile frame'),
  color: mark('Name color'),
  font: mark('Name font'),
  upload: mark('Your own moving picture'),
};
export const MEMBER_NAME: Record<MemberTier, string> = { plus: 'HARD Plus', elite: 'HARD Elite' };

/** Shows a color or a font, in no language. */
const LETTERS = 'Aa';

const TONES = {
  red: 'linear-gradient(160deg,#ff5a4a,#a30d22 50%,#2a0208)',
  gold: 'linear-gradient(160deg,#ffd877,#a8690c 52%,#2b1700)',
  black: 'linear-gradient(160deg,#4a525d,#171b21 50%,#050608)',
  violet: 'linear-gradient(160deg,#b98aff,#4d1ab0 52%,#13032f)',
  green: 'linear-gradient(160deg,#8af0b5,#0b6e4b 52%,#011c14)',
  blue: 'linear-gradient(160deg,#5de0e6,#004aad 55%,#001a47)',
  navy: 'linear-gradient(160deg,#1d4fa8,#0b1f4d 55%,#020814)',
} as const;
type Tone = keyof typeof TONES;
const TONE: Record<string, Tone> = {
  'panel-shards': 'red', 'panel-facet': 'gold', 'panel-hex': 'black', 'panel-bolt': 'violet', 'panel-topo': 'green', 'panel-chevron': 'navy', 'panel-burst': 'blue',
  'banner-sirens': 'navy', 'banner-night': 'navy', 'banner-embers': 'red', 'banner-aurora': 'green', 'banner-storm': 'black', 'banner-stars': 'violet',
  'frame-steel': 'black', 'frame-neon': 'blue', 'frame-patrol': 'navy', 'frame-flame': 'red', 'frame-crystal': 'violet', 'frame-crown': 'gold', 'frame-elite': 'blue',
  'color-ice': 'blue', 'color-mint': 'green', 'color-rose': 'violet', 'color-amber': 'gold', 'color-fire': 'red', 'color-ocean': 'navy', 'color-violet': 'violet', 'color-gold': 'gold',
  'font-lalezar': 'black', 'font-rakkas': 'violet', 'font-kufi': 'navy', 'font-ruqaa': 'black', 'font-lemonada': 'blue', 'font-marhey': 'violet', 'font-handjet': 'navy', 'font-blaka': 'black',
};
const toneOf = (id: string): Tone => TONE[id] ?? 'blue';
export const toneKey = (item: Cosmetic): string => toneOf(item.id);

/** White shapes for the colour behind them. The same numbers every time, so a Panel never changes. */
const PATTERNS: Record<string, (random: () => number) => string> = {
  shards: (r) => Array.from({ length: 15 }, () => {
    const x = r() * 440 - 20, y = r() * 420 - 60, w = 12 + r() * 46, h = 90 + r() * 230;
    return `<path d="M${x + h * 0.48} ${y}l${w} ${r() * 26}L${x + w * 0.5} ${y + h}l${-w * 0.8} ${-r() * 30}z" opacity="${0.12 + r() * 0.75}"/>`;
  }).join(''),
  facet: (r) => {
    let out = '';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const a = x * 80 - 20, b = y * 80 - 20;
      out += `<path d="M${a} ${b}h80l-80 80z" opacity="${r() ** 2 * 0.75}"/><path d="M${a + 80} ${b}v80h-80z" opacity="${r() ** 2 * 0.55}"/>`;
    }
    return out;
  },
  hex: (r) => {
    let out = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) {
      out += `<path d="M${x * 69 + (y % 2) * 34.5 - 10} ${y * 60 - 37}l32 18.5v37l-32 18.5l-32-18.5v-37z" opacity="${r() ** 3 * 0.8 + 0.04}"/>`;
    }
    return out;
  },
  bolt: () => '<path d="M250 -10L90 215h92L120 420L330 160H226L300 -10z"/><path d="M90 -10L-10 150h52L10 260L130 110H74L120 -10z" opacity=".35"/><path d="M390 120L300 262h52L320 420L440 240H372L420 120z" opacity=".35"/>',
  topo: () => Array.from({ length: 12 }, (_, i) => {
    const r = 18 + i * 25;
    const line = Array.from({ length: 61 }, (_, k) => {
      const a = (k / 60) * 2 * Math.PI, q = r * (1 + 0.16 * Math.sin(a * 3 + i * 0.35) + 0.1 * Math.cos(a * 2 - i * 0.2));
      return `${k ? 'L' : 'M'}${(215 + q * Math.cos(a) * 1.15).toFixed(1)} ${(180 + q * Math.sin(a)).toFixed(1)}`;
    }).join('');
    return `<path d="${line}z" fill="none" stroke="#fff" stroke-width="${i % 3 ? 3 : 8}" opacity="${i % 3 ? 0.5 : 0.9}"/>`;
  }).join(''),
  chevron: () => [0, 1, 2, 3].map((i) => `<path d="M${-50 + i * 105} 0h62l95 200l-95 200h-62l95-200z" opacity="${0.22 + i * 0.24}"/>`).join(''),
  burst: (r) => Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * 2 * Math.PI, w = 0.05 + r() * 0.03, long = 110 + r() * 190;
    const at = (b: number, d: number) => `${(200 + Math.cos(b) * d).toFixed(1)} ${(190 + Math.sin(b) * d).toFixed(1)}`;
    return `<path d="M${at(a - w, 26)}L${at(a, long)}L${at(a + w, 26)}z" opacity="${0.4 + r() * 0.6}"/>`;
  }).join('') + '<circle cx="200" cy="190" r="44"/>',
};
const Pattern = memo(function Pattern({ name }: { name: string }) {
  const draw = PATTERNS[name];
  if (!draw) return null;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" fill="#fff" aria-hidden dangerouslySetInnerHTML={{ __html: draw(random) }} />;
});

/** The Panel behind the character. Plain without one. */
export function PanelPicture({ id }: { id: string | null }) {
  if (!id) return null;
  const picture = cosmetic(id)?.picture;
  return (
    <span className="panel-art" style={{ background: TONES[toneOf(id)] }} aria-hidden>
      {picture ? <img src={picture} alt="" draggable={false} /> : <Pattern name={id.slice(6)} />}
    </span>
  );
}

function Ring({ id }: { id: string }) {
  return (
    <span className={`avatar framed hollow look-${id}`}>
      <span className="avatar">
        <Mark />
      </span>
    </span>
  );
}

/** A Cosmetic by itself, on its own colours. No player in it, so it shows what is sold and nothing else. */
export function Art({ item }: { item: Cosmetic }) {
  const { id, part, picture } = item;
  const drawn = () => {
    switch (part) {
      case 'panel':
        return picture ? <img className="fills" src={picture} alt="" draggable={false} /> : <Pattern name={id.slice(6)} />;
      case 'banner':
        return <span className="strip"><BannerPicture banner={{ id }} /></span>;
      case 'frame':
        return <Ring id={id} />;
      case 'upload':
        return <span className="strip"><BannerPicture banner={{ id: 'banner-aurora' }} /></span>;
      default:
        return <b className="letters"><bdi className={`look-${id}`}>{LETTERS}</bdi></b>;
    }
  };
  return (
    <>
      <span className={`tone ${part === 'panel' ? '' : 'dim'}`} style={{ '--tone': TONES[toneOf(id)] } as CSSProperties} />
      <span className="art" aria-hidden>{drawn()}</span>
    </>
  );
}

/** Its Panel with the banner and the frame on it, so one look says what is inside. */
export function BundleArt({ bundle }: { bundle: Bundle }) {
  const items = bundle.items.flatMap((id) => cosmetic(id) ?? []);
  const of = (part: LookPart) => items.find((item) => item.part === part);
  const panel = of('panel'), banner = of('banner'), frame = of('frame'), name = of('color') ?? of('font');
  return (
    <>
      <span className="tone" style={{ '--tone': TONES[toneOf((panel ?? items[0])?.id ?? '')] } as CSSProperties} />
      <span className="art" aria-hidden>
        {panel && (panel.picture ? <img className="fills" src={panel.picture} alt="" draggable={false} /> : <Pattern name={panel.id.slice(6)} />)}
        <span className="combo">
          {banner && <span className="strip"><BannerPicture banner={{ id: banner.id }} /></span>}
          {frame && <Ring id={frame.id} />}
          {!frame && name && <b className="letters"><bdi className={`look-${name.id}`}>{LETTERS}</bdi></b>}
        </span>
      </span>
    </>
  );
}

/** Behind cards that sell no Cosmetic. */
export function Backdrop({ tone, pattern }: { tone: Tone; pattern?: string }) {
  return (
    <>
      <span className={`tone ${pattern ? '' : 'dim'}`} style={{ '--tone': TONES[tone] } as CSSProperties} />
      {pattern && <span className="art side" aria-hidden><Pattern name={pattern} /></span>}
    </>
  );
}
export const MEMBERS_FIRST = [...MEMBER_TIERS].reverse();
