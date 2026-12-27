// Writes ASSETS.md from assets.manifest.json, asking the Poly Haven API for each asset's name and authors.
import { readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const m = JSON.parse(await readFile(join(root, 'assets.manifest.json'), 'utf8'));
const info = async (id) => (await fetch(`https://api.polyhaven.com/info/${id}`, { headers: { 'User-Agent': 'asset-fetch-script/1.0' } })).json();
const kb = async (rel) => `${Math.round((await stat(join(root, 'site', rel))).size / 1024)} KB`;
const row = async (id, files) => {
  const i = await info(id);
  const sizes = (await Promise.all(files.map(kb))).join(', ');
  return `| ${files.map((f) => `\`site/${f}\``).join(', ')} | [${i.name}](https://polyhaven.com/a/${id}) | ${Object.keys(i.authors).join(', ')} | CC0 1.0 | ${sizes} |`;
};
const head = '| File | Source | Author | License | Size |\n| --- | --- | --- | --- | --- |';
const models = await Promise.all(m.models.map((id) => row(id, [`models/${id}.glb`])));
const textures = await Promise.all(Object.entries(m.textures).map(([id, maps]) => row(id, maps.map((k) => `tex/${id}_${k}.webp`))));
const hdris = await Promise.all(m.hdris.map((id) => row(id, [`env/${id}_1k.hdr`])));
const C = m.khronos.source;
const out = `# Imported assets

Every binary under \`site/models\`, \`site/tex\` and \`site/env\` comes from one of the two sources below. \`scripts/fetch-assets.mjs\` downloads each original, checks Poly Haven files against the md5 the Poly Haven API reports, and writes the smaller copy listed here: models packed into one GLB with WebP textures at the size \`assets.manifest.json\` names and meshes simplified to at most 0.15% error, surface textures re-encoded as 1024 px WebP. The HDRI is the unchanged 1k file.

## Poly Haven

License page, <https://polyhaven.com/license>, read 2026-12-26:

> Our assets are all licensed as CC0, which is effectively Public Domain even in jurisdictions that do not support the Public Domain.

### Models

${head}
${models.join('\n')}

### Surface textures

${head}
${textures.join('\n')}

### Environment light

${head}
${hdris.join('\n')}

## Khronos glTF Sample Assets

From <${C}>.

| File | Source | Author | License | Size |
| --- | --- | --- | --- | --- |
| \`site/models/GlamVelvetSofa.glb\` | [GlamVelvetSofa](${C}/Models/GlamVelvetSofa) | Eric Chadwick, Wayfair | CC BY 4.0 | ${await kb('models/GlamVelvetSofa.glb')} |
| \`site/models/SheenChair.glb\` | [SheenChair](${C}/Models/SheenChair) | Eric Chadwick, Wayfair | CC0 1.0 | ${await kb('models/SheenChair.glb')} |

GlamVelvetSofa's README says:

> © 2021, Wayfair, LLC. Creative Commons Attribution 4.0 International

This credit must stay with any copy of the sofa. The copy here is changed from the original: textures resized to 1024 px WebP and the mesh simplified.

SheenChair's README says:

> © 2020, Wayfair, LLC. Creative Commons Zero v1.0 Universal

## Code loaded at run time

| What | Source | License |
| --- | --- | --- |
| three.js 0.170.0, core and add-ons | <https://cdn.jsdelivr.net/npm/three@0.170.0/> | MIT, "Copyright © 2010-2024 three.js authors" |

## Made in this repository

\`site/parent.js\` is a copy of the animated parent from the parent-animation experiment (branch \`ghi-12-parent-animation\`, [pull request 20](https://github.com/albion-house/lost-in-the-store/pull/20)). The balloons, the neon sign, the planter ring, walls, floor slabs and rugs are built in \`site/store.js\`.
`;
await writeFile(join(root, 'ASSETS.md'), out);
console.log('ASSETS.md written');
