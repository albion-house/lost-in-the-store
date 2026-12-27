// The showroom without a browser, for the build and the tests: every box a
// player can bump into, and the kit files the layout uses packed end to end.
import { readFileSync } from 'node:fs'
import { buildShowroom, placementCollider } from './kit.js'

const kit = new URL('../../experiments/kit-showroom/', import.meta.url)
const read = file => readFileSync(new URL(file, kit))
// Stands in for three.js: accepts any call and returns itself.
const any = () =>
  new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : any()),
    apply: () => any(),
    construct: () => any(),
    set: () => true
  })

export function layout() {
  const manifest = JSON.parse(read('models/manifest.json'))
  const colliders = [],
    keys = new Set()
  const box = (x0, z0, x1, z1, y0, y1) =>
    colliders.push({
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      z0: Math.min(z0, z1),
      z1: Math.max(z0, z1),
      y0,
      y1
    })
  const api = {
    PAL: {},
    rng: seed => () =>
      (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296,
    collide: (x0, z0, x1, z1, y0 = 0, y1 = 3) => box(x0, z0, x1, z1, y0, y1),
    box(x, y, z, w, h, d, color, o = {}) {
      if (o.solid)
        box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y - h / 2, y + h / 2)
      return any()
    },
    put(key, x, z, rot = 0, opts = {}) {
      if (!manifest[key])
        throw new Error('The layout names a model the kits do not have: ' + key)
      keys.add(key)
      const collider = placementCollider(manifest, {
        key,
        x,
        y: opts.y || 0,
        z,
        rot,
        opts
      })
      if (collider) colliders.push(collider)
    }
  }
  buildShowroom(new Proxy(api, { get: (t, k) => (k in t ? t[k] : any()) }))

  const used = [...keys].sort()
  const files = used.flatMap(key =>
    key.startsWith('kaykit/')
      ? [manifest[key].file, manifest[key].file.replace('.gltf', '.bin')]
      : [manifest[key].file]
  )
  if (used.some(key => key.startsWith('kaykit/')))
    files.push('models/kaykit/furniturebits_texture.png')
  const index = {},
    parts = []
  let at = 0
  for (const file of files) {
    const bytes = read(file)
    index[file] = [at, bytes.length]
    parts.push(bytes)
    at += bytes.length
  }
  return {
    colliders: colliders.map(c =>
      Object.fromEntries(
        Object.entries(c).map(([k, v]) => [k, Math.round(v * 1000) / 1000])
      )
    ),
    pack: Buffer.concat(parts),
    index: {
      files: index,
      models: Object.fromEntries(used.map(key => [key, manifest[key]]))
    }
  }
}
