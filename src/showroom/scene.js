// The TV's view of the Hazelnook showroom: Parent on the left half of one
// canvas, Baby on the right, each followed by a camera behind them, or seen
// through their own eyes. 1 unit = 1 m, y up, heading 0 faces +z.
// The Worker says where both stand; this file only draws them.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import kit from 'kit:index'
import colliders from 'kit:colliders'
import { buildShowroom, footprint, placementCollider, roomAt, STORE } from './kit.js'
import { advance, bodies, raise } from './sim.js'
import { blocked } from './kit.js'
import { best, framing, stand } from './camera.js'
import { createBaby, createParent } from './people.js'
import { createPlaymates } from './playmates.js'
import { createProps } from './props.js'
import { createParty } from './party.js'
import { createSprings } from './springs.js'
import { breakables, tag } from './breakables.js'
import { traps } from './traps.js'

const PAL = {
  oat: '#f1e6d4', cream: '#f7f0e4', hazel: '#7a5239', hazelDark: '#573a29', forest: '#24443a',
  clay: '#c8643f', blush: '#e6b8a0', moss: '#8da583', plum: '#6d4a5c', ink: '#2a211c', oak: '#c99f72'
}
// Kenney's kit names its materials; repaint each one into the store's palette.
const KENNEY_MAT = {
  wood: { color: '#c99f72' }, woodDark: { color: '#8b5b3d' },
  metal: { color: '#ddd5c8', roughness: 0.55 }, metalDark: { color: '#4b4641', roughness: 0.5 },
  metalMedium: { color: '#7d766d', roughness: 0.5 }, metalLight: { color: '#f3eee5', roughness: 0.6 },
  carpet: { color: '#c8643f' }, carpetDarker: { color: '#9a4a31' }, carpetWhite: { color: '#f6efe4' },
  carpetBlue: { color: '#8da583' }, _defaultMat: { color: '#f4ede2' },
  glass: { color: '#d6e4da', opacity: 0.35, roughness: 0.1 },
  lamp: { color: '#fff0cf', emissive: '#ffd9a0', emissiveIntensity: 1.6 },
  plant: { color: '#5c8f58' }, fur: { color: '#b98a62' }
}
const MIME = { glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', png: 'image/png' }

// A browser that draws in software gets the plain picture from the start.
function software() {
  const gl = document.createElement('canvas').getContext('webgl2')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  return /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')
}

export async function open({ canvas, pack, where, marks, progress }) {
  // 0 draws everything, 1 drops ambient occlusion, 2 drops shadows and sharpness.
  let plain = software() ? 2 : 0
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !plain, powerPreference: 'high-performance' })
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#e9dcc6')
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.42
  scene.add(new THREE.HemisphereLight('#fff1dc', '#8a6648', 0.38))
  const sun = new THREE.DirectionalLight('#ffe2bf', 1.7)
  sun.position.set(STORE.w / 2 + 7, 16, STORE.d / 2 + 5)
  sun.target.position.set(STORE.w / 2, 0, STORE.d / 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 40 })
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4
  scene.add(sun, sun.target)
  const lamps = []

  function canvasTex(w, h, draw, opts = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat) }
    return t
  }
  const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  const shade = (w, h, paint) => new THREE.MeshBasicMaterial({
    map: canvasTex(w, h, paint), transparent: true, opacity: 0.4, depthWrite: false, color: '#2a160c'
  })
  const blobMat = shade(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64)
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  })
  const stripMat = shade(8, 64, g => {
    const r = g.createLinearGradient(0, 0, 0, 64)
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r; g.fillRect(0, 0, 8, 64)
  })

  const placements = []
  const staticGroup = new THREE.Group(); scene.add(staticGroup)
  const matCache = new Map()
  function flat(color, extra = {}) {
    const k = color + JSON.stringify(extra)
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }))
    return matCache.get(k)
  }
  const api = {
    THREE, PAL, scene, flat, canvasTex, rng,
    box(x, y, z, w, h, d, color, o = {}) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? flat(color, o.mat) : color)
      m.position.set(x, y, z); if (o.rot) m.rotation.y = o.rot * Math.PI / 180
      m.castShadow = o.cast !== false; m.receiveShadow = true
      staticGroup.add(m)
      return m
    },
    // The Worker holds the boxes players bump into. The picture needs none.
    collide() {},
    strip(x0, z0, x1, z1, side, w = 0.55) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), w), stripMat)
      m.rotation.x = -Math.PI / 2
      const a = Math.atan2(z1 - z0, x1 - x0)
      m.rotation.z = -a + (side < 0 ? Math.PI : 0)
      m.position.set((x0 + x1) / 2 - Math.sin(a) * side * w / 2, 0.011, (z0 + z1) / 2 + Math.cos(a) * side * w / 2)
      m.renderOrder = 2; staticGroup.add(m)
    },
    blob(x, z, w, d, rot = 0, y = 0.013) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMat)
      m.rotation.x = -Math.PI / 2; m.rotation.z = rot * Math.PI / 180; m.position.set(x, y, z)
      m.renderOrder = 3; staticGroup.add(m)
    },
    put(key, x, z, rot = 0, opts = {}) { placements.push({ key, x, y: opts.y || 0, z, rot, opts }) },
    add(o) { staticGroup.add(o); return o },
    light(x, y, z, color = '#ffc88a', power = 16, dist = 10) {
      const l = new THREE.PointLight(color, power, dist, 1.8); l.position.set(x, y, z); scene.add(l); lamps.push(l); return l
    }
  }

  // The furniture arrives as one file. Hand each model inside it to the
  // loader as a blob, so nothing else is fetched.
  const bytes = await (await fetch(pack)).arrayBuffer()
  const packed = new Map()
  for (const [file, [at, len]] of Object.entries(kit.files))
    packed.set(file, URL.createObjectURL(new Blob([bytes.slice(at, at + len)], { type: MIME[file.split('.').pop()] })))
  const manager = new THREE.LoadingManager()
  manager.setURLModifier(url => packed.get(url.replace(/^\.\//, '')) || url)
  const loader = new GLTFLoader(manager)
  const models = new Map()

  // KayKit ships one small colour atlas whose fabrics are baby blue and yellow.
  // Repaint those two families into the store's palette, keeping the shading.
  function repaint(map, to) {
    const img = map.image, c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const g = c.getContext('2d'); g.drawImage(img, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data
    const hsl = { h: 0, s: 0, l: 0 }, col = new THREE.Color(), target = {}
    for (const k of ['blue', 'yellow']) { target[k] = {}; new THREE.Color(to[k]).getHSL(target[k], THREE.SRGBColorSpace) }
    for (let i = 0; i < px.length; i += 4) {
      col.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace)
      const h = hsl.h * 360
      const fam = hsl.s > 0.3 && h > 165 && h < 265 ? 'blue' : hsl.s > 0.78 && h > 25 && h < 68 ? 'yellow' : null
      if (!fam) continue
      const t = target[fam]
      col.setHSL(t.h, t.s, Math.max(0, Math.min(1, t.l * hsl.l / (fam === 'blue' ? 0.56 : 0.66))), THREE.SRGBColorSpace)
      const out = { r: 0, g: 0, b: 0 }; col.getRGB(out, THREE.SRGBColorSpace)
      px[i] = out.r * 255; px[i + 1] = out.g * 255; px[i + 2] = out.b * 255
    }
    g.putImageData(d, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT
    t.magFilter = map.magFilter; t.minFilter = map.minFilter; t.generateMipmaps = map.generateMipmaps
    return t
  }
  function kitMaterial(src, key, tint) {
    if (key.startsWith('kaykit/')) {
      const k = 'kaykit' + (tint ? JSON.stringify(tint) : '')
      if (!matCache.has(k)) {
        const m = src.clone(); m.roughness = 0.85; m.metalness = 0
        m.map = repaint(src.map, { blue: PAL.moss, yellow: '#ecd3b6', ...(tint || {}) })
        matCache.set(k, m)
      }
      return matCache.get(k)
    }
    const spec = { ...(KENNEY_MAT[src.name] || { color: '#' + src.color.getHexString() }) }
    if (tint && tint[src.name]) spec.color = tint[src.name]
    const { color, ...extra } = spec
    if (extra.opacity) extra.transparent = true
    return flat(color, extra)
  }
  function instantiate(p) {
    const f = footprint(kit.models, p.key, p.opts)
    const inner = models.get(p.key).clone(true)
    inner.position.set(-f.cx, p.opts.keepY ? 0 : -f.y0, -f.cz)
    const g = new THREE.Group(); g.add(inner)
    const sv = p.opts.sv || [1, 1, 1]
    g.scale.set(f.s * sv[0], f.s * sv[1], f.s * sv[2])
    g.rotation.y = p.rot * Math.PI / 180
    g.position.set(p.x, p.y, p.z)
    g.traverse(o => {
      if (!o.isMesh) return
      o.material = Array.isArray(o.material) ? o.material.map(m => kitMaterial(m, p.key, p.opts.tint)) : kitMaterial(o.material, p.key, p.opts.tint)
      o.castShadow = p.opts.cast !== false; o.receiveShadow = true
    })
    staticGroup.add(g)
    if (p.y < 0.05 && p.opts.blob !== false && f.h > 0.12) api.blob(p.x, p.z, f.w + 0.5, f.d + 0.5, -p.rot)
  }
  // Merge every static mesh that shares a material into one draw call.
  function mergeStatic() {
    staticGroup.updateMatrixWorld(true)
    const buckets = new Map(), keep = []
    staticGroup.traverse(o => {
      if (!o.isMesh) return
      if (o.material.transparent || Array.isArray(o.material) || o.userData.keep || o.userData.ceiling) { if (!o.userData.ceiling) keep.push(o); return }
      const k = o.material.uuid + (o.castShadow ? 'c' : 'n')
      if (!buckets.has(k)) buckets.set(k, { mat: o.material, cast: o.castShadow, geos: [] })
      let g = o.geometry.clone().applyMatrix4(o.matrixWorld)
      if (g.index) g = g.toNonIndexed()
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      if (!g.attributes.normal) g.computeVertexNormals()
      buckets.get(k).geos.push(g)
    })
    const merged = new THREE.Group()
    for (const b of buckets.values()) {
      const m = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat)
      m.castShadow = b.cast; m.receiveShadow = true; merged.add(m)
    }
    for (const o of keep) { const w = o.matrixWorld.clone(); o.removeFromParent(); w.decompose(o.position, o.quaternion, o.scale); merged.add(o) }
    const top = staticGroup.getObjectByName('ceiling'); if (top) merged.add(top)
    scene.remove(staticGroup); scene.add(merged)
  }

  buildShowroom(api)
  const keys = [...new Set(placements.map(p => p.key))]
  let done = 0
  await Promise.all(keys.map(async key => {
    models.set(key, (await loader.loadAsync(kit.models[key].file)).scene)
    progress(++done, keys.length)
  }))
  placements.forEach(instantiate)
  mergeStatic()
  const props = createProps(THREE, flat)
  scene.add(props.group)
  const party = createParty(THREE, { calm: matchMedia('(prefers-reduced-motion: reduce)').matches })
  scene.add(party.group)
  const springs = createSprings(THREE, flat)
  scene.add(springs.group)
  const playmates = createPlaymates(THREE, flat, canvasTex, blobMat, canvas)
  scene.add(playmates.group)

  // What a camera must stay out of and see past: every collision box, and
  // the furniture nobody bumps into, such as a shelf of boxes or a wall cabinet.
  const sight = [...colliders]
  for (const p of placements) {
    if (placementCollider(kit.models, p)) continue
    const f = footprint(kit.models, p.key, p.opts)
    const a = p.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
    const ex = (c * f.w + s * f.d) / 2, ez = (s * f.w + c * f.d) / 2
    if (f.h < 0.3 || Math.min(ex, ez) < 0.15) continue
    sight.push({ x0: p.x - ex, x1: p.x + ex, z0: p.z - ez, z1: p.z + ez, y0: p.y, y1: p.y + f.h })
  }

  // Each player's own body sits on its own layer. Through their own eyes
  // their camera never sees it; from behind it does.
  const people = [
    { who: 'a', body: createParent(THREE), eye: 1.65, pitch: -0.05, lead: 0, fov: 68, cam: new THREE.PerspectiveCamera(68, 1, 0.05, 80), layer: 1, top: 2.0 },
    { who: 'b', body: createBaby(THREE), eye: 0.35, pitch: 0.17, lead: 0.12, fov: 74, cam: new THREE.PerspectiveCamera(74, 1, 0.03, 80), layer: 2, top: 0.75 }
  ]
  for (const p of people) {
    p.body.group.traverse(o => { o.layers.set(p.layer); if (o.isMesh) o.castShadow = true })
    // Keep feet grounded on screens that have dropped real-time shadows.
    const width = p.who === 'a' ? 0.92 : 0.65
    p.shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, width), blobMat)
    p.shadow.rotation.x = -Math.PI / 2
    p.shadow.layers.set(p.layer)
    p.shadow.renderOrder = 4
    scene.add(p.body.group, p.shadow)
    p.cam.rotation.order = 'YXZ'
    p.frame = framing[p.who]
    Object.assign(p, { rise: 0, peek: 0, fell: null, x: 0, z: 0, a: 0, off: [0, 0, 0], bob: 0, said: null, face: 0, idle: 0, gaze: 0, yaw: 0, tilt: p.frame.tilt, back: p.frame.far })
  }
  people[0].cam.layers.enable(2); people[1].cam.layers.enable(1)

  // The view: from behind each player, or through their eyes. The V key and
  // a small button switch it, and this browser remembers it for the room.
  const room = 'view-' + (new URLSearchParams(location.search).get('tv') || '')
  let third = localStorage.getItem(room) !== 'first', mix = third ? 1 : 0
  const toggle = document.createElement('button')
  toggle.id = 'perspective'
  const show = () => {
    toggle.textContent = third ? 'View: from behind' : 'View: own eyes'
    toggle.title = 'Press V to switch between the view from behind and through their own eyes'
    canvas.dataset.view = third ? 'third' : 'first'
    canvas.setAttribute('aria-label', third
      ? 'The showroom with Parent seen from behind on the left and Baby on the right'
      : 'The showroom through Parent’s eyes on the left and Baby’s on the right')
  }
  const flip = () => { third = !third; localStorage.setItem(room, third ? 'third' : 'first'); show() }
  toggle.onclick = () => { flip(); toggle.blur() }
  addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'v' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) flip()
  })
  show()
  const full = document.querySelector('#full')
  if (full) full.after(toggle); else canvas.after(toggle)

  function makeComposer(cam) {
    const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }))
    c.addPass(new RenderPass(scene, cam))
    const ao = new GTAOPass(scene, cam, 4, 4)
    ao.blendIntensity = 1.0
    ao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.5, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false })
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 })
    c.addPass(ao); c.addPass(new OutputPass())
    return c
  }

  // The reunion: one camera for the whole screen, on both of them.
  const shot = new THREE.PerspectiveCamera(42, 1, 0.05, 80)
  shot.layers.enable(1); shot.layers.enable(2)
  let since = 0
  // A place to film Parent from: in front if the room allows, and as far
  // back as it allows, with nothing taller than a table in between.
  function film(parent) {
    let best
    for (const far of [3.2, 2.6, 2, 1.5])
      for (const side of [0.5, -0.5, 1.1, -1.1, 0, 1.9, -1.9, Math.PI]) {
        const a = parent.a + side
        let clear = true
        for (let d = 0.4; d <= far + 0.3 && clear; d += 0.1)
          clear = !blocked(colliders.filter(c => c.y1 > 1.1), { r: 0.05, h: 1.2 }, parent.x + Math.sin(a) * d, parent.z + Math.cos(a) * d)
        if (clear) return [a, far]
        best ??= [a, 1.2]
      }
    return best
  }
  // A roof the baby cannot sit up under: a crawl hole, the tunnel, a table.
  const low = (x, z) => colliders.some(c => c.y0 >= 0.45 && c.y0 < 0.7 && x > c.x0 - 0.15 && x < c.x1 + 0.15 && z > c.z0 - 0.15 && z < c.z1 + 0.15)

  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
  // Where the Worker's last answer puts a player this instant.
  const predicted = p => {
    const [x, z, a, steer, forward, left, strafe = 0] = p.said
    return advance(colliders, bodies[p.who], [x, z, a], [steer, forward, strafe], Math.min((performance.now() - p.heard) / 1000, left))
  }
  // How far a player looks up or down this instant, from -1 to 1. A Worker
  // from before 0.8.0 says nothing about it: level.
  const gazing = p => raise(p.said[7] ?? 0, p.said[8] ?? 0, Math.min((performance.now() - p.heard) / 1000, p.said[5]))
  // The most a gaze tips each camera, in radians. From behind it only tips
  // the lens where the camera already stands, so the player stays in the
  // picture and the camera goes nowhere new.
  const tips = { eyes: 0.6, behind: { a: 0.24, b: 0.3 } }
  const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), eyes = new THREE.Quaternion()
  function mark(el, viewer, target, x0, w, h) {
    v3.set(target.x, target.top, target.z).project(viewer.cam)
    let sx = v3.x, sy = v3.y
    if (v3.z > 1) { sx = -sx; sy = -1; if (Math.abs(sx) < 0.3) sx = sx < 0 ? -1 : 1 }
    sx = Math.max(-0.92, Math.min(0.92, sx)); sy = Math.max(-0.8, Math.min(0.8, sy))
    el.style.transform = `translate(${x0 + (sx * 0.5 + 0.5) * w}px, ${(0.5 - sy * 0.5) * h}px) translate(-50%, -50%)`
    const d = Math.hypot(target.x - viewer.x, target.z - viewer.z)
    el.lastElementChild.textContent = d < 10 ? d.toFixed(1) + ' m' : Math.round(d) + ' m'
  }

  // A fall or a spring, shown to whoever caused it: words that float in
  // their half of the screen where it happened, and a glance that way if it
  // is off to the side or behind.
  const notices = []
  function notice(who, [x, y, z], text, glance = true) {
    const p = people[who === 'a' ? 0 : 1]
    const el = document.createElement('div')
    el.className = 'fall'
    el.dataset.who = who
    el.textContent = text
    canvas.after(el)
    notices.push({ el, p, at: [x, y, z], age: 0 })
    if (glance) p.fell = { x, z, age: 0 }
  }
  const drop = n => { n.el.remove(); notices.splice(notices.indexOf(n), 1) }
  let last = performance.now(), slow = 0, grade = -1, won = false, riding, known, flying
  function frame(time) {
    requestAnimationFrame(frame)
    if (!people[0].said) return
    const dt = Math.min((time - last) / 1000, 0.1); last = time
    // A TV that cannot keep up gets a plainer picture, a step at a time.
    slow = dt > 1 / 24 ? slow + dt : Math.max(0, slow - dt)
    if (slow > 2.5 && plain < 2) { plain++; slow = 0 }
    if (grade !== plain) {
      grade = plain
      renderer.setPixelRatio(plain === 2 ? Math.min(devicePixelRatio, 1) * 0.6 : Math.min(devicePixelRatio, 2))
      renderer.shadowMap.enabled = plain < 2
      sun.castShadow = plain < 2
      lamps.forEach((l, i) => (l.visible = plain < 2 || i % 2 === 0))
      scene.traverse(o => o.material && (o.material.needsUpdate = true))
    }
    const w = canvas.clientWidth, h = canvas.clientHeight, half = Math.floor(w / 2)
    renderer.setSize(w, h, false)
    renderer.setScissorTest(true)
    // Switching views glides the camera out from the eyes, or back in.
    mix += ((third ? 1 : 0) - mix) * (1 - Math.exp(-dt * 7))
    if (Math.abs((third ? 1 : 0) - mix) < 0.002) mix = third ? 1 : 0
    // The baby's ride on springy furniture, if one is under way.
    const air = won ? null : springs.update(dt)
    if (air && air.part !== riding && air.part !== 'windup') people[1].body.play('giggle')
    if (air && !riding) people[1].body.play('startle')
    riding = air?.part
    for (const p of people) {
      const [x, z, a] = predicted(p)
      const up = p.who === 'b' ? air : null
      p.rise = up ? up.y : 0
      // A correction from the Worker eases in, so the camera never snaps.
      const fade = Math.exp(-dt * 10)
      p.off = p.off.map(v => v * fade)
      const nx = up ? up.x : x + p.off[0], nz = up ? up.z : z + p.off[1]
      const moved = Math.hypot(nx - p.x, nz - p.z)
      // The body faces where it travels: a step sideways or backwards shows
      // as a walk that way, while the camera stays behind the heading.
      const going = !won && !up && moved > 0.3 * dt ? Math.atan2(nx - p.x, nz - p.z) : null
      p.bob += moved
      const turning = Math.abs(turn(p.a, a + p.off[2])) > 0.3 * dt
      p.x = nx; p.z = nz; p.a = a + p.off[2]
      // Standing still in the open, they look about for each other: round one
      // way, then the other, so the camera behind them sees a face.
      // Any push still held, looking up or down included, is not standing still.
      // Nor is a ride through the air, or the moment after knocking something
      // over, when the view glances at it: the body faces its heading again.
      const pushing = p.said[3] || p.said[4] || p.said[6] || p.said[8]
      p.idle = going !== null || turning || pushing || won || up || p.fell || low(p.x, p.z) ? 0 : p.idle + dt
      const glance = p.idle > 1.3 ? (Math.floor((p.idle - 1.3) / 2.8) % 2 ? -2.05 : 2.05) : 0
      p.face += turn(p.face, going ?? p.a + glance) * (1 - Math.exp(-dt * (going !== null ? 11 : glance ? 2.4 : 6)))
      // Moving against the way the body faces counts as a negative speed.
      const ahead = going === null || Math.cos(going - p.face) >= 0
      // All three turns, so a baby set down from Parent's arms sits level again.
      const place = () => { p.body.group.position.set(p.x, 0, p.z); p.body.group.rotation.set(0, p.face, 0) }
      const other = people[p.who === 'a' ? 1 : 0]
      p.body.toward.set(other.x, other.top * 0.7, other.z)
      // Found: Parent turns to the baby, and Baby goes where Parent's arms are.
      if (won && p.who === 'a') { p.a += turn(p.a, Math.atan2(other.x - p.x, other.z - p.z)) * Math.min(1, dt * 8); p.face = p.a }
      p.body.found(won)
      place()
      const held = won && p.who === 'b' && other.body.carry
      p.body.walk(up ? 0 : (ahead ? 1 : -1) * moved / Math.max(dt, 1e-3), dt, held || (!up && low(p.x, p.z)))
      place()
      // In the air: off the floor and leaning back into the throw.
      if (up) { p.body.group.position.y = up.y; p.body.group.rotation.x = up.lean }
      if (held) {
        held.updateWorldMatrix(true, false)
        const ease = Math.min(1, since * 2.5)
        p.body.group.position.lerp(held.getWorldPosition(v3), ease)
        p.body.group.quaternion.slerp(held.getWorldQuaternion(q4), ease)
      }
      p.shadow.visible = !held
      p.shadow.position.set(p.x, 0.025, p.z)
      const baby = p.who === 'b'
      const wob = baby ? Math.sin(p.bob * 9) * 0.014 : Math.sin(p.bob * 4.4) * 0.022
      // A glance: for a moment the view turns toward what just fell, unless
      // it is already in front, then comes back.
      let aside = 0
      if (p.fell) {
        p.fell.age += dt
        const way = turn(p.a, Math.atan2(p.fell.x - p.x, p.fell.z - p.z))
        if (p.fell.age < 1.3 && Math.abs(way) > 0.35 && Math.hypot(p.fell.x - p.x, p.fell.z - p.z) > 0.25) aside = way
        if (p.fell.age > 1.3 || won) p.fell = null
      }
      p.peek += (aside - p.peek) * (1 - Math.exp(-dt * 6))
      if (Math.abs(p.peek) < 0.002 && !aside) p.peek = 0
      // From behind: the camera swings round after the heading, leans to the
      // height that gives the best view, comes in at once when something
      // would be in the way and drifts back out when the way is clear.
      const f = p.frame
      // The gaze eases in like the heading, and levels out for the hug.
      p.gaze += ((won ? 0 : gazing(p)) - p.gaze) * (1 - Math.exp(-dt * 14))
      p.yaw += turn(p.yaw, p.a + p.peek) * (1 - Math.exp(-dt * 8))
      p.tilt += (best(sight, f, p.x, p.z, p.yaw) - p.tilt) * (1 - Math.exp(-dt * 3.5))
      const [cx, cy, cz, far] = stand(sight, f, p.x, p.z, p.yaw, p.tilt, Math.min(f.far, p.back + dt * 1.8))
      p.back = far
      if (mix < 1) {
        p.cam.position.set(p.x + Math.sin(p.a) * p.lead, p.eye + wob + p.rise, p.z + Math.cos(p.a) * p.lead)
        p.cam.rotation.set(p.pitch + p.gaze * tips.eyes, p.a + p.peek + Math.PI, baby ? Math.sin(p.bob * 4.5) * 0.02 : 0)
        eyes.copy(p.cam.quaternion); v3.copy(p.cam.position)
      }
      if (mix > 0) {
        // Close in, or looking down from high up, it aims at the player; with
        // room, a little ahead of them, so they sit low in the picture.
        const lead = f.ahead * Math.min(1, far / f.far) * Math.cos(p.tilt)
        // A baby in the air takes the camera up with it.
        p.cam.position.set(cx, cy + p.rise * 0.75, cz)
        p.cam.up.set(0, 1, 0)
        p.cam.lookAt(p.x + Math.sin(p.yaw) * lead, f.look + p.rise * 0.85, p.z + Math.cos(p.yaw) * lead)
        p.cam.rotateX(p.gaze * tips.behind[p.who])
        if (mix < 1) { p.cam.position.lerpVectors(v3, p.cam.position, mix); p.cam.quaternion.slerpQuaternions(eyes, p.cam.quaternion, mix) }
      }
      p.cam.fov = p.fov + (f.fov - p.fov) * mix
      // Under a low shelf there may be less space than the head itself.
      // Hide only our own mesh until the camera clears it.
      if (mix * far > (baby ? 0.32 : 0.53)) p.cam.layers.enable(p.layer); else p.cam.layers.disable(p.layer)
      p.glance = turn(p.a, p.face)
    }
    const loose = playmates.update(dt, people, sight, won)
    marks[0].style.visibility = loose ? 'hidden' : ''
    // How far each drawn body has turned from its heading, in radians.
    canvas.dataset.faces = people.map(p => p.glance.toFixed(2)).join(' ')
    // Where each camera stands, for anyone reading the page.
    canvas.dataset.cams = people.map(p => p.cam.position.toArray().map(n => n.toFixed(2)).join()).join(' ')
    // How far up or down each player looks, from -1 to 1, as drawn, and how
    // far above level each camera points, in radians.
    canvas.dataset.gaze = people.map(p => p.gaze.toFixed(2)).join(' ')
    canvas.dataset.pitch = people.map(p => Math.asin(-p.cam.matrixWorld.elements[9]).toFixed(2)).join(' ')
    since = won ? since + dt : 0
    props.update(dt)
    party.update(dt, won, people[0].x, people[0].z, shot)
    canvas.dataset.party = party.showing.join()
    canvas.dataset.shot = won ? 'reunion' : 'split'
    canvas.dataset.baby = people[1].body.pose
    // The baby's ride and height off the floor, for anyone reading the page.
    canvas.dataset.ride = air ? air.part : ''
    canvas.dataset.peek = people.map(p => p.peek.toFixed(2)).join(' ')
    canvas.dataset.lift = people[1].rise.toFixed(2)
    // How far the drawn baby leans off level, in radians, for anyone reading the page.
    const lean = new THREE.Vector3(0, 1, 0).applyQuaternion(people[1].body.group.quaternion)
    canvas.dataset.tilt = Math.acos(Math.min(1, lean.y)).toFixed(2)
    if (won) {
      const parent = people[0]
      for (const n of [...notices]) drop(n)
      if (since === dt) shot.userData.from = film(parent)
      const [a, far] = shot.userData.from
      // Start close and draw back as Parent stands up with the baby.
      const back = far * (0.62 + 0.38 * Math.min(1, since / 2.2))
      shot.position.set(parent.x + Math.sin(a) * back, 1.25, parent.z + Math.cos(a) * back)
      shot.lookAt(parent.x, 0.6 + 0.5 * Math.min(1, since / 2.2), parent.z)
      shot.aspect = w / h; shot.updateProjectionMatrix()
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h)
      renderer.render(scene, shot)
      return
    }
    people.forEach((p, i) => {
      if (i) playmates.afterParent()
      const x = i ? w - half : 0
      p.cam.aspect = half / h; p.cam.updateProjectionMatrix()
      renderer.setViewport(x, 0, half, h); renderer.setScissor(x, 0, half, h)
      if (plain) return renderer.render(scene, p.cam)
      p.composer ||= makeComposer(p.cam)
      if (p.cw !== half || p.ch !== h) { p.composer.setPixelRatio(renderer.getPixelRatio()); p.composer.setSize(half, h); p.cw = half; p.ch = h }
      p.composer.render(dt)
    })
    // Each notice rises a little over where it happened, kept inside the
    // half of the player it is for and below the bill at the top.
    for (const n of [...notices]) {
      n.age += dt
      if (n.age > 3.4) { drop(n); continue }
      const mine = n.p.who === 'a' ? 0 : w - half
      v3.set(n.at[0], n.at[1] + 0.45 + n.age * 0.12, n.at[2]).project(n.p.cam)
      const behind = v3.z > 1
      const sx = behind ? 0 : Math.max(-0.62, Math.min(0.62, v3.x)), sy = behind ? -0.45 : Math.max(-0.6, Math.min(0.34, v3.y))
      // Long names stay whole: the words never cross into the other half.
      const room = Math.min(half / 2, n.el.offsetWidth / 2 + 10)
      const px = Math.max(mine + room, Math.min(mine + half - room, mine + (sx * 0.5 + 0.5) * half))
      n.el.style.transform = `translate(${px}px, ${(0.5 - sy * 0.5) * h}px) translate(-50%, -50%)`
      n.el.style.opacity = Math.min(1, n.age * 6, (3.4 - n.age) * 2)
    }
    mark(marks[0], people[0], people[1], 0, half, h)
    mark(marks[1], people[1], people[0], w - half, half, h)
    people.forEach((p, i) => (where[i].textContent = roomAt(p.x, p.z)))
  }
  requestAnimationFrame(frame)

  return {
    // The Worker's answer: for each player x, z, heading, the push still
    // held and the seconds it has left.
    // fly is the baby's ride, if any, and sprung every piece set off so far.
    // by says who knocked each thing in broke over, a or b, in the same order.
    hear(poses, found = false, broke = [], fly = null, sprung = [], by = [], pen = null) {
      won = found
      playmates.hear(pen)
      props.set(broke, !people[0].said)
      springs.hear(fly, sprung, poses[1])
      // What is new since the last answer is shown to whoever did it. The
      // first answer only says how things already are.
      if (known && !found)
        broke.forEach((id, i) => {
          if (known.includes(id)) return
          const thing = breakables.find(b => b.id === id)
          notice(by[i] === 'a' ? 'a' : 'b', thing.at, tag(thing))
        })
      if (known && fly && !flying && !found) {
        const { at } = traps.find(t => t.id === fly[0])
        // No glance: the view rides along with the baby.
        notice('b', [at[0], 0.6, at[1]], 'Boing!', false)
      }
      known = broke
      flying = Boolean(fly)
      people.forEach((p, i) => {
        const first = !p.said
        const [sx, sz, sa] = first ? [] : predicted(p)
        p.said = poses[i]; p.heard = performance.now()
        const [x, z, a] = poses[i]
        // A new round, or a first answer, places the player at once.
        if (first || Math.hypot(x - sx, z - sz) > 1.5) { p.off = [0, 0, 0]; p.x = x; p.z = z; p.face = p.yaw = a; p.tilt = best(sight, p.frame, x, z, a); p.back = p.frame.far; return }
        p.off = [sx + p.off[0] - x, sz + p.off[1] - z, turn(a, sa + p.off[2])]
      })
    }
  }
}
