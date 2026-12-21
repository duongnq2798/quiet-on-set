// Renders each docs/diagrams/*.html to a PNG next to it (the <svg> only, at 2x) for the README.
// Usage: node scripts/render-diagrams.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found');

const dir = path.resolve('docs/diagrams');
const outDir = path.resolve(process.argv[2] ?? dir);
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.html'))) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(dir, f)).href, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  const svg = await page.$('svg');
  const out = path.join(outDir, f.replace(/\.html$/, '.png'));
  await svg.screenshot({ path: out });
  console.log('wrote', out);
  await page.close();
}
await browser.close();
