// Renders screenshots of the running page with the repository's pinned Playwright Chromium.
// usage: node scripts/shots.mjs [name=px,pz,yaw,pitch/bx,bz,yaw,pitch ...]   (no args: one auto-stroll frame)
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const out = join(homedir(), '.cache', 'lost-in-the-store', 'poc');
await mkdir(out, { recursive: true });
const url = process.env.URL ?? 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.type(), m.text().slice(0, 300)); });
page.on('requestfailed', (r) => console.log('[failed]', r.url(), r.failure()?.errorText));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
try {
await page.goto(url);
await page.waitForFunction(() => window.showroom?.ready, null, { timeout: 60000 });
const shots = process.argv.slice(2);
if (!shots.length) shots.push('stroll=');
for (const s of shots) {
  const [name, spec] = s.split('=');
  if (spec) {
    const [p, b] = spec.split('/').map((v) => (v ? v.split(',').map(Number) : null));
    await page.evaluate(([p, b]) => window.showroom.pose(p, b), [p, b]);
  } else await page.evaluate(() => window.showroom.release());
  await page.waitForTimeout(spec ? 900 : 4000);
  const file = join(out, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(file);
}
} finally { await browser.close(); }
