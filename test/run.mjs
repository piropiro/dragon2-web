import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
await build({ entryPoints: ['test/all.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.cache/test.mjs', loader: { '.txt': 'text' }, logLevel: 'error' });
await import(pathToFileURL(resolve('node_modules/.cache/test.mjs')).href);
