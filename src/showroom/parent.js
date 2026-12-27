// The parent for Find the Baby: a rigged character built from rounded forms.
// 1 unit = 1 m, y up, origin between the feet on y = 0, faces +z.
// Usage: const parent = createParent(THREE); scene.add(parent.group); parent.update(dt);

export const LOCOMOTION = ['walk', 'hurry', 'run'];
export const ACTIONS = ['look', 'call', 'peek', 'doubletake', 'crouch', 'hug'];

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// Keyframes as a flat list [t0, v0, t1, v1, ...], eased between keys.
function K(t, a) {
  if (t <= a[0]) return a[1];
  for (let i = 2; i < a.length; i += 2) {
    if (t <= a[i]) return lerp(a[i - 1], a[i + 1], sm((t - a[i - 2]) / (a[i] - a[i - 2])));
  }
  return a[a.length - 1];
}

// Body measures, metres.
const THIGH = 0.45, SHIN = 0.44, ANKLE = 0.07, HIP_Y = 0.95;
const UPPER = 0.27, FORE = 0.25;
const HEAD_R = 0.175;

// Every animated channel with its standing value. Clips return only what they change.
const REST = {
  spin: 0,
  hx: 0, hy: 0, hz: 0, hrx: 0, hry: 0, hrz: 0,
  sx: 0, sy: 0, sz: 0, nx: 0, ny: 0, nz: 0,
  lfx: 0.1, lfy: 0, lfz: 0, lfp: 0, lfw: 0.14, lkx: 0.2,
  rfx: -0.1, rfy: 0, rfz: 0, rfp: 0, rfw: -0.14, rkx: -0.2,
  // hands: target in chest space, elbow pole in chest space, optional target in body space (lg, rg = how much)
  lhx: 0.27, lhy: -0.15, lhz: 0.04, lpx: 0.5, lpy: -0.3, lpz: -1, lg: 0, lgx: 0.27, lgy: 0.86, lgz: 0.04,
  rhx: -0.27, rhy: -0.15, rhz: 0.04, rpx: -0.5, rpy: -0.3, rpz: -1, rg: 0, rgx: -0.27, rgy: 0.86, rgz: 0.04,
  lrx: 0, lry: 0, lrz: 0, rrx: 0, rry: 0, rrz: 0,
  brow: 0, worry: 0.35, eye: 1, px: 0, py: 0, mouth: 0, smile: 0.15,
  bubble: 0, baby: 0, held: 0, babyZ: 1.2, prop: 0,
};
const CH = Object.keys(REST);

function hands(p, side, a, x, y, z, pole) {
  const k = side > 0 ? 'l' : 'r';
  p[k + 'hx'] = lerp(REST[k + 'hx'], x, a);
  p[k + 'hy'] = lerp(REST[k + 'hy'], y, a);
  p[k + 'hz'] = lerp(REST[k + 'hz'], z, a);
  if (pole) {
    p[k + 'px'] = lerp(REST[k + 'px'], pole[0], a);
    p[k + 'py'] = lerp(REST[k + 'py'], pole[1], a);
    p[k + 'pz'] = lerp(REST[k + 'pz'], pole[2], a);
  }
}

function gait(ph, g, p) {
  for (const [k, off, side] of [['l', 0, 1], ['r', 0.5, -1]]) {
    const f = frac(ph + off);
    let z, y, pt;
    if (f < g.duty) {
      const u = f / g.duty;
      const heel = Math.max(0, 1 - u / 0.18), toe = Math.max(0, (u - 0.7) / 0.3);
      z = g.S * (g.front - u);
      y = 0.05 * toe * toe;
      pt = -0.3 * heel + 0.6 * toe * toe;
    } else {
      const s = (f - g.duty) / (1 - g.duty);
      z = g.S * (g.front - 1 + sm(s));
      y = 0.05 * (1 - s) * (1 - s) + g.lift * Math.sin(Math.PI * Math.pow(s, 0.8));
      pt = lerp(0.6, -0.3, sm(s * 1.1));
    }
    p[k + 'fx'] = side * g.width; p[k + 'fy'] = y; p[k + 'fz'] = z; p[k + 'fp'] = pt; p[k + 'fw'] = side * 0.07;
  }
  const c1 = Math.cos(TAU * ph), c2 = Math.cos(2 * TAU * ph), cs = Math.cos(TAU * (ph - g.duty / 2));
  p.hy = -g.base - g.bob * c2;
  p.hx = g.sway * cs; p.hrz = g.roll * cs;
  p.hry = -g.twist * c1; p.sy = g.twist * 1.6 * c1;
  p.hrx = g.lean; p.sx = g.lean * 0.5; p.nx = -g.lean * 0.9;
  return c1;
}

const CLIPS = {
  idle: {
    fn(t, p) {
      const b = Math.sin(t * 1.7);
      p.hy = -0.012 + 0.006 * b; p.sx = 0.03 + 0.015 * b;
      p.hx = 0.03 * Math.sin(t * 0.6); p.hrz = 0.03 * Math.sin(t * 0.6);
      p.ny = 0.55 * Math.sin(t * 0.9) * sm(Math.abs(Math.sin(t * 0.45)) * 2);
      p.px = p.ny * 0.5;
      // wringing hands
      const w = Math.sin(t * 5.2) * 0.012;
      hands(p, 1, 1, 0.05, 0.04 + w, 0.21, [0.8, -0.6, -0.4]);
      hands(p, -1, 1, -0.05, 0.03 - w, 0.23, [-0.8, -0.6, -0.4]);
      p.worry = 0.8; p.smile = -0.2;
    },
  },
  walk: {
    speed: 1.3, g: { S: 0.64, duty: 0.62, front: 0.5, lift: 0.1, width: 0.085, base: 0.03, bob: 0.024, sway: 0.03, roll: 0.06, twist: 0.12, lean: 0.05 },
    fn(t, p, ph, k) {
      const g = { ...this.g, S: this.g.S * k };
      const c = gait(ph, g, p);
      // one hand keeps hold of the bag strap, the other swings wide; the head searches in looks that hold
      hands(p, 1, 1, 0.035, 0.16 + 0.012 * c, 0.175, [1, -0.8, -0.2]);
      hands(p, -1, 1, -0.28, -0.13 + 0.03 * Math.abs(c), 0.03 + 0.27 * c);
      const peer = Math.tanh(2.2 * Math.sin(t * 1.5));
      p.ny = 0.55 * peer; p.px = 0.6 * peer; p.nz = -0.07 * peer + 0.03 * c;
      p.nx = (p.nx || 0) + 0.04 * Math.cos(2 * TAU * ph);
      p.worry = 0.55; p.smile = -0.1; p.brow = 0.15 * Math.abs(peer);
    },
  },
  hurry: {
    speed: 2.3, g: { S: 0.66, duty: 0.55, front: 0.47, lift: 0.13, width: 0.075, base: 0.05, bob: 0.03, sway: 0.015, roll: 0.05, twist: 0.16, lean: 0.2 },
    fn(t, p, ph, k) {
      const g = { ...this.g, S: this.g.S * k };
      const c = gait(ph, g, p);
      // hands up by the chest, fingers fluttering
      const fl = Math.sin(t * 17) * 0.012;
      hands(p, 1, 1, 0.17, 0.1 + fl, 0.2 - 0.07 * c, [1, -0.6, -0.5]);
      hands(p, -1, 1, -0.17, 0.1 - fl, 0.2 + 0.07 * c, [-1, -0.6, -0.5]);
      // head darts side to side and holds
      const dart = Math.tanh(3 * Math.sin(t * 2.6));
      p.ny = 0.75 * dart; p.px = 0.7 * dart; p.nz = -0.08 * dart;
      p.worry = 1; p.brow = 0.3; p.mouth = 0.25; p.smile = -0.5; p.eye = 1.15;
    },
  },
  run: {
    speed: 4.4, g: { S: 0.95, duty: 0.36, front: 0.42, lift: 0.3, width: 0.06, base: 0.075, bob: -0.05, sway: 0.01, roll: 0.06, twist: 0.26, lean: 0.34 },
    fn(t, p, ph, k) {
      const g = { ...this.g, S: this.g.S * k };
      const c = gait(ph, g, p);
      hands(p, 1, 1, 0.24, 0.0 - 0.16 * c, 0.14 - 0.26 * c, [0.6, -0.3, -1]);
      hands(p, -1, 1, -0.24, 0.0 + 0.16 * c, 0.14 + 0.26 * c, [-0.6, -0.3, -1]);
      p.nx = -0.42 + 0.05 * Math.cos(2 * TAU * ph); p.nz = 0.06 * c;
      p.worry = 1; p.brow = 0.6; p.eye = 1.3; p.mouth = 0.75; p.smile = -0.3;
    },
  },
  look: {
    dur: 5.2,
    fn(t, p) {
      const up = K(t, [0, 0, 0.45, 1, 3.9, 1, 4.5, 0]);          // hand to brow
      const tip = K(t, [0.2, 0, 0.7, 1, 3.6, 1, 4.1, 0]);        // onto tiptoes
      const turn = K(t, [0.5, 0, 1.3, 1, 2.1, 1, 3.1, -1, 3.8, -1, 4.5, 0]);
      const slump = K(t, [4.1, 0, 4.6, 1, 5.2, 0.4]);
      p.lfx = 0.14; p.rfx = -0.14;
      p.hy = K(t, [0, 0, 0.2, -0.05, 0.6, 0]) + 0.06 * tip - 0.04 * slump;
      p.lfy = 0.06 * tip; p.rfy = 0.06 * tip; p.lfp = 0.55 * tip; p.rfp = 0.55 * tip;
      p.hry = 0.25 * turn; p.sy = 0.5 * turn; p.ny = 0.35 * turn; p.px = 0.5 * turn;
      p.hrx = 0.12 * up; p.sx = 0.1 * up + 0.22 * slump; p.nx = -0.12 * up + 0.3 * slump;
      p.hz = -0.04 * up;
      hands(p, -1, up, -0.1, 0.665, 0.2, [-1, 0.25, -0.1]);
      p.rry = -1.3 * up; p.rrx = -0.5 * up;
      hands(p, 1, up, 0.19, -0.02, 0.03, [1, 0, -0.7]);
      p.worry = 0.8 + 0.2 * slump; p.eye = 1 - 0.25 * up + 0.1 * slump; p.smile = -0.3 - 0.4 * slump;
      p.brow = -0.3 * up;
    },
  },
  call: {
    dur: 5.0, bubble: 'BAAABY?!',
    fn(t, p) {
      const inhale = K(t, [0, 0, 0.45, 1, 0.7, 0, 1.9, 0, 2.3, 1, 2.55, 0]);
      const shout = K(t, [0.5, 0, 0.75, 1, 1.75, 1, 2.0, 0.15, 2.4, 0.15, 2.65, 1, 3.6, 1, 3.9, 0]);
      const cup = K(t, [0.1, 0, 0.6, 1, 3.7, 1, 4.1, 0]);
      const listen = K(t, [3.8, 0, 4.2, 1, 4.7, 1, 5.0, 0]);
      const dir = K(t, [0.5, -1, 1.8, -0.2, 2.5, 0.3, 3.7, 1, 4.2, 0]);
      const shake = shout * Math.sin(t * 30) * 0.012;
      p.lfx = 0.15; p.rfx = -0.15;
      p.hy = -0.03 * inhale + 0.05 * shout; p.lfy = 0.05 * shout; p.rfy = 0.05 * shout; p.lfp = 0.5 * shout; p.rfp = 0.5 * shout;
      p.hrx = -0.1 * inhale + 0.2 * shout; p.sx = -0.22 * inhale + 0.22 * shout; p.nx = 0.1 * inhale - 0.22 * shout;
      p.hz = 0.03 * inhale - 0.05 * shout;
      p.sy = 0.5 * dir * cup; p.hry = 0.2 * dir * cup; p.ny = 0.15 * dir * cup + shake + 0.5 * listen; p.nz = -0.3 * listen;
      hands(p, 1, cup, 0.095, 0.51 + shake, 0.26, [1, -0.45, -0.1]);
      hands(p, -1, cup * (1 - listen), -0.095, 0.51 - shake, 0.26, [-1, -0.45, -0.1]);
      if (listen > 0) { hands(p, -1, Math.max(listen, cup * (1 - listen)), lerp(-0.095, -0.25, listen), lerp(0.51, 0.5, listen), lerp(0.26, 0.09, listen), [-1, -0.8, -0.2]); }
      p.mouth = 0.15 * inhale + shout; p.eye = 1 - 0.55 * shout + 0.3 * listen; p.worry = 1; p.brow = 0.4 * shout + 0.5 * listen;
      p.smile = -0.3; p.px = 0.6 * listen;
      p.bubble = K(t, [0.6, 0, 0.8, 1, 1.7, 1, 1.95, 0, 2.5, 0, 2.7, 1, 3.5, 1, 3.8, 0]);
    },
  },
  peek: {
    dur: 5.4,
    fn(t, p) {
      const inn = K(t, [0, 0, 0.7, 1, 4.3, 1, 5.0, 0]);          // lean in, part the clothes
      const part = K(t, [0.5, 0, 1.0, 1, 4.2, 1, 4.6, 0]);
      const low = K(t, [2.3, 0, 2.9, 1, 3.9, 1, 4.4, 0]);        // drop to look underneath
      const scan = K(t, [1.0, 0, 1.4, 1, 1.8, 1, 2.2, -1, 2.5, -1, 2.9, 0, 3.1, 0.7, 3.5, -0.7, 3.9, 0]);
      const shrug = K(t, [4.6, 0, 4.95, 1, 5.4, 0]);
      p.prop = K(t, [0, 0, 0.35, 1, 5.0, 1, 5.4, 0]);
      p.lfx = 0.19; p.rfx = -0.19; p.lfz = 0.06 * inn; p.rfz = -0.08 * inn;
      p.hy = -0.1 * inn - 0.3 * low; p.hz = -0.12 * inn - 0.1 * low;
      p.hrx = 0.55 * inn + 0.3 * low; p.sx = 0.2 * inn + 0.12 * low; p.nx = -0.4 * inn - 0.3 * low;
      p.ny = 0.6 * scan; p.nz = 0.5 * low * Math.sign(scan || 1) * Math.min(1, Math.abs(scan) * 3); p.px = 0.7 * scan;
      p.lg = inn; p.rg = inn;
      p.lgx = 0.1 + 0.2 * part; p.lgy = 1.02 - 0.3 * low; p.lgz = 0.56;
      p.rgx = -0.1 - 0.2 * part; p.rgy = 1.02 - 0.3 * low; p.rgz = 0.56;
      p.lpx = 1; p.lpy = -0.2; p.lpz = -0.2; p.rpx = -1; p.rpy = -0.2; p.rpz = -0.2;
      // shrug at the end: nothing there
      hands(p, 1, shrug, 0.36, 0.08, 0.16, [0.6, -1, -0.3]);
      hands(p, -1, shrug, -0.36, 0.08, 0.16, [-0.6, -1, -0.3]);
      p.hy += 0.03 * shrug; p.sz = 0.08 * shrug; p.nz += 0.2 * shrug;
      p.worry = 0.7; p.eye = 1 + 0.25 * inn; p.brow = 0.4 * inn; p.mouth = 0.15 * low; p.smile = -0.2 - 0.3 * shrug;
    },
  },
  doubletake: {
    dur: 3.6, bubble: '!?',
    fn(t, p) {
      const glance = K(t, [0, 0, 0.45, 1, 0.75, 1, 1.05, 0]);     // casual look left
      const freeze = K(t, [1.05, 0, 1.2, 1, 1.38, 0]);            // the penny drops
      const snap = K(t, [1.3, 0, 1.44, 1.25, 1.6, 0.95, 1.75, 1, 2.6, 1, 3.0, 0]);
      const hop = K(t, [1.3, 0, 1.45, 1, 1.66, 0]);
      const peer = K(t, [1.8, 0, 2.3, 1, 2.6, 1, 2.9, 0]);
      const deflate = K(t, [2.7, 0, 3.1, 1, 3.6, 0.3]);
      p.lfz = 0.12; p.rfz = -0.1; p.lfx = 0.1; p.rfx = -0.11;
      p.hy = -0.06 * freeze + 0.09 * hop - 0.03 * peer - 0.04 * deflate;
      p.lfy = 0.07 * hop; p.rfy = 0.09 * hop;
      p.ny = 0.75 * glance + 1.0 * snap; p.sy = 0.12 * glance + 0.55 * snap; p.hry = 0.3 * snap;
      p.nx = 0.05 * glance + 0.15 * freeze - 0.1 * snap + 0.25 * deflate; p.hrx = 0.18 * peer; p.sx = 0.14 * peer + 0.2 * deflate;
      p.nz = -0.15 * peer;
      hands(p, 1, snap, 0.42, 0.22, 0.12, [0.7, -1, -0.2]);
      hands(p, -1, snap, -0.4, 0.3, 0.14, [-0.7, -1, -0.2]);
      p.eye = 1 - 0.2 * glance + 0.55 * snap - 0.2 * peer; p.brow = 1.1 * snap - 0.5 * peer; p.worry = 0.4 + 0.6 * deflate;
      p.mouth = 0.7 * snap * (1 - peer); p.smile = -0.1 - 0.5 * deflate; p.px = 0.7 * glance + 0.6 * snap;
      p.bubble = K(t, [1.35, 0, 1.5, 1, 2.3, 1, 2.6, 0]);
    },
  },
  crouch: {
    loop: 3.4, bubble: 'There you are!',
    fn(t, p) { crouchPose(t, p, 1); p.baby = sm(t / 0.4); p.babyZ = Math.max(0.78, 1.7 - 0.36 * t); p.bubble = K(t, [0.5, 0, 0.8, 1, 2.6, 1, 3.0, 0]); },
  },
  hug: {
    dur: 6.4, bubble: '\u2665',
    fn(t, p) {
      const down = K(t, [0.7, 1, 1.5, 0]);                        // still crouched, then up
      const close = K(t, [0, 0, 0.6, 1]);
      const stretch = K(t, [0.9, 0, 1.4, 1, 1.75, 0]);
      const twirl = K(t, [1.5, 0, 3.4, 1]);
      const settle = K(t, [3.4, 0, 4.0, 1]);
      const sigh = K(t, [4.2, 0, 4.9, 1, 5.6, 0.6]);
      crouchPose(t, p, down);
      p.baby = 1; p.babyZ = lerp(0.78, 0.5, close); p.held = K(t, [0.35, 0, 0.85, 1]);
      p.spin = TAU * twirl;
      const hopT = (1 - down) * (1 - settle) * Math.abs(Math.sin(t * 5.2));
      p.hy = (p.hy || 0) + 0.05 * stretch + 0.035 * hopT - 0.035 * sigh;
      p.lfy = (p.lfy || 0) + 0.05 * stretch; p.rfy = (p.rfy || 0) + 0.05 * stretch;
      p.lfp = (p.lfp || 0) + 0.5 * stretch; p.rfp = (p.rfp || 0) + 0.5 * stretch;
      p.sx = (p.sx || 0) * down - 0.16 * (1 - down) * (1 - sigh) + 0.1 * sigh;
      p.hrx = (p.hrx || 0) * down - 0.06 * (1 - down);
      const rock = settle * Math.sin((t - 3.4) * 2.4);
      p.hx = 0.035 * rock; p.hrz = 0.05 * rock; p.sz = 0.07 * rock;
      p.nz = 0.32 * close; p.nx = 0.28 * close; p.ny = -0.15 * close;
      hands(p, 1, close, -0.05, 0.17, 0.3, [1, -0.7, 0.1]);
      hands(p, -1, close, 0.04, 0.31, 0.31, [-1, -0.5, 0.1]);
      p.eye = lerp(1, 0.08, K(t, [0.5, 0, 0.9, 1])); p.smile = 1; p.worry = lerp(0.2, 0.6, sigh); p.brow = 0.3; p.mouth = 0.35 * sigh * (1 - K(t, [5.2, 0, 5.6, 1]));
      p.bubble = K(t, [1.6, 0, 1.9, 1, 5.6, 1, 6.2, 0]);
    },
  },
};

function crouchPose(t, p, a) {
  const bounce = Math.sin(t * 6.5) * 0.015 * a;
  p.lfx = lerp(0.1, 0.19, a); p.rfx = lerp(-0.1, -0.19, a); p.lfw = lerp(0.14, 0.45, a); p.rfw = lerp(-0.14, -0.45, a);
  p.lkx = lerp(0.2, 0.9, a); p.rkx = lerp(-0.2, -0.9, a);
  p.lfy = 0.05 * a; p.rfy = 0.05 * a; p.lfp = 0.6 * a; p.rfp = 0.6 * a;
  p.hy = -0.5 * a + bounce; p.hz = -0.1 * a; p.hrx = 0.3 * a; p.sx = 0.12 * a; p.nx = -0.25 * a;
  const beck = Math.sin(t * 6.5) * 0.04 * a;
  hands(p, 1, a, 0.5, 0.22 + beck, 0.36, [0.4, -1, -0.2]);
  hands(p, -1, a, -0.5, 0.22 + beck, 0.36, [-0.4, -1, -0.2]);
  p.lrx = -0.7 * a; p.rrx = -0.7 * a;
  p.smile = 1; p.brow = 0.7 * a; p.worry = 0.2; p.eye = 1.15; p.mouth = 0.45 * a;
}

export function createParent(THREE) {
  const V3 = THREE.Vector3, Q = THREE.Quaternion;
  const root = new THREE.Group(); root.name = 'parent';
  const rig = new THREE.Group(); root.add(rig);

  // ---- materials
  const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.7, ...o });
  const M = {
    skin: phys(0xd9a078, { roughness: 0.52, sheen: 0.5, sheenColor: new THREE.Color(0xff9a7a), sheenRoughness: 0.4 }),
    cardigan: phys(0x7d4f63, { roughness: 0.9, sheen: 0.45, sheenColor: new THREE.Color(0xd9b3c2), sheenRoughness: 0.55 }),
    shirt: phys(0xf4eee2, { roughness: 0.85, sheen: 0.4 }),
    trousers: phys(0x2b6a70, { roughness: 0.82, sheen: 0.6, sheenColor: new THREE.Color(0x8fd0d0) }),
    shoe: phys(0xf7f4ee, { roughness: 0.45, clearcoat: 0.3 }),
    sole: phys(0xe4583c, { roughness: 0.6 }),
    hair: phys(0x5b2a1c, { roughness: 0.48, sheen: 1, sheenColor: new THREE.Color(0xd08050), sheenRoughness: 0.3 }),
    bag: phys(0xd9523a, { roughness: 0.6, clearcoat: 0.15 }),
    strap: phys(0x7a2c20, { roughness: 0.7 }),
    dark: phys(0x1d1a1c, { roughness: 0.35 }),
    white: phys(0xffffff, { roughness: 0.25 }),
    cheek: phys(0xe8846c, { roughness: 0.7, transparent: true, opacity: 0.55 }),
    lip: phys(0x6b2420, { roughness: 0.5 }),
    toy: phys(0x7fc8e8, { roughness: 0.6 }),
  };

  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const limb = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 8, 20); g.translate(0, -len / 2, 0); return g; };
  const ball = (r) => new THREE.SphereGeometry(r, 28, 20);

  // ---- skeleton and body
  const hips = group(rig, 0, HIP_Y, 0);
  const pelvis = mesh(ball(0.165), M.trousers, hips, 0, 0.02, 0); pelvis.scale.set(1.08, 0.86, 0.74);
  const spine = group(hips, 0, 0.08, 0);

  const profile = [[0.172, -0.03], [0.178, -0.01], [0.179, 0.02], [0.168, 0.05], [0.176, 0.19], [0.17, 0.29], [0.135, 0.355], [0.07, 0.395], [0.001, 0.402]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const smooth = new THREE.SplineCurve(profile).getPoints(40);
  M.cardigan.side = THREE.DoubleSide;
  const chest = mesh(new THREE.LatheGeometry(smooth, 40), M.cardigan, spine); chest.scale.set(1.16, 1, 0.76);
  const hemPts = new THREE.SplineCurve([[0.15, -0.065], [0.169, -0.06], [0.172, -0.02], [0.15, 0.0]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(16);
  const hem = mesh(new THREE.LatheGeometry(hemPts, 40), M.shirt, spine); hem.scale.set(1.14, 1, 0.75); hem.rotation.z = 0.09;
  // shirt front showing in the open cardigan, and buttons
  for (let i = 0; i < 3; i++) mesh(ball(0.011), M.strap, spine, 0.062, 0.08 + i * 0.07, 0.118 + (i === 1 ? 0.006 : 0));
  const collar = mesh(new THREE.TorusGeometry(0.062, 0.02, 12, 28), M.shirt, spine, 0, 0.385, 0.005); collar.rotation.x = Math.PI / 2 - 0.15;
  mesh(new THREE.CylinderGeometry(0.047, 0.052, 0.09, 20), M.skin, spine, 0, 0.415, 0);

  // head
  const head = group(spine, 0, 0.43, 0);
  const HC = 0.15; // head centre above the neck pivot
  const skull = mesh(ball(HEAD_R), M.skin, head, 0, HC, 0); skull.scale.set(0.96, 1, 0.98);
  for (const s of [1, -1]) { const e = mesh(ball(0.034), M.skin, head, s * HEAD_R * 0.95, HC - 0.01, -0.01); e.scale.set(0.5, 1, 0.8); }
  mesh(ball(0.021), M.skin, head, 0, HC - 0.02, HEAD_R * 0.97);
  for (const s of [1, -1]) { const c = mesh(ball(0.032), M.cheek, head, s * 0.095, HC - 0.045, HEAD_R * 0.8); c.scale.set(1, 0.7, 0.4); c.castShadow = false; }

  const eyes = [], brows = [];
  for (const s of [1, -1]) {
    const eye = group(head, s * 0.064, HC + 0.022, HEAD_R * 0.87);
    const w = mesh(ball(0.037), M.white, eye); w.scale.set(1, 1, 0.5); w.castShadow = false;
    const pupil = mesh(ball(0.019), M.dark, eye, 0, 0, 0.014); pupil.scale.set(1, 1, 0.5); pupil.castShadow = false;
    const glint = mesh(ball(0.006), M.white, eye, 0.006, 0.007, 0.024); glint.castShadow = false;
    eyes.push({ eye, pupil, glint, s });
    const bg = new THREE.CapsuleGeometry(0.0085, 0.05, 6, 12); bg.rotateZ(Math.PI / 2);
    const brow = mesh(bg, M.hair, head, s * 0.066, HC + 0.092, HEAD_R * 0.93); brow.castShadow = false;
    brows.push({ brow, s });
  }
  // round glasses, sitting a little crooked
  const specs = group(head, 0, HC + 0.02, HEAD_R * 0.93); specs.rotation.z = -0.07;
  for (const s of [1, -1]) {
    mesh(new THREE.TorusGeometry(0.05, 0.0065, 10, 36), M.dark, specs, s * 0.064, 0, 0.012);
    const arm = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 8), M.dark, specs, s * 0.128, 0.004, -0.07); arm.rotation.x = Math.PI / 2; arm.rotation.z = s * 0.2;
  }
  const bridge = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 8), M.dark, specs, 0, 0.01, 0.016); bridge.rotation.z = Math.PI / 2;
  // mouth: an arc for the closed line, an oval that opens
  const arc = mesh(new THREE.TorusGeometry(0.034, 0.0065, 8, 24, Math.PI), M.lip, head, 0, HC - 0.066, HEAD_R * 0.9); arc.rotation.z = Math.PI; arc.castShadow = false;
  const oval = mesh(ball(0.03), M.lip, head, 0, HC - 0.08, HEAD_R * 0.875); oval.castShadow = false;

  // hair: cap, fringe, a messy bun that wobbles, and strands that have escaped
  const cap = mesh(new THREE.SphereGeometry(HEAD_R * 1.06, 36, 24, 0, TAU, 0, 1.72), M.hair, head, 0, HC + 0.004, -0.006); cap.rotation.x = -0.52; cap.scale.set(0.98, 1, 1);
  const f1 = mesh(ball(0.06), M.hair, head, 0.075, HC + 0.135, 0.085); f1.scale.set(1.3, 0.6, 0.9); f1.rotation.z = -0.5;
  const f2 = mesh(ball(0.05), M.hair, head, -0.06, HC + 0.145, 0.09); f2.scale.set(1.2, 0.55, 0.9); f2.rotation.z = 0.45;
  const bunPivot = group(head, 0, HC + HEAD_R * 0.88, -0.07);
  mesh(ball(0.078), M.hair, bunPivot, 0, 0.055, -0.01).scale.set(1.1, 0.9, 1);
  const strandGeo = new THREE.ConeGeometry(0.009, 0.12, 8); strandGeo.translate(0, 0.06, 0);
  const strands = [];
  for (const [rx, rz, x, y, z] of [[-0.5, 0.7, 0.05, 0.08, -0.02], [0.4, -0.9, -0.05, 0.08, 0], [-0.9, -0.2, 0, 0.09, -0.05], [0.7, 0.3, 0.02, 0.1, 0.03]]) {
    const piv = group(bunPivot, x, y, z); piv.rotation.set(rx, 0, rz);
    const s = group(piv); mesh(strandGeo, M.hair, s); strands.push(s);
  }
  for (const s of [1, -1]) { const w = mesh(strandGeo, M.hair, head, s * HEAD_R * 0.9, HC + 0.07, 0.03); w.rotation.set(0.3, 0, -s * 1.9); w.scale.set(1.2, 0.75, 1.2); }

  // arms
  const arms = {};
  for (const [k, s] of [['l', 1], ['r', -1]]) {
    const upper = group(spine, s * 0.2, 0.325, 0);
    mesh(ball(0.058), M.cardigan, upper);
    mesh(limb(0.052, UPPER), M.cardigan, upper);
    const fore = group(upper, 0, -UPPER, 0);
    mesh(limb(0.046, FORE - 0.03), M.cardigan, fore);
    const cuff = mesh(new THREE.TorusGeometry(0.043, 0.014, 8, 20), M.cardigan, fore, 0, -FORE + 0.035, 0); cuff.rotation.x = Math.PI / 2;
    const hand = group(fore, 0, -FORE, 0);
    const palm = mesh(ball(0.05), M.skin, hand, 0, -0.045, 0); palm.scale.set(0.85, 1.15, 0.5);
    const thumb = mesh(ball(0.02), M.skin, hand, s * -0.035, -0.03, 0.012); thumb.scale.set(0.8, 1.4, 0.8);
    arms[k] = { upper, fore, hand, s };
  }

  // legs
  const legs = {};
  for (const [k, s] of [['l', 1], ['r', -1]]) {
    const thigh = group(hips, s * 0.095, -0.02, 0);
    mesh(limb(0.082, THIGH), M.trousers, thigh);
    const shin = group(thigh, 0, -THIGH, 0);
    mesh(ball(0.076), M.trousers, shin);
    const calf = limb(0.066, SHIN - 0.05); mesh(calf, M.trousers, shin);
    const foot = group(shin, 0, -SHIN, 0);
    const sg = new THREE.CapsuleGeometry(0.052, 0.15, 8, 18); sg.rotateX(Math.PI / 2);
    const shoe = mesh(sg, M.shoe, foot, 0, -0.012, 0.05); shoe.scale.set(1.05, 1, 1);
    const sole = mesh(sg, M.sole, foot, 0, -0.048, 0.05); sole.scale.set(1.12, 0.35, 1.06);
    const tongue = mesh(ball(0.045), M.shoe, foot, 0, 0.012, 0.02); tongue.scale.set(1, 0.9, 1.1);
    legs[k] = { thigh, shin, foot, s };
  }

  // shoulder bag on a cross strap, with a toy hanging off it
  const strap = mesh(new THREE.TorusGeometry(0.262, 0.013, 8, 48), M.strap, spine, 0.0, 0.13, 0);
  strap.rotation.set(0, Math.PI / 2, 0.62, 'ZYX'); strap.scale.set(0.57, 1, 1);
  const bagPivot = group(spine, 0.2, -0.02, 0.01);
  const bg2 = new THREE.CapsuleGeometry(0.085, 0.13, 8, 18); bg2.rotateZ(Math.PI / 2);
  const bag = mesh(bg2, M.bag, bagPivot, 0.035, -0.11, 0); bag.scale.set(1, 1.05, 0.6);
  const flap = mesh(bg2, M.strap, bagPivot, 0.035, -0.07, 0.002); flap.scale.set(1.02, 0.45, 0.63);
  const toyPivot = group(bagPivot, 0.1, -0.13, 0.06);
  mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.07, 6), M.dark, toyPivot, 0, -0.035, 0);
  const toy = mesh(ball(0.034), M.toy, toyPivot, 0, -0.09, 0); for (const s of [1, -1]) mesh(ball(0.015), M.toy, toy, s * 0.026, 0.028, 0);

  // ---- stand-ins that appear with a clip: a baby to hug and a clothes rack to peek into
  const baby = new THREE.Group(); baby.name = 'stand-in baby'; baby.visible = false; root.add(baby);
  {
    const b = new THREE.CapsuleGeometry(0.085, 0.13, 8, 16); b.rotateX(Math.PI / 2);
    mesh(b, M.skin, baby, 0, 0.19, -0.02);
    mesh(ball(0.1), M.white, baby, 0, 0.185, -0.13).scale.set(1.05, 0.95, 0.9);
    mesh(ball(0.1), M.skin, baby, 0, 0.3, 0.15);
    const tuft = mesh(strandGeo, M.hair, baby, 0, 0.39, 0.14); tuft.scale.set(1.3, 0.4, 1.3);
    for (const s of [1, -1]) {
      const e = mesh(ball(0.014), M.dark, baby, s * 0.038, 0.31, 0.24); e.castShadow = false;
      mesh(limb(0.032, 0.11), M.skin, baby, s * 0.085, 0.15, 0.07);
      const th = mesh(limb(0.038, 0.1), M.skin, baby, s * 0.08, 0.14, -0.12); th.rotation.x = -0.5;
    }
  }
  const prop = new THREE.Group(); prop.visible = false; root.add(prop);
  {
    const steel = phys(0xc9ccd2, { roughness: 0.25, metalness: 1 });
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.42, 12), steel, prop, 0, 0.71, 0);
    mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.03, 32), steel, prop, 0, 0.015, 0);
    const rail = mesh(new THREE.TorusGeometry(0.46, 0.014, 8, 48), steel, prop, 0, 1.4, 0); rail.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const sp = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.92, 6), steel, prop, 0, 1.4, 0); sp.rotation.set(0, i * Math.PI / 4, Math.PI / 2); sp.rotation.order = 'YXZ'; }
    const cols = [0xe8b4a0, 0x8fb8c8, 0xf0d890, 0xb89ac0, 0x9cc4a0, 0xe89078, 0xd8d0c0, 0x7a9cc0, 0xf2c0c8, 0xa8c0d8, 0xe0a860];
    const gg = new THREE.CapsuleGeometry(0.11, 0.62, 6, 14);
    cols.forEach((c, i) => {
      // garments all round the rail, leaving a gap on the side that faces the parent (-z)
      const a = -Math.PI / 2 + 0.52 + (i / (cols.length - 1)) * (TAU - 1.04);
      const g = mesh(gg, phys(c, { roughness: 0.9, sheen: 0.8 }), prop, Math.cos(a) * 0.46, 0.95 - (i % 3) * 0.03, Math.sin(a) * 0.46);
      g.scale.set(1.25, 1, 0.3); g.rotation.y = -a + Math.PI / 2 + (i % 2 ? 0.25 : -0.2);
    });
  }

  // speech bubble
  const bubbleCanvas = document.createElement('canvas'); bubbleCanvas.width = 512; bubbleCanvas.height = 256;
  const bubbleTex = new THREE.CanvasTexture(bubbleCanvas); bubbleTex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthTest: false }));
  bubble.center.set(0.5, 0); bubble.position.set(0, 2.04, 0); bubble.renderOrder = 10; root.add(bubble);
  let bubbleText = '';
  function drawBubble(text) {
    if (text === bubbleText) return; bubbleText = text;
    const c = bubbleCanvas.getContext('2d'); c.clearRect(0, 0, 512, 256);
    const heart = text === '\u2665', big = text.length <= 2;
    c.font = `700 ${big ? 150 : text.length > 9 ? 62 : 84}px "Fredoka", "Arial Rounded MT Bold", system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = Math.min(480, c.measureText(text).width + 80), h = big ? 190 : 130, x = 256 - w / 2, y = 20;
    if (!heart) {
      c.fillStyle = '#fffaf2'; c.strokeStyle = '#2a2330'; c.lineWidth = 8; c.lineJoin = 'round';
      c.beginPath(); c.roundRect(x, y, w, h, 56); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(236, y + h - 4); c.lineTo(256, y + h + 36); c.lineTo(288, y + h - 4); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(236, y + h); c.lineTo(256, y + h + 36); c.lineTo(288, y + h); c.stroke();
    }
    c.fillStyle = heart ? '#e4583c' : '#2a2330'; if (heart) c.font = '700 210px system-ui, sans-serif';
    c.fillText(text, 256, y + h / 2 + 6);
    bubbleTex.needsUpdate = true;
  }

  // ---- things that swing and wobble behind the main motion
  function dangle(obj, o) {
    return { obj, o, ax: 0, az: 0, vx: 0, vz: 0, prev: new V3(), pv: new V3(), acc: new V3(), first: true, baseX: obj.rotation.x, baseZ: obj.rotation.z };
  }
  const dangles = [
    dangle(bagPivot, { gain: 0.5, k: 60, d: 5, max: 0.9 }),
    dangle(toyPivot, { gain: 1.0, k: 45, d: 2.5, max: 1.4 }),
    dangle(bunPivot, { gain: -0.12, k: 160, d: 9, max: 0.5 }),
    ...strands.map((s, i) => dangle(s, { gain: -0.3, k: 110 + i * 25, d: 5, max: 0.9 })),
  ];
  const _p = new V3(), _v = new V3(), _a = new V3(), _qq = new Q();
  function stepDangle(D, dt) {
    D.obj.getWorldPosition(_p);
    if (D.first) { D.prev.copy(_p); D.first = false; }
    _v.subVectors(_p, D.prev).divideScalar(dt); D.prev.copy(_p);
    _a.subVectors(_v, D.pv).divideScalar(dt); D.pv.copy(_v);
    if (_a.length() > 60) _a.setLength(60);
    D.acc.lerp(_a, 0.35);
    _a.copy(D.acc).applyQuaternion(D.obj.parent.getWorldQuaternion(_qq).invert());
    const o = D.o;
    D.vx += (o.gain * _a.z * 0.6 - o.k * D.ax - o.d * D.vx) * dt; D.ax = clamp(D.ax + D.vx * dt, -o.max, o.max);
    D.vz += (-o.gain * _a.x * 0.6 - o.k * D.az - o.d * D.vz) * dt; D.az = clamp(D.az + D.vz * dt, -o.max, o.max);
    D.obj.rotation.x = D.baseX + D.ax; D.obj.rotation.z = D.baseZ + D.az;
  }

  // ---- two-bone IK for arms and legs (bones point down their own -y)
  const _d = new V3(), _pp = new V3(), _kd = new V3(), _K = new V3(), _ld = new V3(), _x = new V3(), _y = new V3(), _z = new V3();
  const _m = new THREE.Matrix4(), _qU = new Q(), _qL = new Q(), _qi = new Q();
  function basis(dir, pole, q) {
    _y.copy(dir).negate(); _z.copy(pole).addScaledVector(_y, -pole.dot(_y));
    if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1); _z.normalize();
    _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); q.setFromRotationMatrix(_m);
  }
  function solve(upper, lower, parentQ, P, T, pole, L1, L2) {
    _d.subVectors(T, P); let dist = _d.length(); _d.normalize();
    dist = clamp(dist, Math.abs(L1 - L2) + 0.03, L1 + L2 - 0.002);
    const a = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
    _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_pp.lengthSq() < 1e-8) _pp.set(0, 0, 1); _pp.normalize();
    _kd.copy(_d).multiplyScalar(Math.cos(a)).addScaledVector(_pp, Math.sin(a));
    _K.copy(P).addScaledVector(_kd, L1);
    _ld.copy(P).addScaledVector(_d, dist).sub(_K).normalize();
    basis(_kd, _pp, _qU); upper.quaternion.copy(_qi.copy(parentQ).invert()).multiply(_qU);
    basis(_ld, _pp, _qL); lower.quaternion.copy(_qi.copy(_qU).invert()).multiply(_qL);
    return _qL;
  }

  // ---- state
  const weights = {}; for (const n in CLIPS) weights[n] = n === 'idle' ? 1 : 0;
  const pose = { ...REST }, part = {};
  const S = {
    vel: new V3(), want: new V3(), gaitName: null, heading: 0, faceTo: null,
    action: null, actionT: 0, actionLoop: false, onDone: null, phase: 0, time: 0,
    leanF: 0, leanS: 0, blink: 0, nextBlink: 2,
  };
  const _t = new V3(), _t2 = new V3(), _P = new V3(), _pole = new V3(), _hq = new Q(), _sq = new Q(), _rq = new Q(), _fq = new Q(), _e = new THREE.Euler();
  const _bq = new Q(), _bq2 = new Q();

  function current() {
    if (S.action) return S.action;
    const sp = S.vel.length();
    if (sp < 0.12 && S.want.lengthSq() < 0.01) return 'idle';
    if (S.gaitName) return S.gaitName;
    const w = S.want.length();
    return w > 3.3 ? 'run' : w > 1.75 ? 'hurry' : 'walk';
  }

  function update(dt) {
    dt = Math.min(dt, 1 / 20); if (dt <= 0) return;
    S.time += dt;
    // velocity eases toward what is wanted, so starts and stops have weight
    const want = S.action ? _t.set(0, 0, 0) : _t.copy(S.want);
    const dv = _t2.subVectors(want, S.vel); const maxDv = (S.action ? 14 : want.length() > 3 ? 9 : 7) * dt;
    const before = S.vel.length();
    if (dv.length() > maxDv) dv.setLength(maxDv); S.vel.add(dv);
    const speed = S.vel.length(), accel = (speed - before) / dt;
    root.position.addScaledVector(S.vel, dt);
    let target = S.heading;
    if (speed > 0.25) target = Math.atan2(S.vel.x, S.vel.z);
    else if (S.faceTo) target = Math.atan2(S.faceTo.x - root.position.x, S.faceTo.z - root.position.z);
    let dh = ((target - S.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const turn = dh * (1 - Math.exp(-dt * 9)); S.heading += turn; root.rotation.y = S.heading;
    S.leanF = lerp(S.leanF, clamp(accel * 0.022, -0.22, 0.25), 1 - Math.exp(-dt * 8));
    S.leanS = lerp(S.leanS, clamp(-(turn / dt) * speed * 0.03, -0.3, 0.3), 1 - Math.exp(-dt * 8));

    // action clock
    if (S.action) {
      S.actionT += dt; const c = CLIPS[S.action];
      if (c.dur && S.actionT >= c.dur) {
        if (S.actionLoop) S.actionT = 0; else { const done = S.onDone; S.action = null; S.onDone = null; if (done) done(); }
      }
    }
    const now = current();
    let total = 0;
    for (const n in weights) {
      const goal = n === now ? 1 : 0, rate = dt / (CLIPS[n].dur || CLIPS[n].loop ? 0.32 : 0.26);
      weights[n] = goal > weights[n] ? Math.min(1, weights[n] + rate) : Math.max(0, weights[n] - rate);
      total += sm(weights[n]);
    }
    // stride clock follows the ground speed so feet do not slide
    let cyc = 0, cw = 0;
    for (const n of LOCOMOTION) { const w = sm(weights[n]); if (w > 0) { const c = CLIPS[n]; cyc += w * c.g.S * clamp(speed / c.speed, 0.45, 1.2) / c.g.duty; cw += w; } }
    if (cw > 0) S.phase = frac(S.phase + speed * dt / (cyc / cw));

    blend(dt, speed, total);
  }

  function blend(dt, speed, total, expression) {
    for (const k of CH) pose[k] = 0;
    let bubbleBest = 0, bubbleName = null;
    for (const n in weights) {
      const w = sm(weights[n]) / total; if (w <= 0) continue;
      const c = CLIPS[n]; for (const k in part) delete part[k];
      const t = c.g ? S.time : (n === S.action ? S.actionT : c.loop ? S.actionT : c.dur ? c.dur : S.time);
      c.fn(c.loop ? t % c.loop : t, part, S.phase, c.g ? clamp(speed / c.speed, 0.45, 1.2) : 1);
      for (const k of CH) pose[k] += w * (k in part ? part[k] : REST[k]);
      if (c.bubble && w * (part.bubble || 0) > bubbleBest) { bubbleBest = w * part.bubble; bubbleName = c.bubble; }
    }
    pose.hrx += S.leanF; pose.hrz += S.leanS; pose.sz += S.leanS * 0.6;
    if (expression) Object.assign(pose, expression);
    apply(pose, dt);
    if (bubbleName) drawBubble(bubbleName);
    const bs = sm(pose.bubble); bubble.visible = bs > 0.01;
    const wob = 1 + 0.04 * Math.sin(S.time * 9);
    bubble.scale.set(1.3 * bs * wob, 0.65 * bs * wob, 1);
    for (const D of dangles) stepDangle(D, dt);
  }

  function apply(p, dt) {
    rig.rotation.y = p.spin;
    hips.position.set(p.hx, HIP_Y + p.hy, p.hz); hips.rotation.set(p.hrx, p.hry, p.hrz, 'YXZ');
    spine.rotation.set(p.sx, p.sy, p.sz, 'YXZ'); head.rotation.set(p.nx, p.ny, p.nz, 'YXZ');
    root.updateWorldMatrix(true, true);
    hips.getWorldQuaternion(_hq); spine.getWorldQuaternion(_sq); rig.getWorldQuaternion(_rq);

    for (const k of ['l', 'r']) {
      const L = legs[k];
      L.thigh.getWorldPosition(_P);
      rig.localToWorld(_t.set(p[k + 'fx'], p[k + 'fy'] + ANKLE, p[k + 'fz']));
      _pole.set(p[k + 'kx'], 0, 1).applyQuaternion(_rq);
      const q = solve(L.thigh, L.shin, _hq, _P, _t, _pole, THIGH, SHIN);
      _fq.copy(_rq).multiply(_bq.setFromEuler(_e.set(p[k + 'fp'], p[k + 'fw'], 0, 'YXZ')));
      L.foot.quaternion.copy(_bq2.copy(q).invert()).multiply(_fq);

      const A = arms[k];
      A.upper.getWorldPosition(_P);
      spine.localToWorld(_t.set(p[k + 'hx'], p[k + 'hy'], p[k + 'hz']));
      if (p[k + 'g'] > 0.001) { rig.localToWorld(_t2.set(p[k + 'gx'], p[k + 'gy'], p[k + 'gz'])); _t.lerp(_t2, clamp(p[k + 'g'], 0, 1)); }
      _pole.set(p[k + 'px'], p[k + 'py'], p[k + 'pz']).applyQuaternion(_sq);
      solve(A.upper, A.fore, _sq, _P, _t, _pole, UPPER, FORE);
      A.hand.rotation.set(p[k + 'rx'], p[k + 'ry'], p[k + 'rz']);
    }

    // face
    S.nextBlink -= dt; if (S.nextBlink < 0) { S.blink = 0.13; S.nextBlink = 1.5 + Math.random() * 3; }
    S.blink = Math.max(0, S.blink - dt);
    const open = clamp(p.eye, 0.06, 1.5) * (S.blink > 0 ? 0.1 : 1);
    for (const { eye, pupil, glint } of eyes) {
      eye.scale.set(1, clamp(open, 0.06, 1.25), 1);
      const big = open > 1.2 ? 0.8 : 1; pupil.scale.set(big, big, 0.5);
      pupil.position.x = clamp(p.px, -1, 1) * 0.013; pupil.position.y = clamp(p.py, -1, 1) * 0.01;
      glint.position.x = pupil.position.x + 0.006;
    }
    for (const { brow, s } of brows) {
      brow.position.y = HC + 0.092 + 0.022 * p.brow;
      brow.rotation.z = -s * 0.5 * clamp(p.worry, -1, 1.2);
    }
    const mo = clamp(p.mouth, 0, 1.2);
    const grin = Math.max(0, clamp(p.smile, -1, 1));
    oval.scale.set(lerp(0.6, 0.95, mo) * (1 + 0.5 * grin), Math.max(0.02, mo * 1.25) * (1 - 0.3 * grin), 0.4); oval.visible = mo > 0.06;
    oval.position.y = HC - 0.068 - 0.02 * mo;
    const sv = clamp(p.smile, -1, 1); arc.scale.set(1 - 0.3 * mo, Math.max(0.1, Math.abs(sv)) * 0.75, 1);
    arc.rotation.z = sv < 0 ? 0 : Math.PI;
    arc.position.y = HC - 0.066 + (sv < 0 ? -0.022 : 0.005); arc.visible = mo < 0.12;

    // stand-ins
    const bv = sm(p.baby); baby.visible = bv > 0.01 && !(api.hideFloorBaby && p.held < 0.05);
    if (baby.visible) {
      rig.localToWorld(_t.set(0, 0, p.babyZ)); spine.localToWorld(_t2.set(0.0, 0.12, 0.035));
      const h = sm(p.held); _t.lerp(_t2, h); root.worldToLocal(_t); baby.position.copy(_t);
      baby.position.y += 0.03 * Math.abs(Math.sin(S.time * 9)) * (1 - h);
      _bq.setFromEuler(_e.set(0, p.spin + Math.PI, 0)); _bq2.copy(_bq).multiply(_fq.setFromEuler(_e.set(-1.19, 0, 0)));
      baby.quaternion.copy(_bq).slerp(_bq2, h); baby.scale.setScalar(bv);
    }
    const pv = sm(p.prop); prop.visible = pv > 0.01;
    if (prop.visible) { prop.position.set(0, 0, 1.08); prop.scale.set(pv, pv * (1 + 0.25 * Math.sin(pv * Math.PI)), pv); }
  }

  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  const api = {
    hideFloorBaby: false,
    group: root,
    update,
    /** Wanted ground velocity in world metres per second; gait is 'walk', 'hurry', 'run' or null to choose by speed. */
    move(vx, vz, gaitName = null) { S.want.set(vx, 0, vz); S.gaitName = gaitName; },
    /** Play an acting clip. loop repeats it; onDone runs when a single play ends. */
    play(name, { loop = false, onDone = null } = {}) {
      if (LOCOMOTION.includes(name) || name === 'idle') { S.action = null; S.gaitName = name === 'idle' ? null : name; return; }
      if (!CLIPS[name]) return;
      S.action = name; S.actionT = 0; S.actionLoop = loop; S.onDone = onDone;
    },
    stop() { S.action = null; S.onDone = null; },
    /** Freeze one clip at time t (stride phase for walk, hurry, run), for inspection. */
    scrub(name, t, expression) {
      for (const n in weights) weights[n] = n === name ? 1 : 0;
      const c = CLIPS[name]; S.action = c.g || name === 'idle' ? null : name; S.actionT = t; S.phase = frac(t); S.time = t;
      S.leanF = S.leanS = 0; blend(1 / 60, c.g ? c.speed : 0, 1, expression);
    },
    /** Turn to face a world point while standing; null to keep the heading. */
    face(point) { S.faceTo = point; },
    get clip() { return current(); },
    get speed() { return S.vel.length(); },
    speeds: Object.fromEntries(LOCOMOTION.map((n) => [n, CLIPS[n].speed])),
    durations: Object.fromEntries(ACTIONS.map((n) => [n, CLIPS[n].dur || CLIPS[n].loop])),
  };
  return api;
}
