import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { readdir } from 'node:fs/promises';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const dir = new URL('../site/models/', import.meta.url).pathname;
for (const f of (await readdir(dir)).sort()) {
  const doc = await io.read(dir + f);
  const b = getBounds(doc.getRoot().listScenes()[0]);
  const s = b.max.map((v, i) => (v - b.min[i]).toFixed(2));
  console.log(f.replace('.glb', '').padEnd(28), 'w', s[0], 'h', s[1], 'd', s[2], ' min', b.min.map(v => v.toFixed(2)).join(','), ' meshes', doc.getRoot().listMeshes().length);
}
