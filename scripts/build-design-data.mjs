// Bundles design/data/make-takes.ts with esbuild and runs it.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const out = path.join(os.tmpdir(), 'qos-make-takes.cjs');
await build({ entryPoints: ['design/data/make-takes.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'warning' });
execFileSync(process.execPath, [out], { stdio: 'inherit' });
