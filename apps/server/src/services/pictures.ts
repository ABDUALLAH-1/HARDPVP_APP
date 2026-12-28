import { randomUUID } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pictureOf } from '@hardpvp/shared';
import { UserError } from './errors.ts';

const FILE = /^[0-9a-f-]{36}\.(webp|gif)$/;
const DAY = 86_400_000;

export interface Picture {
  type: string;
  size: number;
  body: ReadStream;
}
/** The picture behind an address, read bit by bit so that many viewers do not fill the memory. */
export async function readPicture(folder: string, file: string): Promise<Picture | null> {
  const type = FILE.exec(file)?.[1];
  if (!type) return null;
  const path = join(folder, file);
  const found = await stat(path).catch(() => null);
  return found && { type: `image/${type}`, size: found.size, body: createReadStream(path) };
}
/** Half a picture is never found under its name. */
export async function writePicture(folder: string, type: string, bytes: Buffer): Promise<string> {
  const file = `${randomUUID()}.${type}`;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${file}.new`), bytes);
  await rename(join(folder, `${file}.new`), join(folder, file));
  return file;
}
export const removePicture = async (folder: string, file: string): Promise<void> => {
  if (FILE.test(file)) await rm(join(folder, file), { force: true });
};

export interface PicturesDeps {
  now: () => number;
  folder: string;
  urlOf: (file: string) => string;
  /** Everything a picture could still be shown in, as text. */
  usedIn: () => string;
}

/** The pictures owners upload for the Store and for Arenas. */
export class Pictures {
  readonly #d: PicturesDeps;

  constructor(deps: PicturesDeps) {
    this.#d = deps;
  }

  /** `data` is the picture in base64, because it travels like any other staff action, also through the dashboard. */
  async save(data: string): Promise<string> {
    const bytes = Buffer.from(data, 'base64');
    const picture = pictureOf(bytes);
    if (!picture || picture.moving) throw new UserError('bad_picture', 'That picture cannot be used. Try another one.');
    return this.#d.urlOf(await writePicture(this.#d.folder, picture.type, bytes));
  }

  read(file: string): Promise<Picture | null> {
    return readPicture(this.#d.folder, file);
  }

  /** Deletes what nothing shows any more. New ones wait a day, because whoever uploaded one may not have saved yet. */
  async tidy(): Promise<void> {
    const { folder, now, usedIn } = this.#d;
    const used = usedIn();
    for (const file of await readdir(folder).catch(() => [] as string[])) {
      if (used.includes(file)) continue;
      const found = await stat(join(folder, file)).catch(() => null);
      if (found && now() - found.mtimeMs > DAY) await rm(join(folder, file), { force: true });
    }
  }
}
