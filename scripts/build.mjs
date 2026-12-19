import { build } from 'esbuild';
import fs from 'node:fs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist');
const common = { bundle: true, sourcemap: true, logLevel: 'info', target: 'es2022' };

await build({
  ...common,
  entryPoints: ['src/main/main.ts'],
  outfile: 'dist/main.js',
  platform: 'node',
  format: 'cjs',
  external: ['electron', '@smartspectra/*'],
});
await build({
  ...common,
  entryPoints: ['src/preload/preload.ts'],
  outfile: 'dist/preload.js',
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
});
await build({
  ...common,
  entryPoints: ['src/renderer/app.ts'],
  outfile: 'dist/renderer.js',
  platform: 'browser',
  format: 'iife',
});
for (const f of ['index.html', 'app.css']) fs.copyFileSync(`src/renderer/${f}`, `dist/${f}`);
