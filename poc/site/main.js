// Split-screen walk: the parent's eye-level view on the left, the baby's floor-level view on the right.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { buildStore, HALL } from './store.js';
import { createParent } from './parent.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.autoClear = false;

const bar = document.querySelector('#bar i');
window.showStatus?.('Loading the furniture');
const { scene, animated, obstacles, balloon } = await buildStore(renderer, (p, what) => { bar.style.width = `${Math.round(p * 100)}%`; window.showStatus?.(`Loading the furniture, ${Math.round(p * 100)}%`); });
window.showStatus?.('Arranging the rooms');

// ---------- the two walkers ----------
const loop = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.5);
const walkers = [
  { name: 'parent', eye: 1.65, pitch: -0.07, speed: 1.5, stroll: 0.5, fov: 62, x: -9.5, z: -2.6, yaw: -Math.PI / 2, keys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'],
    path: loop([[-9.5, -2.6], [-2, -2.7], [5, -2.6], [8.6, -1.6], [9.1, 1.6], [11.3, 2.9], [12.9, 4.6], [12.2, 6.6], [8, 6.6], [0, 6.5], [-8, 6.6], [-12.3, 6.2], [-12.5, 2], [-12.3, -1.6]]), u: 0 },
  { name: 'baby', eye: 0.35, pitch: 0.2, speed: 0.75, stroll: 0.24, fov: 68, x: -3.4, z: 2.6, yaw: -Math.PI / 2, keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    path: loop([[-3.4, 2.6], [0, 3.25], [3.4, 2.6], [3.7, -0.6], [2.6, -2.5], [0.6, -4.4], [-2.2, -4.3], [-4.0, -2.4], [-4.1, 0.6]]), u: 0 },
];
for (const w of walkers) {
  w.camera = new THREE.PerspectiveCamera(w.fov, 1, 0.05, 80);
  w.camera.rotation.order = 'YXZ';
  w.idle = 99; w.bob = 0;
}
// Stand-ins for the two characters, until the real ones arrive: a soft figure holding a balloon.
const standIn = (h, r, hex, balloonHex) => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - 2 * r, 12, 24), new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.75, sheen: 1, sheenRoughness: 0.5, sheenColor: 0xffffff }));
  body.position.y = h / 2; body.castShadow = body.receiveShadow = true; g.add(body);
  scene.add(g);
  const b = balloon(0, 0, balloonHex, h + 0.75, 0, h);
  g.add(b); b.position.set(r + 0.05, 0, 0);
  return g;
};
// The parent is the animated character from the parent-animation experiment; the baby is still a stand-in.
const parent = createParent(THREE);
parent.hideFloorBaby = true;
scene.add(parent.group);
walkers[0].body = parent.group;
walkers[0].actor = parent;
walkers[1].body = standIn(0.42, 0.16, 0x8fc3c9, 0xf0b33c);

const down = new Set();
addEventListener('keydown', (e) => { down.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());

const R = 0.28;
const blocked = (x, z) => Math.abs(x) > HALL.x - R - 0.1 || Math.abs(z) > HALL.z - R - 0.1 ||
  obstacles.some((o) => x > o.minX - R && x < o.maxX + R && z > o.minZ - R && z < o.maxZ + R);

const tmp = new THREE.Vector3();
function stepWalker(w, dt, t) {
  const [f, b, l, r] = w.keys.map((k) => down.has(k));
  if (f || b || l || r) w.idle = 0; else w.idle += dt;
  let moving = false;
  if (w.idle > 5) {
    // stroll along the loop from the nearest point on it
    if (!w.onPath) { let best = 1e9; for (let i = 0; i < 400; i++) { w.path.getPointAt(i / 400, tmp); const d = (tmp.x - w.x) ** 2 + (tmp.z - w.z) ** 2; if (d < best) { best = d; w.u = i / 400; } } w.onPath = true; }
    w.u = (w.u + (w.stroll * dt) / w.path.getLength()) % 1;
    w.path.getPointAt(w.u, tmp);
    const k = 1 - Math.exp(-dt * 1.5);
    w.x += (tmp.x - w.x) * k * 2; w.z += (tmp.z - w.z) * k * 2;
    w.path.getTangentAt(w.u, tmp);
    let want = Math.atan2(-tmp.x, -tmp.z) + Math.sin(t * 0.23 + w.eye) * 0.35;
    let d = want - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    w.yaw += d * k;
    moving = true;
  } else {
    w.onPath = false;
    if (l) w.yaw += 1.9 * dt;
    if (r) w.yaw -= 1.9 * dt;
    const s = ((f ? 1 : 0) - (b ? 0.6 : 0)) * w.speed * dt;
    if (s) {
      const nx = w.x - Math.sin(w.yaw) * s, nz = w.z - Math.cos(w.yaw) * s;
      if (!blocked(nx, w.z)) w.x = nx;
      if (!blocked(w.x, nz)) w.z = nz;
      moving = true;
    }
  }
  if (moving) w.bob += dt * (w.name === 'baby' ? 7 : 5.2);
  const bobAmt = w.name === 'baby' ? 0.012 : 0.018;
  w.camera.position.set(w.x, w.eye + Math.sin(w.bob * 2) * bobAmt, w.z);
  w.camera.rotation.set(w.pitch + Math.sin(t * 0.31 + w.eye) * 0.02, w.yaw, w.name === 'baby' ? Math.sin(w.bob) * 0.012 : 0);
  if (w.actor) {
    // the character animates itself from the speed it is asked to move at; its place follows the camera
    const vx = (w.x - (w.px ?? w.x)) / dt, vz = (w.z - (w.pz ?? w.z)) / dt;
    w.actor.move(Math.abs(vx) + Math.abs(vz) > 0.05 ? vx : 0, Math.abs(vx) + Math.abs(vz) > 0.05 ? vz : 0);
    w.actor.update(dt);
    w.px = w.x; w.pz = w.z;
    w.body.position.x = w.x; w.body.position.z = w.z;
  } else {
    w.body.position.set(w.x, 0, w.z);
    w.body.rotation.y = w.yaw + Math.PI;
  }
}

// ---------- post-processing, one chain per view ----------
const grade = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, 1.08);                                   // a little saturation
      c.rgb *= mix(vec3(0.94, 0.97, 1.06), vec3(1.05, 1.0, 0.93), smoothstep(0.0, 0.9, l)); // cool shadows, warm lights
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = c;
    }`,
};
for (const w of walkers) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  w.composer = new EffectComposer(renderer, rt);
  w.composer.addPass(new RenderPass(scene, w.camera));
  w.ao = new GTAOPass(scene, w.camera, 4, 4);
  w.ao.blendIntensity = 1.0;
  w.ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 });
  w.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  w.composer.addPass(w.ao);
  w.composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.6, 1.4));
  w.composer.addPass(new ShaderPass(grade));
  w.composer.addPass(new OutputPass());
  w.composer.addPass(new SMAAPass(4, 4));
}
// The other walker should not see its own stand-in from the inside.
let W = 0, H = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = Math.max(2, Math.floor(canvas.clientWidth * dpr)); H = Math.max(2, Math.floor(canvas.clientHeight * dpr));
  renderer.setSize(W, H, false);
  const half = Math.floor(W / 2);
  for (const w of walkers) { w.composer.setSize(half, H); w.camera.aspect = half / H; w.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
let frozen = null;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  for (const f of animated) f(t, dt);
  if (!frozen) for (const w of walkers) stepWalker(w, dt, t);
  else parent.update(dt);
  const half = Math.floor(W / 2);
  renderer.setScissorTest(true);
  walkers.forEach((w, i) => {
    w.body.visible = false;
    renderer.setViewport(i * (W - half), 0, half, H);
    renderer.setScissor(i * (W - half), 0, half, H);
    w.composer.render(dt);
    w.body.visible = true;
  });
  renderer.setScissorTest(false);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.getElementById('loading').classList.add('done');

// For screenshots: pin both cameras. pose = [x, z, yawDegrees, pitchDegrees?] per walker.
window.showroom = {
  ready: true,
  pose(p, b) {
    frozen = true;
    [p, b].forEach((v, i) => {
      const w = walkers[i]; if (!v) return;
      w.x = v[0]; w.z = v[1]; w.yaw = v[2] * Math.PI / 180;
      w.camera.position.set(w.x, v[4] ?? w.eye, w.z); w.camera.rotation.set(v[3] != null ? v[3] * Math.PI / 180 : w.pitch, w.yaw, 0);
      w.body.position.set(w.x, 0, w.z); if (!w.actor) w.body.rotation.y = w.yaw + Math.PI;
    });
  },
  release() { frozen = null; },
};
