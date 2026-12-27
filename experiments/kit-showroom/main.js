// Hazelnook showroom: engine. 1 unit = 1 m, y up, characters face +z.
// The layout lives in showroom.js; this file loads the kits, lights the
// scene, moves two players with collision and draws the split screen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildShowroom, STORE, roomAt, STARTS, VIEWS } from './showroom.js';
import { footprint as measure, placementCollider, resolve as pushOut, blocked } from './physics.js';

const footprint = (key, opts) => measure(manifest, key, opts);
const resolve = (p, x, z) => pushOut(colliders, p, x, z);

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const GALLERY = location.hash.startsWith('#gallery');

// ---------- palette ----------
export const PAL = {
  oat: '#f1e6d4', cream: '#f7f0e4', hazel: '#7a5239', hazelDark: '#573a29', forest: '#24443a',
  clay: '#c8643f', blush: '#e6b8a0', moss: '#8da583', plum: '#6d4a5c', ink: '#2a211c', oak: '#c99f72',
};
// Kenney's kit names its materials; repaint each one into the store's palette.
const KENNEY_MAT = {
  wood: { color: '#c99f72' }, woodDark: { color: '#8b5b3d' },
  metal: { color: '#ddd5c8', roughness: 0.55 }, metalDark: { color: '#4b4641', roughness: 0.5 },
  metalMedium: { color: '#7d766d', roughness: 0.5 }, metalLight: { color: '#f3eee5', roughness: 0.6 },
  carpet: { color: '#c8643f' }, carpetDarker: { color: '#9a4a31' }, carpetWhite: { color: '#f6efe4' },
  carpetBlue: { color: '#8da583' }, _defaultMat: { color: '#f4ede2' },
  glass: { color: '#d6e4da', opacity: 0.35, roughness: 0.1 },
  lamp: { color: '#fff0cf', emissive: '#ffd9a0', emissiveIntensity: 1.6 },
  plant: { color: '#5c8f58' }, fur: { color: '#b98a62' },
};

// ---------- renderer and light ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9dcc6');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

const hemi = new THREE.HemisphereLight('#fff1dc', '#8a6648', 0.38);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe2bf', 1.7);
sun.position.set(STORE.w / 2 + 7, 16, STORE.d / 2 + 5);
sun.target.position.set(STORE.w / 2, 0, STORE.d / 2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 40 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
scene.add(sun, sun.target);

// ---------- small texture helpers ----------
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  return t;
}
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }

const blobTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.42, depthWrite: false, color: '#2a160c' });
const stripTex = canvasTex(8, 64, (g) => {
  const r = g.createLinearGradient(0, 0, 0, 64);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 8, 64);
});
const stripMat = new THREE.MeshBasicMaterial({ map: stripTex, transparent: true, opacity: 0.38, depthWrite: false, color: '#2a160c' });

// ---------- world state filled by the layout ----------
const colliders = [];      // { x0, x1, z0, z1, y0, y1 }
const placements = [];     // { key, x, y, z, rot, opts }
const staticGroup = new THREE.Group(); scene.add(staticGroup);
const matCache = new Map();
function flat(color, extra = {}) {
  const k = color + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }));
  return matCache.get(k);
}

const api = {
  THREE, PAL, scene, flat, canvasTex, rng, colliders,
  // A plain box, optionally solid. Position is its centre.
  box(x, y, z, w, h, d, color, o = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? flat(color, o.mat) : color);
    m.position.set(x, y, z); if (o.rot) m.rotation.y = o.rot * Math.PI / 180;
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    staticGroup.add(m);
    if (o.solid) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y - h / 2, y1: y + h / 2 });
    return m;
  },
  collide(x0, z0, x1, z1, y0 = 0, y1 = 3) { colliders.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1 }); },
  // Soft dark strip on the floor along a wall foot: cheap ambient occlusion.
  strip(x0, z0, x1, z1, side, w = 0.55) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), stripMat);
    m.rotation.x = -Math.PI / 2;
    const a = Math.atan2(z1 - z0, x1 - x0);
    m.rotation.z = -a + (side < 0 ? Math.PI : 0);
    const nx = -Math.sin(a) * side, nz = Math.cos(a) * side;
    m.position.set((x0 + x1) / 2 + nx * w / 2, 0.011, (z0 + z1) / 2 + nz * w / 2);
    m.renderOrder = 2; staticGroup.add(m);
  },
  blob(x, z, w, d, rot = 0, y = 0.013) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot * Math.PI / 180; m.position.set(x, y, z);
    m.renderOrder = 3; staticGroup.add(m);
  },
  // Place a kit model. x, z is the centre of its footprint; rot in degrees.
  put(key, x, z, rot = 0, opts = {}) { placements.push({ key, x, y: opts.y || 0, z, rot, opts }); },
  add(o) { staticGroup.add(o); return o; },
  light(x, y, z, color = '#ffc88a', power = 16, dist = 10) {
    const l = new THREE.PointLight(color, power, dist, 1.8); l.position.set(x, y, z); scene.add(l); return l;
  },
};

// ---------- kit loading ----------
// The artifact ships the used kit files as one pack; hand each to the loader
// as a blob URL. A file the pack lacks (gallery mode) loads from its own path.
const packed = new Map();
const manager = new THREE.LoadingManager();
manager.setURLModifier((url) => packed.get(url.replace(/^\.\//, '')) || url);
const loader = new GLTFLoader(manager);
const models = new Map();
let manifest = {};
const MIME = { glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', png: 'image/png' };
async function loadPack() {
  const [index, pack] = await Promise.all([fetch('./models/kit.json').then((r) => r.json()), fetch('./models/kit.pack').then((r) => r.arrayBuffer())]);
  for (const [file, [at, len]] of Object.entries(index.files)) packed.set(file, URL.createObjectURL(new Blob([pack.slice(at, at + len)], { type: MIME[file.split('.').pop()] })));
  manifest = index.models;
}
async function loadKit(keys, onProgress) {
  let done = 0;
  await Promise.all(keys.map(async (key) => {
    const info = manifest[key];
    if (!info) throw new Error(`The layout names a model the kit does not have: ${key}`);
    const gltf = await loader.loadAsync(info.file);
    models.set(key, gltf.scene);
    onProgress(++done, keys.length);
  }));
}
// KayKit ships one small colour atlas whose fabrics are baby blue and yellow.
// Repaint those two families into the store's palette, keeping the shading.
function repaint(map, to) {
  const img = map.image, c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  const hsl = { h: 0, s: 0, l: 0 }, col = new THREE.Color();
  const target = {};
  for (const k of ['blue', 'yellow']) { target[k] = {}; new THREE.Color(to[k]).getHSL(target[k], THREE.SRGBColorSpace); }
  for (let i = 0; i < px.length; i += 4) {
    col.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
    const h = hsl.h * 360;
    const fam = hsl.s > 0.3 && h > 165 && h < 265 ? 'blue' : hsl.s > 0.78 && h > 25 && h < 68 ? 'yellow' : null;
    if (!fam) continue;
    const t = target[fam];
    col.setHSL(t.h, t.s, Math.max(0, Math.min(1, t.l * hsl.l / (fam === 'blue' ? 0.56 : 0.66))), THREE.SRGBColorSpace);
    const out = { r: 0, g: 0, b: 0 }; col.getRGB(out, THREE.SRGBColorSpace);
    px[i] = out.r * 255; px[i + 1] = out.g * 255; px[i + 2] = out.b * 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT;
  t.magFilter = map.magFilter; t.minFilter = map.minFilter; t.generateMipmaps = map.generateMipmaps;
  return t;
}
function kitMaterial(src, key, tint) {
  if (key.startsWith('kaykit/')) {
    const k = 'kaykit' + (tint ? JSON.stringify(tint) : '');
    if (!matCache.has(k)) {
      const m = src.clone(); m.roughness = 0.85; m.metalness = 0;
      m.map = repaint(src.map, { blue: PAL.moss, yellow: '#ecd3b6', ...(tint || {}) });
      matCache.set(k, m);
    }
    return matCache.get(k);
  }
  const spec = { ...(KENNEY_MAT[src.name] || { color: '#' + src.color.getHexString() }) };
  if (tint && tint[src.name]) spec.color = tint[src.name];
  const { color, ...extra } = spec;
  if (extra.opacity) extra.transparent = true;
  return flat(color, extra);
}
function instantiate(p) {
  const f = footprint(p.key, p.opts), src = models.get(p.key);
  const inner = src.clone(true);
  inner.position.set(-f.cx, p.opts.keepY ? 0 : -f.y0, -f.cz);
  const g = new THREE.Group(); g.add(inner);
  const sv = p.opts.sv || [1, 1, 1];
  g.scale.set(f.s * sv[0], f.s * sv[1], f.s * sv[2]);
  g.rotation.y = p.rot * Math.PI / 180;
  g.position.set(p.x, p.y, p.z);
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => kitMaterial(m, p.key, p.opts.tint)) : kitMaterial(o.material, p.key, p.opts.tint);
    o.castShadow = p.opts.cast !== false; o.receiveShadow = true;
  });
  staticGroup.add(g);
  const box = placementCollider(manifest, p);
  if (box) colliders.push(box);
  if (p.y < 0.05 && p.opts.blob !== false && f.h > 0.12) api.blob(p.x, p.z, f.w + 0.5, f.d + 0.5, -p.rot);
  return g;
}

// Merge every static mesh that shares a material into one draw call.
function mergeStatic() {
  staticGroup.updateMatrixWorld(true);
  const buckets = new Map(), keep = [];
  staticGroup.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.transparent || Array.isArray(o.material) || o.userData.keep || o.userData.ceiling) { if (!o.userData.ceiling) keep.push(o); return; }
    const k = o.material.uuid + (o.castShadow ? 'c' : 'n');
    if (!buckets.has(k)) buckets.set(k, { mat: o.material, cast: o.castShadow, geos: [] });
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    buckets.get(k).geos.push(g);
  });
  const merged = new THREE.Group();
  for (const b of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat);
    m.castShadow = b.cast; m.receiveShadow = true; merged.add(m);
  }
  for (const o of keep) { o.applyMatrix4(new THREE.Matrix4()); const w = o.matrixWorld.clone(); o.removeFromParent(); o.matrix.copy(w); o.matrix.decompose(o.position, o.quaternion, o.scale); merged.add(o); }
  const top = staticGroup.getObjectByName('ceiling'); if (top) merged.add(top);
  scene.remove(staticGroup); scene.add(merged);
  return merged;
}

// ---------- players ----------
function makeParent() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 6, 16), flat(PAL.clay)); body.position.y = 1.08;
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 6, 12), flat('#3d4a52')); legs.position.y = 0.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), flat('#e8b894')); head.position.y = 1.6;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), flat('#4a3024')); hair.position.set(0, 1.62, -0.02);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), flat('#dba682')); nose.position.set(0, 1.59, 0.14);
  g.add(body, legs, head, hair, nose);
  return g;
}
function makeBaby() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 6, 14), flat(PAL.moss)); body.rotation.x = Math.PI / 2; body.position.set(0, 0.2, -0.04);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 14), flat('#f0c4a4')); head.position.set(0, 0.3, 0.17);
  const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), flat('#6b4630')); tuft.position.set(0, 0.405, 0.16);
  const arms = [-1, 1].map((s) => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), flat('#f0c4a4')); a.position.set(0.1 * s, 0.09, 0.08); return a; });
  const legsB = [-1, 1].map((s) => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), flat(PAL.moss)); a.rotation.x = Math.PI / 2; a.position.set(0.09 * s, 0.06, -0.17); return a; });
  g.add(body, head, tuft, ...arms, ...legsB);
  return g;
}
function layerAll(o, n) { o.traverse((c) => { c.layers.set(n); c.castShadow = true; }); }

const players = {
  parent: { name: 'Parent', r: 0.3, h: 1.7, eye: 1.65, pitch: -0.05, speed: 2.7, turn: 2.3, keys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], x: 0, z: 0, a: 0, bob: 0, cam: new THREE.PerspectiveCamera(68, 1, 0.05, 80), mesh: makeParent(), layer: 1 },
  baby: { name: 'Baby', r: 0.17, h: 0.5, eye: 0.35, pitch: 0.17, speed: 1.55, turn: 2.5, keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], x: 0, z: 0, a: 0, bob: 0, cam: new THREE.PerspectiveCamera(74, 1, 0.03, 80), mesh: makeBaby(), layer: 2 },
};
for (const p of Object.values(players)) { layerAll(p.mesh, p.layer); scene.add(p.mesh); p.cam.rotation.order = 'YXZ'; }
players.parent.cam.layers.enable(2); players.baby.cam.layers.enable(1);

const down = new Set();
function step(p, dt) {
  const f = (down.has(p.keys[0]) ? 1 : 0) - (down.has(p.keys[1]) ? 1 : 0);
  const t = (down.has(p.keys[2]) ? 1 : 0) - (down.has(p.keys[3]) ? 1 : 0);
  p.a += t * p.turn * dt;
  const dist = f * p.speed * dt * (f < 0 ? 0.6 : 1);
  if (dist) {
    const n = Math.ceil(Math.abs(dist) / 0.06), sx = Math.sin(p.a) * dist / n, sz = Math.cos(p.a) * dist / n;
    for (let i = 0; i < n; i++) {
      const [x, z] = resolve(p, p.x + sx, p.z + sz);
      if (blocked(colliders, p, x, z)) break; // wedged between two things: stay put
      p.x = x; p.z = z;
    }
    p.bob += Math.abs(dist);
  }
  p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.a;
  const baby = p === players.baby;
  const wob = baby ? Math.sin(p.bob * 9) * 0.014 : Math.sin(p.bob * 4.4) * 0.022;
  p.cam.position.set(p.x + Math.sin(p.a) * (baby ? 0.12 : 0), p.eye + wob, p.z + Math.cos(p.a) * (baby ? 0.12 : 0));
  p.cam.rotation.set(p.pitch, p.a + Math.PI, baby ? Math.sin(p.bob * 4.5) * 0.02 : 0);
}

// ---------- HUD ----------
const v3 = new THREE.Vector3();
function mark(el, viewer, target, x0, w, h) {
  v3.set(target.x, target === players.baby ? 0.75 : 2.0, target.z).project(viewer.cam);
  let sx = v3.x, sy = v3.y;
  if (v3.z > 1) { sx = -sx; sy = -1; if (Math.abs(sx) < 0.3) sx = sx < 0 ? -1 : 1; }
  const off = v3.z > 1 || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.86;
  sx = Math.max(-0.92, Math.min(0.92, sx)); sy = Math.max(-0.8, Math.min(0.86, sy));
  el.style.transform = `translate(${x0 + (sx * 0.5 + 0.5) * w}px, ${(0.5 - sy * 0.5) * h}px) translate(-50%, -50%)`;
  el.style.opacity = off ? 0.95 : 0.8;
  const d = Math.hypot(target.x - viewer.x, target.z - viewer.z);
  el.querySelector('.dist').textContent = d < 10 ? d.toFixed(1) + ' m' : Math.round(d) + ' m';
}

let playing = false, found = false, round = 0, ceiling = null;
function place() {
  const s = STARTS[round % STARTS.length];
  Object.assign(players.parent, { x: s.parent[0], z: s.parent[1], a: s.parent[2] * Math.PI / 180 });
  Object.assign(players.baby, { x: s.baby[0], z: s.baby[1], a: s.baby[2] * Math.PI / 180 });
  found = false;
}
function begin() {
  $('veil').hidden = true; playing = true; canvas.focus();
  if (found) { round++; place(); }
}
$('go').addEventListener('click', begin);
addEventListener('keydown', (e) => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!$('veil').hidden && (e.code === 'Enter' || e.code === 'Space') && !$('go').disabled) { begin(); return; }
  // 1-6 jump both players to a view of each room set; M shows the floor plan.
  const n = /^Digit([1-6])$/.exec(e.code);
  if (n && $('veil').hidden) {
    const v = VIEWS[+n[1] - 1];
    for (const k of ['parent', 'baby']) { const [x, z, tx, tz] = v[k]; Object.assign(players[k], { x, z, a: Math.atan2(tx - x, tz - z) }); }
  }
  if (e.code === 'KeyM') mapView = !mapView;
  if (e.code === 'KeyO') { aoOn = !aoOn; slow = 0; }
  down.add(e.code);
});
let mapView = false;
const mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
mapCam.position.set(STORE.w / 2, 30, STORE.d / 2); mapCam.up.set(0, 0, -1); mapCam.lookAt(STORE.w / 2, 0, STORE.d / 2);
mapCam.layers.enable(1); mapCam.layers.enable(2);
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());

// ---------- ambient occlusion ----------
// One composer per player view, each half the canvas wide. O turns it off and
// on; it also turns itself off when the frame rate stays under 28.
let aoOn = true, slow = 0;
function makeComposer(cam) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const c = new EffectComposer(renderer, rt);
  c.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, 4, 4);
  ao.blendIntensity = 1.0;
  ao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.5, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
  c.addPass(ao); c.addPass(new OutputPass());
  return c;
}

// ---------- frame ----------
function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  return [w, h];
}
const clock = new THREE.Clock();
let galleryCam = null;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const [w, h] = size();
  if (GALLERY) {
    galleryCam.aspect = w / h; galleryCam.updateProjectionMatrix();
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.render(scene, galleryCam);
    requestAnimationFrame(frame); return;
  }
  if (playing && !found) { step(players.parent, dt); step(players.baby, dt); } else { step(players.parent, 0); step(players.baby, 0); }
  const half = Math.floor(w / 2);
  document.getElementById('stage').classList.toggle('map', mapView);
  if (mapView) {
    const k = Math.max((STORE.w + 2) / w, (STORE.d + 2) / h) / 2;
    Object.assign(mapCam, { left: -w * k, right: w * k, top: h * k, bottom: -h * k }); mapCam.updateProjectionMatrix();
    if (ceiling) ceiling.visible = false;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.render(scene, mapCam);
    if (ceiling) ceiling.visible = true;
    requestAnimationFrame(frame); return;
  }
  renderer.setScissorTest(true);
  if (aoOn && playing) { slow = dt > 1 / 28 ? slow + dt : Math.max(0, slow - dt); if (slow > 2.5) aoOn = false; }
  [[players.parent, 0], [players.baby, w - half]].forEach(([p, x]) => {
    p.cam.aspect = half / h; p.cam.updateProjectionMatrix();
    renderer.setViewport(x, 0, half, h); renderer.setScissor(x, 0, half, h);
    if (!aoOn) { renderer.render(scene, p.cam); return; }
    p.composer ||= makeComposer(p.cam);
    if (p.cw !== half || p.ch !== h) { p.composer.setPixelRatio(renderer.getPixelRatio()); p.composer.setSize(half, h); p.cw = half; p.ch = h; }
    p.composer.render(dt);
  });
  mark($('markBaby'), players.parent, players.baby, 0, half, h);
  mark($('markParent'), players.baby, players.parent, w - half, half, h);
  $('whereParent').textContent = roomAt(players.parent.x, players.parent.z);
  $('whereBaby').textContent = roomAt(players.baby.x, players.baby.z);
  if (playing && !found && Math.hypot(players.parent.x - players.baby.x, players.parent.z - players.baby.z) < 0.95) {
    found = true; playing = false;
    $('veilTitle').textContent = 'Found each other!';
    $('veilText').textContent = 'One big hug in the ' + roomAt(players.baby.x, players.baby.z).toLowerCase() + '. Play again and they start somewhere new.';
    $('load').textContent = ''; $('go').textContent = 'Play again'; $('veil').hidden = false; $('go').focus();
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------
async function boot() {
  if (GALLERY) manifest = await (await fetch('./models/manifest.json')).json(); else await loadPack();
  await document.fonts.ready.catch(() => {});
  await Promise.all(['700 40px "Bricolage Grotesque"', '500 40px "Bricolage Grotesque"'].map((f) => document.fonts.load(f).catch(() => {})));
  if (GALLERY) return bootGallery();
  buildShowroom(api);
  const keys = [...new Set(placements.map((p) => p.key))];
  await loadKit(keys, (n, of) => { $('load').textContent = `Loading furniture… ${n} of ${of}`; });
  placements.forEach(instantiate);
  ceiling = mergeStatic().getObjectByName('ceiling');
  place();
  $('load').textContent = 'Click Start, then use the keyboard.';
  $('go').disabled = false; $('go').focus();
  window.__showroom = { players, colliders, renderer, scene, begin, down };
  requestAnimationFrame(frame);
}

// Gallery: every model of one kit on a plain floor, to judge the kits rendered.
// #gallery-kenney-0, #gallery-kenney-1 ... and #gallery-kaykit-0
async function bootGallery() {
  const [, kit = 'kenney', page = '0'] = location.hash.slice(1).split('-');
  const per = 40, cols = 8, gap = 3.2;
  const keys = Object.keys(manifest).filter((k) => k.startsWith(kit + '/')).slice(per * +page, per * (+page + 1));
  await loadKit(keys, () => {});
  api.box(cols * gap / 2, -0.05, 8, 60, 0.1, 50, PAL.oat, { cast: false });
  keys.forEach((key, i) => {
    const x = (i % cols) * gap + gap / 2, z = Math.floor(i / cols) * gap + 2;
    instantiate({ key, x, y: 0, z, rot: 0, opts: { collide: 'none' } });
    const label = canvasTex(512, 64, (g) => { g.fillStyle = PAL.ink; g.font = '600 34px Figtree, sans-serif'; g.textAlign = 'center'; g.fillText(key.split('/')[1], 256, 44); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.32), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z + 1.45); scene.add(m);
  });
  for (const id of ['veil', 'tagParent', 'tagBaby', 'markBaby', 'markParent', 'whereParent', 'whereBaby']) $(id).hidden = true, $(id).style.display = 'none';
  document.querySelector('.seam').style.display = 'none';
  sun.target.position.set(cols * gap / 2, 0, 8); sun.position.set(cols * gap / 2 + 7, 16, 13);
  galleryCam = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  galleryCam.position.set(cols * gap / 2, 17, 27); galleryCam.lookAt(cols * gap / 2, 0, 7.5);
  requestAnimationFrame(frame);
}
boot().catch((e) => { $('load').textContent = 'Could not load the showroom: ' + e.message; console.error(e); });
