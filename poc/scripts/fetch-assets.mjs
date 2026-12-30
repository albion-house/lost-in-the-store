// Downloads the Poly Haven assets named in assets.manifest.json into .raw/<id>/ (one folder each,
// ignored by git), checks each file's md5 against the Poly Haven API, and packs each model into
// site/models/<id>.glb with WebP textures at the size the manifest names. HDRIs go to site/env, surface textures to site/tex.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, access, copyFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const raw = join(root, '.raw');
const manifest = JSON.parse(await readFile(join(root, 'assets.manifest.json'), 'utf8'));
const UA = { 'User-Agent': 'asset-fetch-script/1.0' };
const exists = (p) => access(p).then(() => true, () => false);

async function api(id) {
  const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA });
  if (!r.ok) throw new Error(`${id}: API ${r.status}`);
  return r.json();
}
async function get(url, md5, dest, base) {
  const full = resolve(dest);
  if (!full.startsWith(resolve(base) + sep)) throw new Error(`path leaves ${base}: ${dest}`);
  if (!url.startsWith('https://dl.polyhaven.org/')) throw new Error(`unexpected host: ${url}`);
  if (await exists(full)) return full;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (md5 && createHash('md5').update(buf).digest('hex') !== md5) throw new Error(`md5 mismatch: ${url}`);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, buf);
  return full;
}
const optimize = (src, out, size) => run(join(root, 'node_modules', '.bin', 'gltf-transform'), ['optimize', src, out, '--compress', 'quantize', '--texture-compress', 'webp',
  '--texture-size', String(size), '--simplify', 'true', '--simplify-ratio', '0.4', '--simplify-error', '0.0015', '--flatten', 'false', '--join', 'false', '--instance', 'false', '--palette', 'false'], { cwd: root });
async function khronos([id, m]) {
  const out = join(root, 'site', 'models', `${id}.glb`);
  if (await exists(out)) return;
  if (!m.url.startsWith('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/')) throw new Error(`unexpected host: ${m.url}`);
  const r = await fetch(m.url, { headers: UA });
  if (!r.ok) throw new Error(`${m.url}: ${r.status}`);
  const dir = join(raw, `khronos_${id}`);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${id}.glb`), Buffer.from(await r.arrayBuffer()));
  await optimize(join(dir, `${id}.glb`), out, manifest.textureSize?.[id] ?? 512);
  console.log('model', id);
}
async function model(id) {
  const out = join(root, 'site', 'models', `${id}.glb`);
  if (await exists(out)) return;
  const res = manifest.modelResolution?.[id] ?? '1k';
  const g = (await api(id)).gltf[res].gltf;
  const dir = join(raw, id);
  const gltf = await get(g.url, g.md5, join(dir, `${id}.gltf`), dir);
  for (const [rel, f] of Object.entries(g.include)) await get(f.url, f.md5, join(dir, rel), dir);
  await mkdir(dirname(out), { recursive: true });
  await optimize(gltf, out, manifest.textureSize?.[id] ?? 512);
  console.log('model', id);
}
async function hdri(id) {
  const f = (await api(id)).hdri['1k'].hdr;
  await get(f.url, f.md5, join(root, 'site', 'env', `${id}_1k.hdr`), join(root, 'site'));
  console.log('hdri', id);
}
async function texture([id, maps]) {
  const files = await api(id);
  const dir = join(raw, `tex_${id}`);
  const sharp = (await import('sharp')).default;
  const key = { diff: ['Diffuse', 'col_1'], nor: ['nor_gl'], arm: ['arm'] };
  for (const short of maps) {
    const f = key[short].map((k) => files[k]?.['1k']?.jpg).find(Boolean);
    if (!f) throw new Error(`${id}: no ${short} map`);
    const src = await get(f.url, f.md5, join(dir, `${short}.jpg`), dir);
    const dest = join(root, 'site', 'tex', `${id}_${short}.webp`);
    await mkdir(dirname(dest), { recursive: true });
    await sharp(src).resize(1024, 1024).webp({ quality: 82 }).toFile(dest);
  }
  console.log('texture', id);
}
async function pool(items, fn, n = 6) {
  const q = [...items];
  const errs = [];
  await Promise.all(Array.from({ length: n }, async () => {
    for (let x; (x = q.shift()); ) await fn(x).catch((e) => { errs.push(e.message); console.error('FAIL', x, e.message); });
  }));
  return errs;
}
const errs = [
  ...await pool(manifest.models, model),
  ...await pool(Object.entries(manifest.khronos?.models ?? {}), khronos),
  ...await pool(manifest.hdris, hdri),
  ...await pool(Object.entries(manifest.textures), texture),
];
if (errs.length) process.exitCode = 1;
