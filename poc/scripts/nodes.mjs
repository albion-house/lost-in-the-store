import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const dir = new URL('../site/models/', import.meta.url).pathname;
for (const id of process.argv.slice(2)) {
  const doc = await io.read(dir + id + '.glb');
  console.log('==', id);
  const walk = (n, d) => { const b = getBounds(n); console.log(' '.repeat(d * 2) + n.getName(), n.getMesh() ? '[mesh]' : '', 'x', b.min[0].toFixed(2), b.max[0].toFixed(2), 'y', b.min[1].toFixed(2), b.max[1].toFixed(2), 'z', b.min[2].toFixed(2), b.max[2].toFixed(2)); n.listChildren().forEach(c => walk(c, d + 1)); };
  doc.getRoot().listScenes()[0].listChildren().forEach(n => walk(n, 0));
}
