// Walks the layout without a browser: the parent can follow the whole route,
// every start and room view stands in free space, the baby gets through every
// shortcut and the parent through none. Usage: node tools/check.mjs
import { buildShowroom, ROUTE, SHORTCUTS, STARTS, VIEWS } from '../showroom.js';
import { placementCollider, blocked, resolve, PARENT, BABY } from '../physics.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'models/manifest.json'), 'utf8'));
const colliders = [];
const any = () => new Proxy(function () {}, { get: (_, p) => (p === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), construct: () => any(), set: () => true });
const api = {
  collide(x0, z0, x1, z1, y0 = 0, y1 = 3) { colliders.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1 }); },
  box(x, y, z, w, h, d, c, o = {}) { if (o.solid) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y - h / 2, y1: y + h / 2 }); return any(); },
  put(key, x, z, rot = 0, opts = {}) { const c = placementCollider(manifest, { key, x, y: opts.y || 0, z, rot, opts }); if (c) colliders.push(c); },
  rng: (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, PAL: {},
};
buildShowroom(new Proxy(api, { get: (t, k) => (k in t ? t[k] : any()) }));

const fails = [];
const say = (c) => `box x ${c.x0.toFixed(2)}..${c.x1.toFixed(2)}, z ${c.z0.toFixed(2)}..${c.z1.toFixed(2)}, y ${c.y0.toFixed(2)}..${c.y1.toFixed(2)}`;
// Crawl or walk in a straight line, sliding along what is in the way.
function travel(p, [x, z, tx, tz]) {
  for (let i = 0; i < 400; i++) {
    const d = Math.hypot(tx - x, tz - z);
    if (d < 0.08) return true;
    const [nx, nz] = resolve(colliders, p, x + (tx - x) / d * 0.05, z + (tz - z) / d * 0.05);
    if (blocked(colliders, p, nx, nz)) return false; // wedged, as in the game
    x = nx; z = nz;
  }
  return false;
}
for (let i = 1; i < ROUTE.length; i++) {
  const [ax, az] = ROUTE[i - 1], [bx, bz] = ROUTE[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
  for (let k = 0; k <= n; k++) {
    const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, c = blocked(colliders, PARENT, x, z);
    if (c) { fails.push(`route: the parent is blocked at ${x.toFixed(1)}, ${z.toFixed(1)} by ${say(c)}`); break; }
  }
}
STARTS.forEach((s, i) => { for (const [who, p] of [['parent', PARENT], ['baby', BABY]]) { const c = blocked(colliders, p, s[who][0], s[who][1]); if (c) fails.push(`start ${i + 1}: the ${who} starts inside ${say(c)}`); } });
VIEWS.forEach((s, i) => { for (const [who, p] of [['parent', PARENT], ['baby', BABY]]) { const c = blocked(colliders, p, s[who][0], s[who][1]); if (c) fails.push(`view ${i + 1}: the ${who} stands inside ${say(c)}`); } });
for (const s of SHORTCUTS) {
  if (!travel(BABY, s.path)) fails.push(`shortcut: the baby cannot get through the ${s.name}`);
  if (travel(PARENT, s.path)) fails.push(`shortcut: the parent gets through the ${s.name}`);
}
console.log(`${colliders.length} colliders, ${ROUTE.length - 1} route legs, ${SHORTCUTS.length} shortcuts, ${STARTS.length} starts`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('ok: the parent can walk the route; every shortcut lets the baby through and stops the parent');
