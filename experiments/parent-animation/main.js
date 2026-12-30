import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createParent, LOCOMOTION, ACTIONS } from './parent.js';

const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG = new THREE.Color(0x2f3550);
{
  // backdrop: dusk blue that lightens toward the horizon, where the ground fades into it
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1d2136'); grad.addColorStop(0.5, '#4b5072'); grad.addColorStop(1, '#4b5072');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = t;
}
scene.fog = new THREE.Fog(0x4b5072, 12, 30);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

// warm key with soft shadows, cool fill from the other side
const key = new THREE.DirectionalLight(0xffe2bd, 3.2);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.blurSamples = 16;
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
const sc = key.shadow.camera; sc.left = -3.2; sc.right = 3.2; sc.top = 3.2; sc.bottom = -3.2; sc.near = 1; sc.far = 24;
scene.add(key, key.target);
const KEY_OFFSET = new THREE.Vector3(4.5, 8, 5.5);
const fill = new THREE.DirectionalLight(0xbfd6ff, 0.7); fill.position.set(-6, 4, -3); scene.add(fill);
const rimLight = new THREE.DirectionalLight(0xffd0a8, 1.6); rimLight.position.set(-3, 5, -7); scene.add(rimLight);
scene.add(new THREE.HemisphereLight(0xfff0dc, 0x5a5878, 0.3));

// floor: speckled terrazzo stage on a wide warm ground
function terrazzo() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#efe6d8'; g.fillRect(0, 0, 1024, 1024);
  const cols = ['#d9c7ae', '#c9b79e', '#e2b9a0', '#9fb7b4', '#f8f2e8', '#b98f78', '#d8cfc0'];
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = cols[(rnd() * cols.length) | 0]; g.globalAlpha = 0.55 + rnd() * 0.4;
    const x = rnd() * 1024, y = rnd() * 1024, r = 2 + rnd() * 9;
    g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * 3.14, 0, 6.28); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = 8;
  return t;
}
const STAGE_R = 4.4;
const stage = new THREE.Mesh(new THREE.CylinderGeometry(STAGE_R, STAGE_R, 0.06, 96), new THREE.MeshPhysicalMaterial({ map: terrazzo(), color: 0xd9c9b4, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 }));
stage.position.y = -0.03; stage.receiveShadow = true; scene.add(stage);
const rim = new THREE.Mesh(new THREE.TorusGeometry(STAGE_R, 0.035, 12, 128), new THREE.MeshPhysicalMaterial({ color: 0xc98a4a, roughness: 0.3, metalness: 0.9 }));
rim.rotation.x = Math.PI / 2; rim.position.y = 0.0; scene.add(rim);
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x3b4160, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; scene.add(ground);
// metre marks so scale and distance are readable
for (let m = 1; m <= 4; m++) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(m - 0.006, m + 0.006, 96), new THREE.MeshBasicMaterial({ color: 0x8a6f58, transparent: true, opacity: 0.22 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; scene.add(ring);
}

const parent = createParent(THREE);
scene.add(parent.group);
parent.group.position.set(0, 0, 2.2);

// ---- cameras
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 120);
camera.position.set(3.4, 1.7, 7.4);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.target.set(0, 0.95, 0); controls.maxPolarAngle = Math.PI / 2 - 0.02; controls.minDistance = 1.2; controls.maxDistance = 16;
const focus = new THREE.Vector3(0, 0.95, 2.2), look = new THREE.Vector3(0, 1.2, 2.2);
let view = 'orbit';
const VIEWS = {
  orbit() { camera.fov = 34; camera.position.copy(focus).add(new THREE.Vector3(1.9, 0.45, 4.3)); controls.target.copy(focus); controls.enabled = true; },
  baby() { camera.fov = 72; camera.position.set(0, 0.35, 0); controls.enabled = false; },
  tv() { camera.fov = 30; camera.position.set(0, 1.5, 12.2); controls.enabled = false; },
};
function setView(v) {
  view = v; VIEWS[v](); camera.updateProjectionMatrix(); parent.hideFloorBaby = v === 'baby';
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === v);
  document.getElementById('viewnote').textContent = { orbit: 'Drag to orbit, scroll to zoom', baby: 'From the floor, 35 cm up, as the baby sees', tv: 'Parent 10 m from the camera, as on the TV' }[v];
}

// ---- what the parent is doing: the story loop, one clip on repeat, or the keyboard
const STORY = [['walk', 5], ['look'], ['hurry', 4.5], ['call'], ['run', 4.2], ['doubletake'], ['walk', 2.5], ['peek'], ['hurry', 3], ['crouch', 3.4], ['hug']];
const LABEL = { walk: 'Walk', hurry: 'Worried walk', run: 'Run', look: 'Look around', call: 'Call out', peek: 'Peek', doubletake: 'Double-take', crouch: 'Open arms', hug: 'Hug' };
let mode = 'story', storyI = -1, stepLeft = 0, solo = null, soloPause = 0, pathR = 2.2;
const keys = new Set();

function nextStory() {
  storyI = (storyI + 1) % STORY.length; const [name, dur] = STORY[storyI];
  if (LOCOMOTION.includes(name)) { parent.stop(); parent.play(name); stepLeft = dur; }
  else if (name === 'crouch') { parent.play(name, { loop: true }); stepLeft = dur; }
  else { stepLeft = Infinity; parent.play(name, { onDone: () => { stepLeft = name === 'hug' ? 0.01 : 0.5; } }); }
}
function startSolo(name) {
  mode = 'solo'; solo = name; soloPause = 0;
  if (LOCOMOTION.includes(name)) { parent.stop(); parent.play(name); }
  else if (name === 'crouch') parent.play(name, { loop: true });
  else parent.play(name, { onDone: () => { soloPause = 0.9; } });
}
function startStory() { mode = 'story'; storyI = -1; parent.stop(); nextStory(); }

const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();
function circle(speed) {
  // walk the ring round the stage centre, easing back onto it
  const p = parent.group.position, r = Math.hypot(p.x, p.z) || 1;
  const tx = -p.z / r, tz = p.x / r, pull = (pathR - r) * 1.2;
  const vx = tx + (p.x / r) * pull, vz = tz + (p.z / r) * pull, n = Math.hypot(vx, vz);
  return [vx / n * speed, vz / n * speed];
}
function drive(dt) {
  const facing = _c.copy(camera.position);
  parent.face(facing);
  const kx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const kz = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  if (kx || kz) { if (mode !== 'keys') { mode = 'keys'; parent.stop(); } }
  if (mode === 'keys') {
    camera.getWorldDirection(_f); _f.y = 0; _f.normalize(); _r.set(-_f.z, 0, _f.x);
    const g = keys.has(' ') ? 'run' : keys.has('shift') ? 'hurry' : 'walk', sp = parent.speeds[g];
    const vx = _f.x * kz + _r.x * kx, vz = _f.z * kz + _r.z * kx, n = Math.hypot(vx, vz);
    if (n > 0) { if (parent.clip !== 'idle' && !LOCOMOTION.includes(parent.clip)) parent.stop(); parent.move(vx / n * sp, vz / n * sp, g); }
    else parent.move(0, 0);
    // keep to the stage
    const p = parent.group.position, r = Math.hypot(p.x, p.z); if (r > STAGE_R - 0.35) p.multiplyScalar((STAGE_R - 0.35) / r);
    return;
  }
  let name;
  if (mode === 'story') { stepLeft -= dt; if (stepLeft <= 0) nextStory(); name = STORY[storyI][0]; }
  else { name = solo; if (soloPause > 0) { soloPause -= dt; if (soloPause <= 0) startSolo(solo); } }
  if (LOCOMOTION.includes(name)) { const [vx, vz] = circle(parent.speeds[name]); parent.move(vx, vz, name); }
  else parent.move(0, 0);
}

// ---- controls on the page
const bar = document.getElementById('clips');
for (const n of [...LOCOMOTION, ...ACTIONS]) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.clip = n; b.textContent = LABEL[n];
  b.addEventListener('click', () => startSolo(n)); bar.append(b);
}
document.getElementById('story').addEventListener('click', startStory);
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
const ACT_KEYS = { 1: 'look', 2: 'call', 3: 'peek', 4: 'doubletake', 5: 'crouch', 6: 'hug' };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', ' ', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); }
  if (ACT_KEYS[k] && !e.repeat) { mode = 'keys'; parent.move(0, 0); parent.play(ACT_KEYS[k], { loop: ACT_KEYS[k] === 'crouch' }); }
  if (k === 'b') setView(view === 'baby' ? 'orbit' : 'baby');
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

function refreshButtons() {
  const now = parent.clip;
  for (const b of bar.children) b.setAttribute('aria-pressed', b.dataset.clip === now);
  document.getElementById('story').setAttribute('aria-pressed', mode === 'story');
  document.getElementById('now').textContent = mode === 'keys' ? `You are the parent: ${LABEL[now] || 'Waiting'}` : mode === 'story' ? `Story loop: ${LABEL[now] || '…'}` : `On repeat: ${LABEL[solo]}`;
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}

const clock = new THREE.Clock();
let frozen = false;
const _prev = new THREE.Vector3().copy(focus);
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  resize(); if (!frozen) { drive(dt); parent.update(dt); }
  const p = parent.group.position;
  key.target.position.set(p.x, 0.8, p.z); key.position.copy(key.target.position).add(KEY_OFFSET);
  focus.lerp(_c.set(p.x, 0.95, p.z), 1 - Math.exp(-dt * 4));
  look.lerp(_c.set(p.x, 1.25, p.z), 1 - Math.exp(-dt * 7));
  if (view === 'orbit') { camera.position.add(_c.subVectors(focus, _prev)); controls.target.copy(focus); controls.update(); }
  else if (view === 'baby') {
    // the baby sits on the floor about 1.7 m from the parent, on the side toward the stage centre
    const r = Math.hypot(p.x, p.z) || 1, k = Math.max(0, 1 - 1.7 / r);
    camera.position.lerp(_c.set(p.x * k, 0.35, p.z * k), 1 - Math.exp(-dt * 3)); camera.lookAt(look);
  }
  else { camera.position.set(p.x * 0.6, 1.5, p.z + 10); camera.lookAt(p.x * 0.6, 1.0, p.z); }
  _prev.copy(focus);
  refreshButtons();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
setView('orbit'); startStory(); frame();

// for screenshots and tuning from the console
window.lab = {
  parent, setView, startSolo, startStory, camera, controls, scene, renderer,
  freeze(name, t, yaw = 0, d = 4.2, h = 0.95) {
    frozen = true; setView('orbit'); parent.group.position.set(0, 0, 0); parent.group.rotation.y = yaw; parent.scrub(name, t);
    focus.set(0, h, 0); _prev.copy(focus); camera.position.set(0, h + 0.3, d); controls.target.copy(focus);
  },
  thaw() { frozen = false; },
};
