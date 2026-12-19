import { describe, expect, it } from 'vitest';
import { previewFrame } from '../../src/main/preview';

describe('previewFrame', () => {
  it('downscales, mirrors and converts RGB to RGBA', () => {
    // 4×2 RGB, red value = x index × 10, stride padded to 16 bytes
    const w = 4, h = 2, stride = 16;
    const buf = new Uint8Array(stride * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf[y * stride + x * 3] = x * 10;
    const f = previewFrame(buf, w, h, stride, 0, 2)!;
    expect(f.w).toBe(2);
    expect(f.h).toBe(1);
    expect(Array.from(f.rgba.slice(0, 4))).toEqual([20, 0, 0, 255]); // mirrored: left pixel comes from x = 2
    expect(f.rgba[7]).toBe(255);
  });
  it('swaps channels for BGRA and rejects YUV formats', () => {
    const buf = new Uint8Array([1, 2, 3, 255]);
    expect(Array.from(previewFrame(buf, 1, 1, 4, 3, 1)!.rgba)).toEqual([3, 2, 1, 255]);
    expect(previewFrame(buf, 1, 1, 4, 4, 1)).toBeNull();
  });
});
