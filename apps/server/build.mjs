import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';

/** Takes the place of `assets.ts`, which reads the files of the website from a folder the host does not have. */
const websiteAssets = {
  name: 'website-assets',
  setup({ onLoad }) {
    onLoad({ filter: /website[\\/]assets\.ts$/ }, async ({ path }) => {
      const folder = path.slice(0, -'.ts'.length);
      const files = await Promise.all((await readdir(folder)).map(async (name) => [name, await readFile(join(folder, name), 'base64')]));
      return { contents: `export const assets = new Map(${JSON.stringify(files)}.map(([name, body]) => [name, Buffer.from(body, 'base64')]));` };
    });
  },
};

// One file with everything inside, so the host needs no npm install.
await build({
  entryPoints: { server: 'src/main.ts', sim: 'src/sim/main.ts' },
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  minifySyntax: true,
  minifyWhitespace: true,
  legalComments: 'none',
  plugins: [websiteAssets],
  // Optional parts of the MongoDB driver that are not used here.
  external: ['kerberos', '@mongodb-js/zstd', 'snappy', 'socks', 'gcp-metadata', 'mongodb-client-encryption', '@aws-sdk/credential-providers', 'aws4', 'bufferutil', 'utf-8-validate'],
  banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" },
});
