import fs from 'node:fs';
import type { ChestSample } from '../../src/shared/ipc';

export interface Fixture {
  name: string;
  samples: ChestSample[];
  validation: { tMs: number; code: number }[];
  keys: { tMs: number; key: string; down: boolean }[];
  phases: { name: string; startMs: number; endMs: number }[];
}

export function loadFixture(name: 'run2' | 'shorts'): Fixture {
  return JSON.parse(fs.readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')) as Fixture;
}
