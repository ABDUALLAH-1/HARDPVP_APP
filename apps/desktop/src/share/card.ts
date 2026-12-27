import { BRAND } from '@hardpvp/brand';
import { rankSvg } from '@hardpvp/brand/ranks';
import { otherTeam, type MatchDetail, type TeamIndex } from '@hardpvp/shared';
import { barsText, clockText, dateText, facts, language, rankText, t } from '@hardpvp/ui';

const WIDTH = 1200;
const HEIGHT = 675;
const FONT = "'Saira Variable', 'Cairo Variable', sans-serif";
/** The angle of the logo: how far a shape leans for each pixel of its height. */
const LEAN = 0.48;

function picture(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 6_000);
    // Without this the browser would refuse to turn the canvas into a file.
    image.crossOrigin = 'anonymous';
    image.onload = () => (clearTimeout(timer), resolve(image));
    image.onerror = () => (clearTimeout(timer), resolve(null));
    image.src = url;
  });
}

/** The result of a Match as a PNG, seen from the side of `viewerId` when they played in it. */
export async function drawCard(m: MatchDetail, viewerId: string | null): Promise<Blob> {
  const first: TeamIndex = m.players.find((p) => p.id === viewerId)?.team ?? m.winner ?? 0;
  const sides = [first, otherTeam(first)] as const;
  const [arena, faces, ranks] = await Promise.all([
    m.arenaImage ? picture(m.arenaImage) : null,
    Promise.all(m.players.map(async (p) => [p.id, await picture(p.avatarUrl)] as const)).then((all) => new Map(all)),
    Promise.all(
      m.players.map(async (p) => [p.id, p.rank?.level ? await picture(`data:image/svg+xml,${encodeURIComponent(rankSvg(p.rank.level, p.rank.tier ?? 3))}`) : null] as const),
    ).then((all) => new Map(all)),
    document.fonts.load(`800 40px ${FONT}`, 'HARDPVP هارد'),
    document.fonts.load(`600 24px ${FONT}`, 'HARDPVP هارد'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext('2d')!;
  const rtl = language() === 'ar';
  const write = (text: string, x: number, y: number, size: number, options: { color?: string; weight?: number; align?: CanvasTextAlign; most?: number } = {}) => {
    const { color = '#fff', weight = 700, align = 'left', most } = options;
    c.font = `${weight} ${size}px ${FONT}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    c.direction = rtl ? 'rtl' : 'ltr';
    c.fillText(text, x, y, most);
  };
  const leaning = (x: number, y: number, w: number, h: number) => {
    const shift = h * LEAN;
    c.beginPath();
    c.moveTo(x + shift, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - shift, y + h);
    c.lineTo(x, y + h);
    c.closePath();
  };

  // The Arena behind everything, dark enough to read on.
  c.fillStyle = '#07090c';
  c.fillRect(0, 0, WIDTH, HEIGHT);
  if (arena) {
    const scale = Math.max(WIDTH / arena.width, HEIGHT / arena.height);
    const [w, h] = [arena.width * scale, arena.height * scale];
    c.drawImage(arena, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
  }
  c.fillStyle = 'rgba(4, 6, 10, 0.74)';
  c.fillRect(0, 0, WIDTH, HEIGHT);

  // The mark of HARDPVP.
  const [left, top, wide] = BRAND.mark.viewBox.split(' ').map(Number) as [number, number, number];
  const shade = c.createLinearGradient(left, 0, left + wide, 0);
  shade.addColorStop(0, BRAND.deep);
  shade.addColorStop(1, BRAND.ice);
  c.save();
  c.translate(56, 40);
  c.scale(92 / wide, 92 / wide);
  c.translate(-left, -top);
  c.fillStyle = shade;
  c.beginPath();
  BRAND.mark.points.split(' ').forEach((point) => c.lineTo(...(point.split(',').map(Number) as [number, number])));
  c.closePath();
  c.fill();
  c.restore();
  write('HARDPVP', 166, 84, 36, { weight: 800 });
  const kind = m.friendly ? t('{mode} between friends', { mode: m.mode }) : m.ranked ? t('{mode} ranked', { mode: m.mode }) : t('{mode} unranked', { mode: m.mode });
  write(facts(kind, m.arenaName), WIDTH - 56, 68, 25, { align: 'right', most: 700 });
  write(facts(dateText(m.endedAt, { dateStyle: 'medium' }), clockText(m.durationMs)), WIDTH - 56, 102, 21, { align: 'right', weight: 500, color: '#aeb6c0' });

  // The score, on the two leaning plates of the overlay.
  const plate = { y: 162, w: 190, h: 124 };
  const overlap = plate.h * LEAN - 8;
  const start = (WIDTH - plate.w * 2 + overlap) / 2;
  const blue = c.createLinearGradient(start, 0, start + plate.w, 0);
  blue.addColorStop(0, BRAND.deep);
  blue.addColorStop(1, BRAND.ice);
  sides.forEach((team, i) => {
    const x = start + i * (plate.w - overlap);
    leaning(x, plate.y, plate.w, plate.h);
    c.fillStyle = i === 0 ? blue : '#fff';
    c.fill();
    write(String(m.score[team]), x + plate.w / 2, plate.y + 92, 88, { weight: 800, align: 'center', color: i === 0 ? '#fff' : '#000' });
  });

  sides.forEach((team, i) => {
    const mirrored = i === 1;
    const edge = mirrored ? WIDTH - 56 : 56;
    const from = (offset: number) => (mirrored ? edge - offset : edge + offset);
    const align = mirrored ? 'right' : 'left';
    const won = m.winner === team;
    write(m.winner === null ? t('No winner') : won ? t('Won') : t('Lost'), edge, 250, 50, { weight: 800, align, color: won ? BRAND.ice : '#aeb6c0' });
    m.players
      .filter((p) => p.team === team)
      .forEach((p, row) => {
        const y = 336 + row * 104;
        const face = faces.get(p.id);
        const size = 78;
        const x = mirrored ? edge - size : edge;
        c.save();
        c.beginPath();
        c.rect(x, y, size, size);
        c.clip();
        c.fillStyle = '#1b2028';
        c.fillRect(x, y, size, size);
        if (face) c.drawImage(face, x, y, size, size);
        else write(p.name.slice(0, 2).toUpperCase(), x + size / 2, y + 51, 34, { align: 'center' });
        c.restore();
        write(p.name, from(size + 18), y + 35, 32, { align, most: 300 });
        const deeds = t('{kills} kills, {deaths} deaths', { kills: p.kills, deaths: p.deaths });
        write(facts(deeds, p.forfeited ? t('Left the match') : !!p.bars && barsText(p.bars)), from(size + 18), y + 67, 22, { align, weight: 500, color: '#c9d0d8', most: 330 });
        const badge = ranks.get(p.id);
        if (badge && p.rank) {
          c.drawImage(badge, mirrored ? from(430) - 74 : from(430), y - 4, 74, 74);
          write(rankText(p.rank), from(430 + 37), y + 90, 17, { align: 'center', weight: 600, color: '#c9d0d8' });
        }
      });
  });

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('The picture could not be made.')))), 'image/png'));
}
