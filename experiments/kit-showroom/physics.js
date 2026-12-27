// Footprints and collision, kept free of three.js and the DOM so
// tools/check.mjs can walk the layout without a browser.
// A collider is a box { x0, x1, z0, z1, y0, y1 }. A player is a circle of
// radius r on the floor and h tall; a box whose underside is at or above h
// does not stop that player, which is how the baby gets under tables.
export const SCALE = { kenney: 2.1, kaykit: 0.72 };
const NO_COLLIDE = /\/(rug|pillow|books?$|book_|plantSmall|laptop|lamp(Round|Square)Table|lamp_table|lampWall|lampSquareCeiling|pictureframe|shelf_|computer|toaster|radio|kitchen(Blender|CoffeeMachine|Microwave|CabinetUpper)|hood|television|bear|speakerSmall|ceilingFan|paneling)/;
const TABLE_LIKE = /kenney\/(table(?!Coffee)|desk|kitchenBar$)|kaykit\/table_medium|kaykit\/table_small/;

export function footprint(manifest, key, opts = {}) {
  const info = manifest[key], s = (opts.s || 1) * SCALE[key.split('/')[0]];
  const sv = opts.sv || [1, 1, 1];
  return {
    s, w: (info.max[0] - info.min[0]) * s * sv[0], h: (info.max[1] - info.min[1]) * s * sv[1], d: (info.max[2] - info.min[2]) * s * sv[2],
    cx: (info.max[0] + info.min[0]) / 2, cz: (info.max[2] + info.min[2]) / 2, y0: info.min[1],
  };
}

// The collider for one placed model, or null when it has none.
export function placementCollider(manifest, p) {
  const f = footprint(manifest, p.key, p.opts);
  const a = p.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const ex = (c * f.w + s * f.d) / 2, ez = (s * f.w + c * f.d) / 2;
  let kind = p.opts.collide;
  if (kind === undefined) kind = p.y > 0.25 || NO_COLLIDE.test(p.key) ? 'none' : TABLE_LIKE.test(p.key) ? 'table' : 'solid';
  if (kind === 'none') return null;
  const pad = kind === 'table' ? 0 : -0.03;
  return { x0: p.x - ex - pad, x1: p.x + ex + pad, z0: p.z - ez - pad, z1: p.z + ez + pad, y0: kind === 'table' ? p.y + f.h - 0.14 : p.y, y1: p.y + f.h };
}

const stops = (c, p) => c.y0 < p.h && c.y1 > 0.06;

export function blocked(colliders, p, x, z) {
  for (const c of colliders) {
    if (!stops(c, p)) continue;
    const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
    const dx = x - nx, dz = z - nz;
    if (dx * dx + dz * dz < p.r * p.r - 1e-9) return c;
  }
  return null;
}

// Push a player at x, z out of every box it overlaps.
export function resolve(colliders, p, x, z) {
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const c of colliders) {
      if (!stops(c, p)) continue;
      const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= p.r * p.r) continue;
      hit = true;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (p.r - d) / d; x += dx * k; z += dz * k; }
      else { // centre is inside the box: leave by the nearest face
        const l = x - c.x0, r = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, r, t, b);
        if (m === l) x = c.x0 - p.r; else if (m === r) x = c.x1 + p.r; else if (m === t) z = c.z0 - p.r; else z = c.z1 + p.r;
      }
    }
    if (!hit) break;
  }
  return [x, z];
}

export const PARENT = { r: 0.3, h: 1.7 };
export const BABY = { r: 0.17, h: 0.5 };
