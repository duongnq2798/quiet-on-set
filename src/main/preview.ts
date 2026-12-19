import type { PreviewFrame } from '../shared/ipc';

/** Nearest-neighbour downscale to outW wide, mirrored for a selfie view, RGB/BGR/RGBA/BGRA in → RGBA out. */
export function previewFrame(buf: Uint8Array, w: number, h: number, stride: number, fmt: number, outW: number): PreviewFrame | null {
  if (fmt < 0 || fmt > 3) return null;
  const bpp = fmt < 2 ? 3 : 4;
  const r = fmt === 0 || fmt === 2 ? 0 : 2;
  const b = 2 - r;
  const scale = w / outW;
  const outH = Math.max(1, Math.round(h / scale));
  const rgba = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const row = Math.min(h - 1, Math.floor(y * scale)) * stride;
    for (let x = 0; x < outW; x++) {
      const o = row + Math.min(w - 1, Math.floor((outW - 1 - x) * scale)) * bpp;
      const d = (y * outW + x) * 4;
      rgba[d] = buf[o + r];
      rgba[d + 1] = buf[o + 1];
      rgba[d + 2] = buf[o + b];
      rgba[d + 3] = 255;
    }
  }
  return { w: outW, h: outH, rgba };
}
