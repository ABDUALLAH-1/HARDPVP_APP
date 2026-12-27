import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAP_LEVELS, fromCountyPixels, type MapPlace, type PlaceKind } from '@hardpvp/shared';

const SOURCE = 'https://erlc-tools.com';
const TILES = `${SOURCE}/map-tiles/summer`;
const RETRY_MS = 60_000;
/** An address nobody can fill the disk or the memory through: only pictures the source lists are ever fetched. */
const MAX_BYTES = 2_000_000;

interface Listed {
  p: [number, number];
  t?: string;
}
const LISTS: [list: string, kind: PlaceKind][] = [
  ['landmarks', 'area'],
  ['buildings', 'building'],
  ['postal', 'postal'],
  ['numbers', 'number'],
  ['atms', 'atm'],
];

/**
 * The pictures and places of the county (ADR 0017). Each is fetched the first time somebody looks at it and kept in a
 * folder of the backend, so the source is asked once for everybody.
 */
export class County {
  readonly #fetch: typeof fetch;
  readonly #folder: string;
  readonly #running = new Map<string, Promise<Buffer | null>>();
  readonly #failed = new Map<string, number>();
  #present: Record<string, string> | null = null;
  #places: MapPlace[] | null = null;

  constructor(folder: string, fetcher: typeof fetch) {
    this.#folder = folder;
    this.#fetch = fetcher;
  }

  /** null where the county has nothing, and while the source does not answer. */
  async tile(level: number, x: number, y: number): Promise<Buffer | null> {
    const across = MAP_LEVELS[level];
    if (across === undefined || !(x >= 0 && x < across && y >= 0 && y < across)) return null;
    if (!this.#present) {
      const meta = await this.#kept('meta.json', `${TILES}/meta.json`);
      if (!meta) return null;
      this.#present = (JSON.parse(meta.toString('utf8')) as { present: Record<string, string> }).present;
    }
    if (this.#present[level]?.[y * across + x] !== '1') return null;
    return this.#kept(`${level}-${x}-${y}.webp`, `${TILES}/z${level}/${x}_${y}.webp`);
  }

  async places(): Promise<MapPlace[]> {
    if (this.#places) return this.#places;
    const file = await this.#kept('places.json', `${SOURCE}/mapdata-summer.json`);
    if (!file) return [];
    const lists = JSON.parse(file.toString('utf8')) as Record<string, Listed[] | undefined>;
    const round = (n: number) => Math.round(n * 10) / 10;
    this.#places = LISTS.flatMap(([list, kind]) =>
      (lists[list] ?? []).map(({ p, t }) => {
        const { x, z } = fromCountyPixels(...p);
        return { kind, name: t ?? 'ATM', x: round(x), z: round(z) };
      }),
    );
    return this.#places;
  }

  #kept(name: string, url: string): Promise<Buffer | null> {
    let running = this.#running.get(name);
    if (!running) {
      running = this.#read(name, url).finally(() => this.#running.delete(name));
      this.#running.set(name, running);
    }
    return running;
  }

  async #read(name: string, url: string): Promise<Buffer | null> {
    const path = join(this.#folder, name);
    const own = await readFile(path).catch(() => null);
    if (own) return own;
    if (Date.now() - (this.#failed.get(name) ?? 0) < RETRY_MS) return null;
    try {
      const answer = await this.#fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      const body = Buffer.from(await answer.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error('Too large');
      if (name.endsWith('.json')) JSON.parse(body.toString('utf8'));
      this.#failed.delete(name);
      // A full disk only means that it is fetched again next time.
      await mkdir(this.#folder, { recursive: true })
        .then(() => writeFile(`${path}.new`, body))
        .then(() => rename(`${path}.new`, path))
        .catch(() => {});
      return body;
    } catch {
      this.#failed.set(name, Date.now());
      return null;
    }
  }
}
