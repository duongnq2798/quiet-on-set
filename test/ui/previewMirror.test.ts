import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { previewFrame } from '../../src/main/preview';

describe('camera preview mirror', () => {
  it('is mirrored exactly once: in main, not again in CSS', () => {
    // 2×1 RGB frame: left pixel red, right pixel blue → mirrored output starts blue.
    const f = previewFrame(new Uint8Array([255, 0, 0, 0, 0, 255]), 2, 1, 6, 0, 2)!;
    expect([...f.rgba.slice(0, 3)]).toEqual([0, 0, 255]);
    const css = fs.readFileSync('src/renderer/styles/app.css', 'utf8');
    const rule = css.match(/#preview\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).not.toMatch(/scaleX\(-1\)/);
  });
});
