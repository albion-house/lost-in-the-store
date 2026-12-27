// Packs the kit files the layout uses into models/kit.pack (the files end to
// end) and models/kit.json (each file's offset and length), so the artifact
// ships two files instead of a hundred. Usage: node tools/pack.mjs
import { buildShowroom } from '../showroom.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'models/manifest.json'), 'utf8'));
const keys = new Set();
// Run the layout against a stand-in api that only records model names.
const any = () => new Proxy(function () {}, { get: (_, p) => (p === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), construct: () => any(), set: () => true });
buildShowroom(new Proxy({}, { get: (_, k) => k === 'put' ? (key) => keys.add(key) : k === 'rng' ? (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 : k === 'PAL' ? {} : any() }));
const files = [];
for (const k of [...keys].sort()) {
  if (!manifest[k]) throw new Error('The layout names a model the kits do not have: ' + k);
  files.push(manifest[k].file);
  if (k.startsWith('kaykit/')) files.push(manifest[k].file.replace('.gltf', '.bin'));
}
if ([...keys].some((k) => k.startsWith('kaykit/'))) files.push('models/kaykit/furniturebits_texture.png');
const index = {}, parts = []; let at = 0;
for (const f of files) { const b = readFileSync(join(root, f)); index[f] = [at, b.length]; parts.push(b); at += b.length; }
writeFileSync(join(root, 'models/kit.pack'), Buffer.concat(parts));
writeFileSync(join(root, 'models/kit.json'), JSON.stringify({ files: index, models: Object.fromEntries([...keys].sort().map((k) => [k, manifest[k]])) }));
console.log(`${keys.size} models, ${files.length} files, ${(at / 1024).toFixed(0)} KB packed`);
