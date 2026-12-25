import { readdirSync, readFileSync } from 'node:fs';

/** The pictures, styles and script of the website by file name. `build.mjs` puts them inside the one file the host runs. */
const folder = new URL('./assets/', import.meta.url);
export const assets: ReadonlyMap<string, Buffer> = new Map(readdirSync(folder).map((name) => [name, readFileSync(new URL(name, folder))]));
