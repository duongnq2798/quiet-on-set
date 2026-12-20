import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../src/renderer');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (d.name === 'preview' ? [] : files(path.join(dir, d.name))) : [path.join(dir, d.name)]);

describe('renderer makes no third-party requests', () => {
  it('has no external URL except the SVG namespace', () => {
    const hits = files(root)
      .filter((f) => /\.(html|css|ts)$/.test(f))
      .flatMap((f) => (fs.readFileSync(f, 'utf8').match(/https?:\/\/[^\s"')]+/g) ?? [])
        .filter((u) => !u.startsWith('http://www.w3.org/'))
        .map((u) => `${path.relative(root, f)}: ${u}`));
    expect(hits).toEqual([]);
  });

  it('keeps the CSP', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(html).toContain("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'");
  });

  it('loads only local fonts', () => {
    const css = fs.readFileSync(path.join(root, 'styles/fonts.css'), 'utf8');
    expect(css).toMatch(/url\("fonts\/urbanist-latin-600-normal\.woff2"\)/);
    expect(css).not.toMatch(/fontshare|googleapis|gstatic/);
  });
});
