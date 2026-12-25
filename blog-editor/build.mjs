// bundles the writing page into site/. run: npm ci && npm run build
import { build } from 'esbuild';
import { readdirSync, rmSync } from 'node:fs';
const out = new URL('../site/', import.meta.url).pathname;
for (const f of readdirSync(out)) if (/^write-\w+-[A-Z0-9]+\.js$/.test(f)) rmSync(out + f);
await build({ entryPoints: { write: 'src/write.js' }, outdir: out, bundle: true, splitting: true, format: 'esm', minify: true, target: ['safari16', 'chrome110', 'firefox115'],
  chunkNames: 'write-[name]-[hash]', legalComments: 'none', define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' }, logLevel: 'info' });
