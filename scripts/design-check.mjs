// Design gate for app-screen concepts (stands in for the website gate of taste-skill).
// For each state (?state=<name>) at each window size: a screenshot, an axe run (WCAG 2 AA),
// and a layout check (horizontal overflow, text clipped by its box, elements outside the window).
//
//   node scripts/design-check.mjs design/v2/a/index.html [--states consent,framing,take,edit] [--sizes 1280x800,1024x700]
//
// Needs Chrome: set CHROME_PATH, or it tries the usual per-user and Program Files installs.
// Writes <folder>/shots/<state>-<w>.png and prints one line per state and size, then
// "DESIGN-CHECK: PASS" or "DESIGN-CHECK: FAIL (<n> issues)".
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const require = createRequire(import.meta.url);
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const args = process.argv.slice(2);
const file = path.resolve(args[0] ?? '');
if (!args[0] || !fs.existsSync(file)) {
  console.error('usage: node scripts/design-check.mjs <index.html> [--states a,b] [--sizes 1280x800,1024x700]');
  process.exit(2);
}
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i > 0 ? args[i + 1] : def;
};
const states = opt('--states', 'consent,framing,take,edit').split(',');
const sizes = opt('--sizes', '1280x800,1024x700').split(',').map((s) => s.split('x').map(Number));

const chrome = [
  process.env.CHROME_PATH,
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && fs.existsSync(p));
if (!chrome) {
  console.error('DESIGN-CHECK: ERROR (no Chrome found; set CHROME_PATH)');
  process.exit(2);
}

// Serve the concept folder's parent tree so ../../data/takes.json and sibling assets resolve.
const root = path.resolve(path.dirname(file), '..', '..', '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/${path.relative(root, file).split(path.sep).join('/')}`;

const shots = path.join(path.dirname(file), 'shots');
fs.mkdirSync(shots, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
let issues = 0;
try {
  for (const state of states) {
    for (const [w, h] of sizes) {
      const page = await browser.newPage();
      await page.setViewport({ width: w, height: h });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${base}?state=${encodeURIComponent(state)}&still=1`, { waitUntil: 'networkidle0' });
      await page.evaluate(() => document.fonts?.ready);
      await new Promise((r) => setTimeout(r, 600));
      const out = path.join(shots, `${state}-${w}.png`);
      await page.screenshot({ path: out });
      const layout = await page.evaluate(() => {
        const found = [];
        const doc = document.documentElement;
        if (doc.scrollWidth > window.innerWidth + 1) found.push(`page scrolls sideways (${doc.scrollWidth}px > ${window.innerWidth}px)`);
        if (doc.scrollHeight > window.innerHeight + 1) found.push(`page scrolls vertically (${doc.scrollHeight}px > ${window.innerHeight}px); an app screen must fit its window`);
        for (const col of document.querySelectorAll('.win')) {
          if (col.scrollHeight > col.clientHeight + 1) found.push(`the window column scrolls (${col.scrollHeight}px > ${col.clientHeight}px); it must fit too`);
        }
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          const name = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.classList[0] ? '.' + el.classList[0] : ''}`;
          if (text && (el.scrollWidth > el.clientWidth + 1) && /hidden|clip/.test(cs.overflowX + cs.overflow) && cs.textOverflow !== 'ellipsis') found.push(`text clipped in ${name}`);
          if (text && (r.right > window.innerWidth + 1 || r.left < -1)) found.push(`text outside the window: ${name}`);
        }
        return [...new Set(found)].slice(0, 12);
      });
      await page.evaluate(axeSource); // CDP evaluate, so the page keeps its own CSP (an inline script tag would be refused)
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
        return r.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
      });
      const n = layout.length + axe.length + errors.length;
      issues += n;
      console.log(`${n ? 'FAIL' : 'ok  '} ${state} ${w}x${h} → ${path.relative(process.cwd(), out)}`);
      for (const l of layout) console.log(`     layout: ${l}`);
      for (const a of axe) console.log(`     axe: ${a}`);
      for (const e of errors) console.log(`     js: ${e}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(issues ? `DESIGN-CHECK: FAIL (${issues} issues)` : 'DESIGN-CHECK: PASS');
process.exit(issues ? 1 : 0);
