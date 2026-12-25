import { createCanvas, loadImage } from '@napi-rs/canvas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ limit: 100_000, background: null as Buffer | null }));
vi.mock('../config/env.js', () => ({ loadEnv: () => ({ cardMemoryLimitMb: state.limit }) }));
vi.mock('../db/models/Cards.js', () => ({
  CardBackgroundModel: {
    findOne: () => ({ lean: async () => (state.background ? { data: state.background } : null) }),
  },
}));

const { cleanBackground, jpegSize, renderWelcomeCard } = await import('../services/imageCard.js');
const { directionOf, drawableName, drawableText } = await import('../services/cardText.js');

const style = { backgroundColor: '#112233', accentColor: '#ff0000', textColor: '#ffffff' };
const base = { guildId: 'g', cfg: { core: { language: 'en' as const } }, style, name: 'sara', avatarUrl: null };
const words = { title: 'Welcome', subtitle: '' };

async function pixels(png: Buffer) {
  const image = await loadImage(png);
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  return { image, at: (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)] };
}
const jpeg = async (width: number, height: number, color = '#00ff00') => {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  return canvas.encode('jpeg', 90);
};

beforeEach(() => {
  Object.assign(state, { limit: 100_000, background: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('names on cards', () => {
  it('lose what the font cannot draw, and become the username when nothing is left', () => {
    expect(drawableName('Sara 🎮', 'sara')).toBe('Sara');
    expect(drawableName('𝓢𝓪𝓻𝓪', 'sara')).toBe('Sara');
    expect(drawableName('محمد ⚔️ القحطاني', 'm')).toBe('محمد القحطاني');
    expect(drawableName('日本', 'taro_1')).toBe('taro_1');
    expect(drawableName('★·.·★', 'star')).toBe('star');
    expect(drawableName('a\u202eb\nc', 'x')).toBe('ab c');
    expect(drawableText('**Welcome** 🎉 Sara_1!')).toBe('Welcome Sara_1!');
  });

  it('are read in their own direction', () => {
    expect(directionOf('أهلًا Sara!')).toBe('rtl');
    expect(directionOf('12. Welcome سارة!')).toBe('ltr');
    expect(directionOf('99')).toBe('ltr');
  });
});

describe('a card', () => {
  /** How much of one half of the text area is drawn on. */
  const inked = (at: (x: number, y: number) => number[], from: number, to: number) => {
    let count = 0;
    for (let x = from; x < to; x += 2) for (let y = 110; y < 170; y += 2) if (at(x, y)[0]! > 200) count++;
    return count;
  };

  it('has the right size and colors, with the text next to the picture', async () => {
    const { image, at } = await pixels((await renderWelcomeCard({ ...base, title: 'Hi', subtitle: '' }))!);
    expect([image.width, image.height]).toEqual([934, 282]);
    expect(at(2, 2)).toEqual([0x11, 0x22, 0x33]);
    expect(inked(at, 262, 500)).toBeGreaterThan(20);
    expect(inked(at, 600, 874)).toBe(0);
  });

  it('is mirrored in Arabic', async () => {
    const cfg = { core: { language: 'ar' as const } };
    const { at } = await pixels((await renderWelcomeCard({ ...base, cfg, title: 'محمد', subtitle: '' }))!);
    expect(inked(at, 434, 672)).toBeGreaterThan(20);
    expect(inked(at, 60, 334)).toBe(0);
  });

  it('works with the longest texts, and with no texts', async () => {
    const long = 'W'.repeat(400);
    expect(await renderWelcomeCard({ ...base, title: long, subtitle: long })).toBeTruthy();
    expect(await renderWelcomeCard({ ...base, title: '', subtitle: '' })).toBeTruthy();
  });

  it('shows the uploaded background, and the color when it is gone', async () => {
    state.background = await jpeg(934, 282);
    const withId = { ...base, style: { ...style, backgroundId: 'a'.repeat(24) }, title: 'Hi', subtitle: '' };
    const [red, green] = (await pixels((await renderWelcomeCard(withId))!)).at(5, 5);
    expect(green).toBeGreaterThan(240);
    expect(red).toBeLessThan(20);
    state.background = Buffer.from('broken');
    expect((await pixels((await renderWelcomeCard(withId))!)).at(5, 5)).toEqual([0x11, 0x22, 0x33]);
    state.background = null;
    expect((await pixels((await renderWelcomeCard(withId))!)).at(5, 5)).toEqual([0x11, 0x22, 0x33]);
  });

  it('only ever loads avatars from Discord, and does without when that fails', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      throw new Error('timeout');
    });
    for (const avatarUrl of [
      'http://169.254.169.254/latest',
      'https://cdn.discordapp.com.evil.example/a.png',
      'https://cdn.discordapp.com/avatars/1/a.png',
    ]) {
      expect(await renderWelcomeCard({ ...base, ...words, avatarUrl })).toBeTruthy();
    }
    expect(asked).toEqual(['https://cdn.discordapp.com/avatars/1/a.png']);
  });

  it('is left out when memory is short or too many are waiting', async () => {
    state.limit = 1;
    expect(await renderWelcomeCard({ ...base, ...words })).toBeNull();
    state.limit = 100_000;
    const many = await Promise.all(Array.from({ length: 30 }, () => renderWelcomeCard({ ...base, ...words })));
    expect(many.filter(Boolean)).toHaveLength(10);
    expect(await renderWelcomeCard({ ...base, ...words })).toBeTruthy();
  });
});

describe('an uploaded background', () => {
  it('must be a JPEG in the size of a card', async () => {
    const good = await jpeg(934, 282);
    expect(jpegSize(good)).toEqual({ width: 934, height: 282 });
    const clean = await cleanBackground(good);
    expect(jpegSize(clean as Buffer)).toEqual({ width: 934, height: 282 });
    for (const bad of [
      await jpeg(935, 282),
      await createCanvas(934, 282).encode('png'),
      Buffer.from('<svg onload="x"/>'),
      Buffer.alloc(0),
      Buffer.from([0xff, 0xd8, 0xff]),
    ]) {
      expect(await cleanBackground(bad)).toBe('not_a_card_picture');
    }
  });

  it('is not unpacked when its header claims a gigantic size', async () => {
    const huge = await jpeg(934, 282);
    const frame = huge.indexOf(Buffer.from([0xff, 0xc0]));
    huge.writeUInt16BE(65_000, frame + 5);
    expect(await cleanBackground(huge)).toBe('not_a_card_picture');
  });

  it('that is broken inside is refused, not stored', async () => {
    const broken = (await jpeg(934, 282)).subarray(0, 300);
    expect(await cleanBackground(broken)).not.toBeInstanceOf(Buffer);
  });
});
