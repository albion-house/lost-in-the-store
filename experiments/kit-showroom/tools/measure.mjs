// Measures every kit model's bounding box and writes models/manifest.json.
// Usage: node tools/measure.mjs   (run from experiments/kit-showroom)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'models');

function readGltfJson(path) {
  const buf = readFileSync(path);
  if (path.endsWith('.gltf')) return JSON.parse(buf.toString('utf8'));
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}

function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function bbox(g) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const visit = (i, m) => {
    const n = g.nodes[i];
    const w = mul(m, trs(n));
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION];
      for (let c = 0; c < 8; c++) {
        const v = [c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]];
        for (let k = 0; k < 3; k++) {
          const t = w[k] * v[0] + w[4 + k] * v[1] + w[8 + k] * v[2] + w[12 + k];
          min[k] = Math.min(min[k], t); max[k] = Math.max(max[k], t);
        }
      }
    }
    for (const c of n.children || []) visit(c, w);
  };
  for (const s of g.scenes[g.scene || 0].nodes) visit(s, I);
  return { min, max };
}

const out = {};
const r = (v) => v.map((x) => Math.round(x * 1000) / 1000);
for (const kit of ['kenney', 'kaykit']) {
  for (const f of readdirSync(join(root, kit)).sort()) {
    if (!/\.(glb|gltf)$/.test(f)) continue;
    const g = readGltfJson(join(root, kit, f));
    const b = bbox(g);
    out[`${kit}/${f.replace(/\.(glb|gltf)$/, '')}`] = {
      file: `models/${kit}/${f}`, min: r(b.min), max: r(b.max),
      materials: (g.materials || []).map((m) => m.name),
    };
  }
}
writeFileSync(join(root, 'manifest.json'), JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"'));
console.log(Object.keys(out).length, 'models');
