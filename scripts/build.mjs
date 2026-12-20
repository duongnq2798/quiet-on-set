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
fs.mkdirSync('dist/styles', { recursive: true });
fs.mkdirSync('dist/styles/fonts', { recursive: true });
for (const f of ['fonts.css', 'tokens.css', 'base.css', 'app.css']) fs.copyFileSync(`src/renderer/styles/${f}`, `dist/styles/${f}`);
const fontFiles = [
  ['@fontsource/urbanist', 'urbanist-latin-500-normal.woff2'],
  ['@fontsource/urbanist', 'urbanist-latin-600-normal.woff2'],
  ['@fontsource/geist-mono', 'geist-mono-latin-400-normal.woff2'],
  ['@fontsource/geist-mono', 'geist-mono-latin-500-normal.woff2'],
];
for (const [pkg, file] of fontFiles) fs.copyFileSync(`node_modules/${pkg}/files/${file}`, `dist/styles/fonts/${file}`);
fs.copyFileSync('node_modules/@fontsource/urbanist/LICENSE', 'dist/styles/fonts/Urbanist-OFL.txt');
fs.copyFileSync('node_modules/@fontsource/geist-mono/LICENSE', 'dist/styles/fonts/GeistMono-OFL.txt');
fs.copyFileSync('src/renderer/index.html', 'dist/index.html');

// Design harness (dev only; main never loads it): the same screen, drawn from design/data/takes.json.
await build({
  ...common,
  entryPoints: ['src/renderer/preview/harness.ts'],
  outfile: 'dist/preview.js',
  platform: 'browser',
  format: 'iife',
  logLevel: 'warning',
});
const shell = fs.readFileSync('src/renderer/index.html', 'utf8');
if (!shell.includes('<script src="renderer.js"></script>')) throw new Error('index.html lost its renderer script tag');
fs.writeFileSync('dist/preview.html', shell.replace('<script src="renderer.js"></script>', '<script src="preview.js"></script>'));
