import { build } from 'esbuild';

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
  // Optional parts of the MongoDB driver that are not used here.
  external: ['kerberos', '@mongodb-js/zstd', 'snappy', 'socks', 'gcp-metadata', 'mongodb-client-encryption', '@aws-sdk/credential-providers', 'aws4', 'bufferutil', 'utf-8-validate'],
  banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" },
});
