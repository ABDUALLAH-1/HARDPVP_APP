import { createHash } from 'node:crypto';
import { rankSvg } from '@hardpvp/brand/ranks';
import { LEVELS, type Level, type Tier } from '@hardpvp/shared';
import { assets } from './assets.ts';

/** Where the files of the website are. `/assets/` belongs to the dashboard. */
export const SITE_FILES = '/site/';

const TYPES: Record<string, string> = {
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};
const rankFile = (level: Level, tier: Tier | null): string => (tier ? `${level}-${tier}.svg` : `${level}.svg`);

const files = new Map(
  [
    ...assets,
    ...LEVELS.flatMap((level) =>
      (level === 'hardinet' ? [null] : ([1, 2, 3] as const)).map((tier) => [rankFile(level, tier), Buffer.from(rankSvg(level, tier ?? 3))] as const),
    ),
  ].map(([name, body]) => [
    name,
    { body, type: TYPES[name.split('.').at(-1)!]!, version: createHash('sha256').update(body).digest('hex').slice(0, 10) },
  ]),
);

export const siteFile = (name: string) => files.get(name);

/** The address of a file. It changes with the content, so browsers may keep it for good. */
export function fileUrl(name: string): string {
  const file = files.get(name);
  if (!file) throw new Error(`The website has no file ${name}`);
  return `${SITE_FILES}${name}?v=${file.version}`;
}
export const rankUrl = (level: Level, tier: Tier | null): string => fileUrl(rankFile(level, tier));
