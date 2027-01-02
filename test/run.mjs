import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { basename, resolve } from 'node:path';

// TypeScript を1つにまとめて動かす。何も指定しなければ全テスト
const entry = process.argv[2] ?? 'test/all.ts', outfile = `node_modules/.cache/${basename(entry, '.ts')}.mjs`;
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile, loader: { '.txt': 'text' }, logLevel: 'error' });
await import(pathToFileURL(resolve(outfile)).href);
