// The baby for Find the Baby: a code-built, rigged character with procedural
// and hand-keyed animation. 1 unit = 1 m, y up, origin on the floor, faces +z.
//
//   const baby = createBaby(THREE, { bounds: { center, radius }, onState });
//   scene.add(baby.group);
//   baby.lookTarget.copy(camera.position);   // who the baby looks at and flees from
//   baby.update(dt);
//   baby.play('giggle');                     // crawl sit stand hug giggle startle escape

export const CLIPS = ['crawl', 'sit', 'stand', 'hug', 'giggle', 'startle', 'escape'];

export function createBaby(THREE, opts = {}) {
  // Smaller meshes on the three playmates, with identical joints and clips.
  const simple = opts.playmate
  const D = Math.PI / 180;
  const V3 = THREE.Vector3;
  const Q = THREE.Quaternion;
  const bounds = opts.bounds || { center: new V3(), radius: 2.2 };
  const rand = (a, b) => a + Math.random() * (b - a);
  const sat = (x) => Math.min(1, Math.max(0, x));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (x) => x * x * (3 - 2 * x);
  const frac = (x) => x - Math.floor(x);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const EASE = {
    lin: (u) => u,
    io: smooth,
    in: (u) => u * u,
    out: (u) => 1 - (1 - u) * (1 - u),
    back: (u) => 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2),
  };

  // ---------- materials: soft and matte ----------
  const skin = new THREE.MeshStandardMaterial({ color: 0xf8bd9b, roughness: 0.66 });
  const diaperMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf5, roughness: 0.95 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x8b5a33, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2c1c15, roughness: 0.7, envMapIntensity: 0.3 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0xc2566a, roughness: 0.8 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf6a3ad, roughness: 0.8 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xa8523f, roughness: 0.8 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xff8f86, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false });
  const browMat = new THREE.MeshStandardMaterial({ color: 0xb07f5a, roughness: 0.9 });

  // ---------- skeleton ----------
  const J = {};
  function joint(name, parent, x, y, z) {
    const o = name === 'body' ? new THREE.Group() : new THREE.Bone();
    o.name = name;
    o.position.set(x, y, z);
    parent.add(o);
    J[name] = o;
    return o;
  }
  const group = new THREE.Group();
  group.name = 'baby';
  const body = joint('body', group, 0, 0, 0);
  const UA = 0.055, FA = 0.055, TH = 0.065, SH = 0.06, KNEE_R = 0.05, HIP_Y = 0.18;
  const SHX = 0.078, LEGX = 0.056;
  joint('hips', body, 0, HIP_Y, 0);
  joint('spine', J.hips, 0, 0.03, 0);
  joint('chest', J.spine, 0, 0.09, 0);
  joint('neck', J.chest, 0, 0.075, 0);
  joint('head', J.neck, 0, 0.01, 0);
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    joint('arm' + S, J.chest, s * SHX, 0.035, 0);
    joint('fore' + S, J['arm' + S], 0, -UA, 0);
    joint('hand' + S, J['fore' + S], 0, -FA, 0);
    joint('leg' + S, J.hips, s * LEGX, -0.03, 0);
    joint('shin' + S, J['leg' + S], 0, -TH, 0);
    joint('foot' + S, J['shin' + S], 0, -SH, 0);
  }
  const NAMES = ['hips', 'spine', 'chest', 'neck', 'head',
    'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR',
    'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
  const BI = {};
  NAMES.forEach((n, i) => { BI[n] = i; });
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(NAMES.map((n) => J[n]));

  // ---------- body: a few smooth skinned shapes ----------
  // A surface of revolution around a vertical axis through (ox, oz), from a
  // smooth profile of [radius, y] points, bound to the skeleton by height.
  function skinned(profile, ox, oz, mat, weigh, sx = 1, sz = 1) {
    const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
    const pts = curve.getPoints(simple ? 16 : 56).map((p) => new THREE.Vector2(Math.max(0.0004, p.x), p.y));
    const geo = new THREE.LatheGeometry(pts, simple ? 12 : 36);
    geo.scale(sx, 1, sz);
    geo.translate(ox, 0, oz);
    const pos = geo.attributes.position;
    const idx = new Uint16Array(pos.count * 4), wts = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const [a, b, w] = weigh(pos.getY(i));
      idx[i * 4] = BI[a]; idx[i * 4 + 1] = BI[b];
      wts[i * 4] = 1 - w; wts[i * 4 + 1] = w;
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(wts, 4));
    geo.computeVertexNormals();
    const m = new THREE.SkinnedMesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    body.add(m);
    m.bind(skeleton, new THREE.Matrix4());
    return m;
  }
  const ramp = (y, y0, y1) => smooth(sat((y - y0) / (y1 - y0)));
  const H = HIP_Y;
  // tummy and chest in one piece
  skinned(
    [[0.09, H - 0.01], [0.112, H + 0.035], [0.114, H + 0.07], [0.104, H + 0.115], [0.086, H + 0.155], [0.06, H + 0.19], [0.03, H + 0.21], [0.0005, H + 0.215]],
    0, 0.006, skin,
    (y) => (y < H + 0.075 ? ['hips', 'spine', ramp(y, H + 0.005, H + 0.07)] : ['spine', 'chest', ramp(y, H + 0.085, H + 0.16)]), 1, 0.98);
  // diaper: a plain soft shell
  skinned(
    [[0.0005, H - 0.106], [0.06, H - 0.099], [0.106, H - 0.07], [0.124, H - 0.022], [0.122, H + 0.02], [0.116, H + 0.04], [0.108, H + 0.046], [0.1, H + 0.04]],
    0, 0, diaperMat,
    (y) => ['hips', 'spine', 0.35 * ramp(y, H + 0.01, H + 0.05)], 1, 1.02);
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    // arm: one tube from the shoulder to a mitten
    const ay = H + 0.03 + 0.09 + 0.035;
    skinned(
      [[0.0005, ay - 0.158], [0.03, ay - 0.152], [0.045, ay - 0.128], [0.043, ay - 0.105], [0.04, ay - 0.08], [0.042, ay - 0.04], [0.044, ay - 0.005], [0.039, ay + 0.016], [0.024, ay + 0.031], [0.0005, ay + 0.036]],
      s * SHX, 0, skin,
      (y) => {
        const d = ay - y;
        return d < UA + 0.03 ? ['arm' + S, 'fore' + S, ramp(d, UA - 0.03, UA + 0.03)] : ['fore' + S, 'hand' + S, ramp(d, UA + FA - 0.02, UA + FA)];
      });
    // leg: one tube from the hip to the ankle, and a small round foot
    const ly = H - 0.03;
    skinned(
      [[0.0005, ly - 0.14], [0.03, ly - 0.136], [0.044, ly - 0.118], [0.05, ly - 0.09], [0.056, ly - 0.06], [0.06, ly - 0.015], [0.048, ly + 0.02], [0.0005, ly + 0.035]],
      s * LEGX, 0, skin,
      (y) => ['leg' + S, 'shin' + S, ramp(ly - y, TH - 0.03, TH + 0.03)]);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 28, 20), skin);
    foot.scale.set(1, 0.64, 1.35);
    foot.position.set(0, 0, 0.018);
    foot.castShadow = true;
    J['foot' + S].add(foot);
  }

  // ---------- head: one plain shape with full cheeks ----------
  const HR = 0.15, HSY = 0.93;
  const cheekX = (ny) => 1 + 0.14 * Math.exp(-Math.pow((ny + 0.38) / 0.5, 2));
  const cheekZ = (ny) => 1 + 0.05 * Math.exp(-Math.pow((ny + 0.38) / 0.5, 2));
  const headGeo = new THREE.SphereGeometry(HR, simple ? 20 : 56, simple ? 14 : 40);
  {
    const p = headGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const ny = p.getY(i) / HR;
      p.setXYZ(i, p.getX(i) * cheekX(ny), p.getY(i) * HSY, p.getZ(i) * cheekZ(ny));
    }
    headGeo.computeVertexNormals();
  }
  const head = new THREE.Group();
  head.position.set(0, 0.125, 0);
  J.head.add(head);
  const headMesh = new THREE.Mesh(headGeo, skin);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);
  // z of the head's front surface at (x, y)
  function surf(x, y) {
    const ny = y / (HR * HSY);
    const x0 = x / cheekX(ny), y0 = ny * HR;
    return Math.sqrt(Math.max(0, HR * HR - x0 * x0 - y0 * y0)) * cheekZ(ny);
  }
  function part(geo, mat, x, y, lift = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, surf(x, y) + lift);
    m.rotation.y = Math.atan2(x, surf(x, y)) * 0.9;
    m.rotation.x = -Math.atan2(y, surf(x, y)) * 0.6;
    head.add(m);
    return m;
  }
  // A patch that lies on the head's surface, centred at (cx, cy): flush from every angle.
  function decal(cx, cy, rx, ry, mat, off) {
    const rings = simple ? 3 : 8, segs = simple ? 12 : 30, v = [], idx = [];
    v.push(0, 0, surf(cx, cy) + off);
    for (let r = 1; r <= rings; r++) {
      for (let a = 0; a < segs; a++) {
        const t = a / segs * Math.PI * 2, k = r / rings;
        const x = rx * k * Math.cos(t), y = ry * k * Math.sin(t);
        v.push(x, y, surf(cx + x, cy + y) + off * (1 - 0.6 * k * k));
      }
    }
    for (let a = 0; a < segs; a++) idx.push(0, 1 + a, 1 + (a + 1) % segs);
    for (let r = 1; r < rings; r++) {
      for (let a = 0; a < segs; a++) {
        const i0 = 1 + (r - 1) * segs + a, i1 = 1 + (r - 1) * segs + (a + 1) % segs;
        idx.push(i0, i0 + segs, i1 + segs, i0, i1 + segs, i1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.set(cx, cy, 0);
    head.add(m);
    return m;
  }
  // A half-ring band with round ends, lying on the head's surface: up = an arch, else a smile.
  function arcDecal(cx, cy, rad, half, sy, mat, off, up) {
    const g = new THREE.Group();
    g.position.set(cx, cy, 0);
    head.add(g);
    const n = 28, m = 4, v = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n * Math.PI;
      for (let j = 0; j <= m; j++) {
        const r = rad + half * (j / m * 2 - 1), k = 1 - Math.pow(j / m * 2 - 1, 2);
        const x = r * Math.cos(t), y = (up ? 1 : -1) * r * Math.sin(t) * sy;
        v.push(x, y, surf(cx + x, cy + y) + off * (0.5 + 0.5 * k));
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const a = i * (m + 1) + j, b = a + m + 1;
        if (up) idx.push(a, a + 1, b + 1, a, b + 1, b); else idx.push(a, b + 1, a + 1, a, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat));
    for (const e of [1, -1]) g.attach(decal(cx + e * rad, cy, half, half, mat, off));
    return g;
  }
  const eyes = [];
  for (const s of [1, -1]) {
    const eye = decal(s * 0.062, -0.026, 0.027, 0.0325, eyeMat, 0.0035);
    const g = decal(s * 0.062 + 0.008, -0.026 + 0.01, 0.0085, 0.0085, glintMat, 0.0048);
    eye.attach(g);
    // closed and laughing eyes: one thick arc as wide as the open eye
    const arc = arcDecal(s * 0.062, -0.038, 0.022, 0.0068, 0.8, eyeMat, 0.0035, true);
    arc.visible = false;
    eyes.push({ eye, arc, n: new V3(s * 0.42, -0.15, 0.9).normalize(), c: new V3(s * 0.062, -0.026, 0.14) });
    decal(s * 0.092, -0.068, 0.023, 0.015, blushMat, 0.0015);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), skin);
    ear.scale.set(0.45, 1, 0.8);
    ear.position.set(s * 0.166, -0.03, -0.005);
    ear.castShadow = true;
    head.add(ear);
  }
  // three mouths: a closed smile, a wide open smile, a small round "o"
  const smile = arcDecal(0, -0.056, 0.016, 0.0042, 0.75, lipMat, 0.0025, false);
  const mouth = part(new THREE.SphereGeometry(0.03, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mouthMat, 0, -0.058, -0.002);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), tongueMat);
  tongue.position.set(0, -0.021, 0.006);
  tongue.scale.set(1.25, 0.6, 0.5);
  mouth.add(tongue);
  const ooh = decal(0, -0.068, 0.013, 0.015, mouthMat, 0.002);

  // one smooth curl of hair on top
  const curl = new THREE.CatmullRomCurve3([
    new V3(0, -0.01, 0), new V3(0, 0.028, 0.004), new V3(0.01, 0.055, 0.012), new V3(0.03, 0.066, 0.02), new V3(0.046, 0.052, 0.024), new V3(0.044, 0.036, 0.024),
  ]);
  const curlGeo = new THREE.TubeGeometry(curl, 32, 0.0125, 12, false);
  {
    const p = curlGeo.attributes.position, c = new V3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / 13) / 32;
      curl.getPointAt(t, c);
      const k = 1 - 0.72 * t * t;
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
    }
    curlGeo.computeVertexNormals();
  }
  const tuftJ = new THREE.Group();
  tuftJ.position.set(0, HR * HSY - 0.004, 0.012);
  head.add(tuftJ);
  const curlMesh = new THREE.Mesh(curlGeo, hairMat);
  curlMesh.castShadow = true;
  tuftJ.add(curlMesh);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0125 * 0.28, 10, 8), hairMat);
  tip.position.copy(curl.getPointAt(1));
  tuftJ.add(tip);

  // ---------- poses ----------
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _q = new Q();
  const qe = (x, y, z, out = new Q()) => out.setFromEuler(_e.set(x * D, y * D, z * D, 'YXZ'));
  function newPose() {
    const rot = {};
    for (const n of NAMES) rot[n] = new Q();
    return { rot, pos: new V3() };
  }
  // P({ hips:[x,y,z], arm:[...] (both sides, mirrored), armL:[...], pos:[x,y,z] }) in degrees.
  function P(def) {
    const p = newPose();
    for (const k in def) {
      const v = def[k];
      if (k === 'pos') p.pos.fromArray(v);
      else if (p.rot[k]) qe(v[0], v[1], v[2], p.rot[k]);
      else {
        qe(v[0], v[1], v[2], p.rot[k + 'L']);
        qe(v[0], -v[1], -v[2], p.rot[k + 'R']);
      }
    }
    return p;
  }
  function copyPose(o, a) {
    for (const n of NAMES) o.rot[n].copy(a.rot[n]);
    o.pos.copy(a.pos);
    return o;
  }
  function lerpPose(o, a, b, u) {
    for (const n of NAMES) o.rot[n].slerpQuaternions(a.rot[n], b.rot[n], u);
    o.pos.lerpVectors(a.pos, b.pos, u);
    return o;
  }
  const add = (p, n, x, y, z) => p.rot[n].multiply(qe(x, y, z, _q));
  const addS = (p, n, x, y, z) => { add(p, n + 'L', x, y, z); add(p, n + 'R', x, -y, -z); };
  function evalSeq(keys, t, out) {
    if (t <= keys[0].t) return copyPose(out, keys[0].p);
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i].t) {
        const a = keys[i - 1], b = keys[i];
        return lerpPose(out, a.p, b.p, EASE[b.e || 'io']((t - a.t) / (b.t - a.t)));
      }
    }
    return copyPose(out, keys[keys.length - 1].p);
  }

  const SIT = P({
    pos: [0, 0.1, -0.03], hips: [-4, 0, 0], spine: [12, 0, 0], chest: [8, 0, 0], neck: [-8, 0, 0], head: [-6, 0, 0],
    arm: [-28, 0, 16], fore: [-58, 0, 0], hand: [-10, 0, 0],
    leg: [-96, 36, 0], shin: [34, 0, 0], foot: [0, 0, 0],
  });
  const LEAN = P({
    pos: [0, 0.1, 0], hips: [52, 0, 0], spine: [20, 0, 0], chest: [12, 0, 0], neck: [-40, 0, 0], head: [-30, 0, 0],
    arm: [-89, 0, 8], fore: [-8, 0, 0], hand: [-60, 0, 0],
    leg: [-143, 40, 0], shin: [62, 0, 0], foot: [0, 0, 0],
  });
  const BEAR = P({
    pos: [0, 0.138, 0.02], hips: [95, 0, 0], spine: [-4, 0, 0], chest: [-6, 0, 0], neck: [-52, 0, 0], head: [-36, 0, 0],
    arm: [-85, 0, 6], fore: [-60, 0, 0], hand: [-40, 0, 0],
    leg: [-120, 14, 0], shin: [45, 0, 0], foot: [-20, 0, 0],
  });
  const HALF = P({
    pos: [0, 0.161, 0.03], hips: [48, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], neck: [-30, 0, 0], head: [-22, 0, 0],
    arm: [-52, 0, 26], fore: [-25, 0, 0], hand: [0, 0, 0],
    leg: [-70, 10, 5], shin: [42, 0, 0], foot: [-20, 0, 0],
  });
  const UP = P({
    pos: [0, 0.176, 0.03], hips: [-6, 0, 0], spine: [3, 0, 0], chest: [2, 0, 0], neck: [0, 0, 0], head: [-4, 0, 0],
    arm: [-42, 0, 34], fore: [-55, 0, 0], hand: [0, 0, 0],
    leg: [-8, 6, 10], shin: [22, 0, 0], foot: [-8, 0, 0],
  });
  const TIP = P({
    pos: [0, 0.17, 0], hips: [-24, 0, 0], spine: [-6, 0, 0], chest: [0, 0, 0], neck: [10, 0, 0], head: [14, 0, 0],
    arm: [-95, 0, 55], fore: [-18, 0, 0], hand: [0, 0, 0],
    leg: [2, 4, 9], shin: [10, 0, 0], foot: [14, 0, 0],
  });
  const PLOP = P({
    pos: [0, 0.086, -0.05], hips: [-14, 0, 0], spine: [18, 0, 0], chest: [10, 0, 0], neck: [-4, 0, 0], head: [0, 0, 0],
    arm: [-62, 0, 62], fore: [-40, 0, 0], hand: [0, 0, 0],
    leg: [-122, 30, 0], shin: [16, 0, 0], foot: [0, 0, 0],
  });
  const STAND_KEYS = [
    { t: 0, p: SIT }, { t: 0.6, p: LEAN }, { t: 1.3, p: BEAR }, { t: 1.75, p: BEAR },
    { t: 2.45, p: HALF }, { t: 3.05, p: UP, e: 'back' }, { t: 5.1, p: UP },
    { t: 5.5, p: TIP, e: 'in' }, { t: 5.8, p: PLOP, e: 'in' }, { t: 6.3, p: SIT, e: 'out' },
  ];
  const HUG_CRUNCH = P({
    pos: [0, 0.094, -0.03], hips: [4, 0, 0], spine: [20, 0, 0], chest: [12, 0, 0], neck: [-18, 0, 0], head: [-12, 0, 0],
    arm: [-40, 0, 6], fore: [-95, 0, 0], hand: [0, 0, 0],
    leg: [-96, 36, 0], shin: [38, 0, 0], foot: [0, 0, 0],
  });
  const HUG = P({
    pos: [0, 0.1, -0.03], hips: [-10, 0, 0], spine: [4, 0, 0], chest: [0, 0, 0], neck: [-14, 0, 0], head: [-10, 0, 0],
    arm: [-118, 0, 34], fore: [-12, 0, 0], hand: [0, 0, 0],
    leg: [-94, 40, 0], shin: [30, 0, 0], foot: [0, 0, 0],
  });
  const HUG_KEYS = [{ t: 0, p: SIT }, { t: 0.28, p: HUG_CRUNCH }, { t: 0.62, p: HUG, e: 'back' }];
  const CLAP = P({
    pos: [0, 0.1, -0.03], hips: [-2, 0, 0], spine: [10, 0, 0], chest: [6, 0, 0], neck: [-10, 0, 0], head: [-8, 0, 0],
    arm: [-58, 0, 20], fore: [-52, 0, 0], hand: [0, 0, 0],
    leg: [-96, 36, 0], shin: [34, 0, 0], foot: [0, 0, 0],
  });
  const GIGGLE = P({
    pos: [0, 0.1, -0.04], hips: [-13, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], neck: [-4, 0, 0], head: [-4, 0, 0],
    arm: [-55, 0, 50], fore: [-95, 0, 0], hand: [0, 0, 0],
    leg: [-104, 30, 0], shin: [40, 0, 0], foot: [0, 0, 0],
  });
  const STARTLED = P({
    pos: [0, 0.12, -0.03], hips: [-8, 0, 0], spine: [-4, 0, 0], chest: [-2, 0, 0], neck: [-6, 0, 0], head: [-8, 0, 0],
    arm: [-112, 0, 42], fore: [-25, 0, 0], hand: [0, 0, 0],
    leg: [-76, 34, 0], shin: [58, 0, 0], foot: [-20, 0, 0],
  });
  const CRAWL = P({
    pos: [0, 0.113, -0.09], hips: [86, 0, 0], spine: [-4, 0, 0], chest: [-6, 0, 0], neck: [-50, 0, 0], head: [-34, 0, 0],
    arm: [-80, 0, 0], fore: [-10, 0, 0], hand: [-68, 0, 0],
    leg: [-84, 0, 0], shin: [86, 0, 0], foot: [72, 0, 0],
  });

  // ---------- runtime state ----------
  const T = newPose();            // target pose from the current state
  const shown = newPose();        // pose on screen last frame
  const off = newPose();          // inertial blend offset
  let blendT = 1, blendDur = 0.45, switched = false, firstFrame = true;
  let time = 0, st = 0;
  let yaw = 0, speed = 0, phase = 0;
  const look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, cam: 0 };
  const face = { eye: 1, mouth: 0, o: 0, tEye: 1, tMouth: 0, tO: 0, blink: 0, nextBlink: 2 };
  const sq = { s: 0, v: 0 };
  const tuftS = { ax: 0, az: 0, vx: 0, vz: 0 };
  const ik = { on: false, lift: 0.03, half: 0.065 };
  const lookTarget = new V3(0, 1.5, 3);
  const driven = !!opts.driven;      // the game owns position and heading; the baby only animates
  let drv = 0;                       // ground speed the game reports, m/s, negative when backing up
  let wander = opts.wander !== false && !driven;
  let hold = 'sit';
  let cur = null;
  let specials = [];
  let lastKind = 'special';
  const v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3();
  const q1 = new Q(), q2 = new Q();
  const IDENT = new Q();
  const m4 = new THREE.Matrix4();
  const headPrev = new V3();

  const setFace = (eye, smileOpen, o = 0) => { face.tEye = eye; face.tMouth = smileOpen; face.tO = o; };
  const bump = (v) => { sq.v -= v; };

  function toCenter() { return Math.atan2(bounds.center.x - group.position.x, bounds.center.z - group.position.z); }
  function distCenter() { return Math.hypot(group.position.x - bounds.center.x, group.position.z - bounds.center.z); }
  function steer(dt, want, rate) {
    if (distCenter() > bounds.radius * 0.93) want = toCenter();
    const d = wrap(want - yaw);
    yaw += clamp(d, -rate * dt, rate * dt);
    return d;
  }
  function camLook() {
    v1.copy(lookTarget);
    group.worldToLocal(v1);
    J.head.getWorldPosition(v2);
    group.worldToLocal(v2);
    v1.sub(v2);
    look.tYaw = clamp(Math.atan2(v1.x, v1.z) / D, -68, 68);
    look.tPitch = clamp(-Math.atan2(v1.y - 0.08, Math.hypot(v1.x, v1.z)) / D, -50, 30);
  }

  // ---------- crawl gait ----------
  const SW = 0.36;
  const LIMB = { handL: 0, kneeR: 0.92, handR: 0.5, kneeL: 0.42 };
  function limbZ(name, half) {
    const p = frac(phase + LIMB[name]);
    if (p < SW) {
      const u = p / SW;
      return { z: -half + 2 * half * smooth(u), lift: Math.sin(Math.PI * u) };
    }
    return { z: half - 2 * half * (p - SW) / (1 - SW), lift: 0 };
  }
  function crawlPose(mode, dt) {
    const pace = Math.abs(speed);
    const L = Math.max(0.15 + 0.07 * sat(pace / 1.0), pace / 5.5);   // cap the cadence at 5.5 cycles a second
    const half = Math.min(0.068, L * (1 - SW) / 2);
    ik.on = true;
    ik.half = half;
    ik.lift = mode === 'calm' ? 0.03 : 0.055;
    phase += speed * dt / L;
    const kL = limbZ('kneeL', half), kR = limbZ('kneeR', half);
    const go = sat(pace / 0.25);
    const kz = 0.55;                                   // knees travel less than hands; the shin slides
    const hL = Math.sqrt(TH * TH - Math.pow(kL.z * kz, 2));
    const hR = Math.sqrt(TH * TH - Math.pow(kR.z * kz, 2));
    const A = (mode === 'calm' ? 8 : mode === 'glee' ? 17 : 12) * go;
    const sway = -A * (kL.z - kR.z) / (2 * half);
    const roll = Math.atan((hL - hR) / (2 * LEGX)) / D * 1.2;
    copyPose(T, CRAWL);
    T.pos.y = KNEE_R + (hL + hR) / 2 + (mode === 'glee' ? 0.01 * Math.abs(Math.sin(phase * Math.PI * 2)) : 0);
    T.pos.x = -0.012 * go * Math.sin(phase * Math.PI * 2);
    qe(86 - (mode === 'glee' ? 4 : 0), sway, 0, T.rot.hips);
    add(T, 'hips', 0, roll, 0);
    add(T, 'spine', 0, -roll * 0.5, sway * 0.6);
    add(T, 'chest', 0, -roll * 0.6, sway * 0.7);
    if (mode === 'glee') {
      add(T, 'neck', -8, 0, 0);
      add(T, 'head', -6, 0, 5 * Math.sin(phase * Math.PI * 2));
    } else if (mode === 'scared') {
      add(T, 'neck', 6, 0, 0);
    }
  }
  function aim(bone, dir, hint) {
    v4.copy(dir).negate();
    v3.crossVectors(v4, hint).normalize();
    v5.crossVectors(v3, v4);
    m4.makeBasis(v3, v4, v5);
    q1.setFromRotationMatrix(m4);
    bone.parent.getWorldQuaternion(q2);
    bone.quaternion.copy(q2.invert().multiply(q1));
    bone.updateWorldMatrix(false, false);
  }
  const fwd = new V3(), down = new V3(0, -1, 0), tgt = new V3(), sPos = new V3(), pole = new V3(), elbow = new V3(), dir = new V3();
  function solveCrawl() {
    group.updateWorldMatrix(true, true);
    group.getWorldQuaternion(q1);
    fwd.set(0, 0, 1).applyQuaternion(q1);
    const gq = q1.clone();
    for (const [S, s] of [['L', 1], ['R', -1]]) {
      // leg: thigh aims at the knee on the floor, shin trails behind
      const k = limbZ('knee' + S, ik.half);
      const leg = J['leg' + S], shin = J['shin' + S];
      leg.getWorldPosition(sPos);
      tgt.set(s * 0.066, KNEE_R + k.lift * 0.014, T.pos.z - 0.03 + k.z * 0.55);
      group.localToWorld(tgt);
      dir.subVectors(tgt, sPos).normalize();
      aim(leg, dir, fwd);
      dir.set(s * 0.12, -0.1 + k.lift * 0.3, -1).normalize().applyQuaternion(gq);
      aim(shin, dir, down);
      // arm: two-bone IK to the hand on the floor
      const h = limbZ('hand' + S, ik.half);
      const arm = J['arm' + S], fore = J['fore' + S];
      arm.getWorldPosition(sPos);
      tgt.set(s * 0.09, 0.04 + h.lift * ik.lift, 0.078 + h.z);
      group.localToWorld(tgt);
      dir.subVectors(tgt, sPos);
      const dist = dir.length();
      dir.divideScalar(dist);
      const d = clamp(dist, 0.04, UA + FA - 0.002);
      const cosA = clamp((UA * UA + d * d - FA * FA) / (2 * UA * d), -1, 1);
      pole.set(s * 0.7, 0.1, -1).applyQuaternion(gq);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      elbow.copy(sPos).addScaledVector(dir, UA * cosA).addScaledVector(pole, UA * Math.sqrt(1 - cosA * cosA));
      v1.subVectors(elbow, sPos).normalize();
      aim(arm, v1, fwd);
      v1.copy(sPos).addScaledVector(dir, d).sub(elbow).normalize();
      aim(fore, v1, fwd);
    }
  }

  // ---------- states ----------
  function sitIdle(t) {
    add(T, 'spine', 1.5 * Math.sin(t * 1.9), 0, 0);
    addS(T, 'foot', 10 * Math.sin(t * 3.1), 0, 0);
    add(T, 'chest', 0, look.yaw * 0.18, 0);
    add(T, 'spine', 0, look.yaw * 0.1, 0);
  }
  const states = {
    sit: {
      label: 'Sitting, looking around',
      enter(arg = {}) {
        this.dur = arg.dur || rand(2.6, 4.2);
        this.wary = !!arg.wary;
        this.nextLook = 0.3;
        this.pat = rand(1.2, 2.5);
        if (lastFamily === 'crawl') this.bumpAt = 0.22;
      },
      update() {
        copyPose(T, SIT);
        if (this.bumpAt && st > this.bumpAt) { bump(1.6); this.bumpAt = 0; }
        if (this.wary && st < 1.5) {
          look.cam = 1;
          setFace(1.2, 0, 0.8);
        } else {
          look.cam = 0;
          setFace(1, 0);
          if (st > this.nextLook) {
            look.tYaw = rand(-60, 60);
            look.tPitch = rand(-22, 14);
            this.nextLook = st + rand(0.7, 1.7);
          }
        }
        const pt = st - this.pat;                       // pat the floor twice
        if (pt > 0 && pt < 0.9) {
          const w = Math.sin(Math.PI * pt / 0.9);
          const beat = Math.max(0, Math.sin(pt * Math.PI * 2 / 0.45));
          addS(T, 'arm', -22 * w * beat, 0, 0);
          addS(T, 'fore', 28 * w * (1 - beat), 0, 0);
          setFace(1, 0.7);
        }
        sitIdle(st);
        return st > this.dur;
      },
    },
    crawl: {
      label: 'Crawling',
      family: 'crawl',
      enter() {
        this.dur = rand(4.5, 7.5);
        this.pauseAt = rand(1.8, 3.2);
        this.seed = rand(0, 10);
        this.pick();
      },
      pick() {
        for (let i = 0; i < 12; i++) {
          const a = rand(0, Math.PI * 2), r = bounds.radius * 0.78 * Math.sqrt(Math.random());
          this.wx = bounds.center.x + Math.sin(a) * r;
          this.wz = bounds.center.z + Math.cos(a) * r;
          if (Math.hypot(this.wx - group.position.x, this.wz - group.position.z) > 1.1) break;
        }
      },
      update(dt) {
        const dx = this.wx - group.position.x, dz = this.wz - group.position.z;
        if (Math.hypot(dx, dz) < 0.25) this.pick();
        const paused = st > this.pauseAt && st < this.pauseAt + 1.1;
        const want = paused ? 0 : 0.36 * (0.8 + 0.42 * Math.sin(time * 1.3 + this.seed) + 0.2 * Math.sin(time * 3.1));
        speed += (Math.max(0.12, want) * (paused ? 0 : 1) - speed) * (1 - Math.exp(-dt * 4));
        const d = steer(dt, Math.atan2(dx, dz), 1.7 * sat(speed / 0.2));
        crawlPose('calm', dt);
        look.cam = 0;
        if (paused) {
          look.tYaw = 60 * Math.sin((st - this.pauseAt) * 5.2);
          look.tPitch = -12;
          setFace(1.1, 0, 0.7);
        } else {
          look.tYaw = clamp(d / D * 0.6, -40, 40) + 14 * Math.sin(time * 0.8 + this.seed);
          look.tPitch = 4 * Math.sin(time * 1.1);
          setFace(1, 0);
        }
        return st > this.dur;
      },
    },
    escape: {
      label: 'Gleeful escape crawl',
      family: 'crawl',
      enter() {
        this.dur = rand(5.5, 7.5);
        this.dirSign = Math.random() < 0.5 ? 1 : -1;
        this.lb = rand(1.2, 2);
        bump(1.5);
      },
      update(dt) {
        const a = Math.atan2(group.position.x - bounds.center.x, group.position.z - bounds.center.z) + this.dirSign * 1.0;
        const r = bounds.radius * 0.7;
        const wx = bounds.center.x + Math.sin(a) * r, wz = bounds.center.z + Math.cos(a) * r;
        const ramp = sat(st / 0.5);
        speed += ((0.9 + 0.15 * Math.sin(time * 2.3)) * ramp - speed) * (1 - Math.exp(-dt * 6));
        let want = Math.atan2(wx - group.position.x, wz - group.position.z);
        const tx = group.position.x - lookTarget.x, tz = group.position.z - lookTarget.z;
        if (chased && Math.hypot(tx, tz) < 1.8) want += wrap(Math.atan2(tx, tz) - want) * 0.7;
        steer(dt, want, 2.8);
        crawlPose('glee', dt);
        look.cam = 0;
        const lb = st - this.lb;                        // look back over the shoulder, laughing
        if (lb > 0 && lb < 0.9) {
          look.tYaw = -this.dirSign * 72;
          look.tPitch = -14;
          add(T, 'chest', 0, 0, this.dirSign * 14 * Math.sin(Math.PI * lb / 0.9));
          setFace(0.3, 1);
        } else {
          if (lb >= 0.9) this.lb = st + rand(1.6, 2.6);
          look.tYaw = 8 * Math.sin(time * 4);
          look.tPitch = -10;
          setFace(1, 1);
        }
        return st > this.dur;
      },
    },
    drive: {
      label: 'Crawling',
      family: 'crawl',
      enter() { this.still = 0; },
      update(dt) {
        speed += (drv - speed) * (1 - Math.exp(-dt * 14));
        const fast = Math.abs(speed) > 1.0;
        crawlPose(fast ? 'glee' : 'calm', dt);
        look.cam = 0;
        look.tYaw = 12 * Math.sin(time * 0.8);
        look.tPitch = fast ? -10 : 4 * Math.sin(time * 1.1);
        setFace(1, fast ? 1 : 0);
        this.still = Math.abs(drv) < 0.03 ? this.still + dt : 0;
        return this.still > 0.5;
      },
    },
    scoot: {
      label: 'Startled scoot',
      family: 'crawl',
      enter() {
        v1.copy(group.position).sub(lookTarget);
        this.away = Math.atan2(v1.x, v1.z) + rand(-0.5, 0.5);
        speed = 0;
      },
      update(dt) {
        const churn = st < 0.28;
        if (churn) phase += dt * 4.5;                   // limbs spin before the body goes
        const want = churn ? 0.12 : Math.max(0.3, 1.2 * Math.exp(-(st - 0.28) * 1.0));
        speed += (want - speed) * (1 - Math.exp(-dt * 10));
        steer(dt, this.away, st < 0.5 ? 11 : 2);
        crawlPose('scared', dt);
        look.cam = 0;
        look.tYaw = st > 1.2 ? 80 * Math.sign(wrap(Math.atan2(lookTarget.x - group.position.x, lookTarget.z - group.position.z) - yaw) || 1) : 0;
        look.tPitch = st > 1.2 ? -10 : 6;
        setFace(1.25, 0, 1);
        return st > 1.9;
      },
    },
    startle: {
      label: 'Startled!',
      enter() { blendDur = 0.09; bump(-2.5); tuftS.vx += 9; },
      update() {
        copyPose(T, STARTLED);
        const u = sat(st / 0.36);
        T.pos.y += 0.07 * Math.sin(Math.PI * u);
        addS(T, 'arm', 0, 0, 14 * Math.sin(st * 60) * (1 - u));
        look.cam = 1;
        setFace(1.25, 0, 1);
        face.eye = 1.25;
        face.o = 1;
        if (st > 0.36) { bump(3); if (driven) next(); else setState('scoot'); }
        return false;
      },
    },
    stand: {
      label: 'Standing up… and plop',
      enter() { this.plopped = false; this.seed = rand(0, 10); },
      update() {
        evalSeq(STAND_KEYS, st, T);
        look.cam = 0;
        look.tYaw = 0;
        look.tPitch = 0;
        if (st < 1.3) setFace(1, 0);                       // concentrating
        else if (st < 2.45) {
          setFace(1, 0);
          const w = sat((st - 1.3) / 0.3) * sat((2.45 - st) / 0.3); // bum wiggle in the bear pose
          add(T, 'hips', 0, 9 * w * Math.sin(st * 9), 0);
          T.pos.y += 0.008 * w * Math.sin(st * 9 + 1);
        } else if (st < 5.1) {
          const t = st - 3.05;
          const w = sat((st - 2.7) / 0.5), grow = 1 + 1.3 * sat(t / 2.05);
          const roll = w * grow * (4.2 * Math.sin(t * 5.2 + this.seed) + 2 * Math.sin(t * 8.3));
          const pit = w * grow * (3.2 * Math.sin(t * 3.7 + 1) + 1.4 * Math.sin(t * 7.1));
          add(T, 'hips', pit, 0, roll);
          add(T, 'legL', -pit, 0, -roll); add(T, 'legR', -pit, 0, -roll);
          add(T, 'spine', -pit * 0.5, 0, -roll * 0.7);
          add(T, 'armL', 0, 0, -roll * 1.6 + 6 * Math.sin(t * 6)); add(T, 'armR', 0, 0, -roll * 1.6 - 6 * Math.sin(t * 6));
          T.pos.x += roll * 0.0022;
          T.pos.z += pit * 0.002;
          look.cam = sat((st - 3.2) / 0.4);
          setFace(1.05, st > 3.4 ? 1 : 0);                 // so proud
        } else if (st < 5.8) {
          setFace(1.25, 0, 1);
        } else {
          if (!this.plopped) { this.plopped = true; bump(5.2); tuftS.vx -= 10; }
          if (st < 6.4) setFace(1.2, 0, 1); else setFace(0.3, 1);
          if (st > 6.5) {
            T.pos.y += 0.005 * Math.abs(Math.sin(st * 22));
            add(T, 'spine', 3 * Math.sin(st * 22), 0, 0);
          }
          sitIdle(st);
        }
        return st > 7.4;
      },
    },
    hug: {
      label: 'Arms up for a hug',
      enter() { this.dur = rand(4, 5); this.b = false; },
      update() {
        evalSeq(HUG_KEYS, st, T);
        look.cam = 1;
        if (st < 0.28) setFace(1, 0);
        else {
          if (!this.b) { this.b = true; bump(-2.2); }
          const t = st - 0.62;
          const w = sat(t / 0.3);
          const hop = Math.abs(Math.sin(t * Math.PI * 1.7));
          T.pos.y += 0.014 * w * hop;
          addS(T, 'arm', 7 * w * Math.sin(t * Math.PI * 3.4), 0, 5 * w * Math.sin(t * Math.PI * 1.7));
          const grab = 0.5 + 0.5 * Math.sin(t * Math.PI * 6);
          addS(T, 'fore', -26 * w * grab, 0, 0);
          addS(T, 'hand', -30 * w * grab, 0, 0);
          addS(T, 'leg', 5 * w * Math.sin(t * Math.PI * 3.4), 0, 0);
          setFace(1.05, 0.8 + 0.2 * hop);
          sitIdle(st);
        }
        return st > this.dur;
      },
    },
    giggle: {
      label: 'Clapping and giggling',
      enter() { this.claps = 0; },
      update() {
        const g = smooth(sat((st - 1.9) / 0.35)) * (1 - smooth(sat((st - 4.2) / 0.5)));
        const c = smooth(sat(st / 0.3)) * (1 - smooth(sat((st - 1.9) / 0.35)));
        lerpPose(T, SIT, CLAP, c);
        if (g > 0) lerpPose(T, T, GIGGLE, g);
        look.cam = 0.6;
        if (c > 0.01) {                                    // clap: snap shut, hold, spring open
          const cyc = frac(st * 2.9);
          const shut = cyc < 0.22 ? (cyc / 0.22) ** 2 : cyc < 0.36 ? 1 : 1 - smooth((cyc - 0.36) / 0.64);
          addS(T, 'arm', 0, 0, -30 * shut * c);
          add(T, 'foreL', 0, -34 * shut * c, 0); add(T, 'foreR', 0, 34 * shut * c, 0);
          const n = Math.floor(st * 2.9 + 0.78);
          if (n > this.claps) { this.claps = n; bump(1.3); }
          add(T, 'head', 5 * shut * c, 0, 0);
          setFace(1.05, 0.8);
        }
        if (g > 0.01) {                                    // giggle: rock back, shake, kick
          const t = st - 1.9;
          const sh = Math.sin(t * 48);
          add(T, 'spine', 3.2 * g * sh, 0, 0);
          add(T, 'head', -2.5 * g * sh, 0, 5 * g * Math.sin(t * 5));
          T.pos.y += 0.005 * g * Math.abs(sh);
          const kick = Math.sin(t * Math.PI * 5);
          add(T, 'legL', -24 * g * Math.max(0, kick), 0, 0); add(T, 'legR', -24 * g * Math.max(0, -kick), 0, 0);
          add(T, 'shinL', -26 * g * Math.max(0, kick), 0, 0); add(T, 'shinR', -26 * g * Math.max(0, -kick), 0, 0);
          addS(T, 'arm', 9 * g * Math.sin(t * 24), 0, 0);
          setFace(0.2, 1);
        }
        if (st > 4.2) setFace(1, 0.6);
        sitIdle(st);
        return st > 4.9;
      },
    },
  };
  for (const k in states) states[k].name = k;
  let lastFamily = 'sit';
  let chased = false;

  function setState(name, arg) {
    if (cur) lastFamily = cur.family || 'sit';
    cur = states[name] || states.sit;
    st = 0;
    blendDur = 0.45;
    switched = true;
    if (!cur.family) speed = 0;
    cur.enter(arg);
    if (opts.onState) opts.onState(cur.name, cur.label);
  }
  function next() {
    if (driven) return setState(Math.abs(drv) > 0.05 ? 'drive' : 'sit', { dur: Infinity });
    const was = cur.name;
    if (was === 'scoot') return setState('sit', { wary: true, dur: wander ? 2.4 : 1.8 });
    if (!wander) {
      const oneShot = hold === 'stand' || hold === 'giggle' || hold === 'startle';
      if (oneShot && was !== 'sit') return setState('sit', { dur: 1.6 });
      return setState(hold);
    }
    if (was === 'crawl') { lastKind = 'crawl'; return setState('sit'); }
    if (was === 'sit' && lastKind === 'crawl') {
      lastKind = 'special';
      if (!specials.length) specials = ['stand', 'escape', 'hug', 'startle', 'giggle'].sort(() => Math.random() - 0.5);
      return setState(specials.pop());
    }
    lastKind = 'crawl';
    setState('crawl');
  }

  // An eye that has turned past the head's edge, as the viewer sees it, is hidden, not shown as a sliver.
  let viewer = null;
  function cull() {
    if (viewer) head.getWorldQuaternion(q1);
    for (const e of eyes) {
      let seen = true;
      if (viewer) {
        head.localToWorld(v1.copy(e.c));
        v2.subVectors(viewer, v1).normalize();
        seen = v3.copy(e.n).applyQuaternion(q1).dot(v2) > 0.34;
      }
      e.eye.visible = !e.shut && seen;
      e.arc.visible = !!e.shut && seen;
    }
  }

  // ---------- per-frame ----------
  function update(dtRaw) {
    const dt = Math.min(dtRaw, 0.05);
    if (dt <= 0) { cull(); return; }
    time += dt;
    st += dt;
    body.scale.set(1, 1, 1);
    ik.on = false;
    if (!cur) setState(driven ? 'sit' : opts.start || 'crawl', driven ? { dur: Infinity } : undefined);
    if (driven && cur.name !== 'drive' && cur.name !== 'startle' && Math.abs(drv) > 0.05) setState('drive');
    const done = cur.update(dt);
    if (!driven) {
      if (cur.family) {
        group.position.x += Math.sin(yaw) * speed * dt;
        group.position.z += Math.cos(yaw) * speed * dt;
      }
      group.rotation.y = yaw;
    }

    // head look, eyes lead the head
    if (look.cam > 0) {
      const ty = look.tYaw, tp = look.tPitch;
      camLook();
      look.tYaw = ty + (look.tYaw - ty) * look.cam;
      look.tPitch = tp + (look.tPitch - tp) * look.cam;
    }
    const lk = 1 - Math.exp(-dt * 7);
    look.yaw += (look.tYaw - look.yaw) * lk;
    look.pitch += (look.tPitch - look.pitch) * lk;
    add(T, 'neck', look.pitch * 0.4, look.yaw * 0.45, 0);
    add(T, 'head', look.pitch * 0.6, look.yaw * 0.55, -look.yaw * 0.08);
    // the big head lags behind the body
    add(T, 'neck', clamp(tuftS.ax, -1, 1) * 9, 0, clamp(tuftS.az, -1, 1) * 9);

    for (const n of NAMES) J[n].quaternion.copy(T.rot[n]);
    J.hips.position.copy(T.pos);
    if (ik.on) solveCrawl();

    // inertial blend from the pose that was on screen
    if (firstFrame) { firstFrame = false; switched = false; blendT = blendDur; }
    if (switched) {
      switched = false;
      blendT = 0;
      for (const n of NAMES) off.rot[n].copy(shown.rot[n]).multiply(q1.copy(J[n].quaternion).invert());
      off.pos.copy(shown.pos).sub(J.hips.position);
    }
    blendT += dt;
    const w = 1 - smooth(sat(blendT / blendDur));
    if (w > 0) {
      for (const n of NAMES) J[n].quaternion.premultiply(q1.slerpQuaternions(IDENT, off.rot[n], w));
      J.hips.position.addScaledVector(off.pos, w);
    }
    for (const n of NAMES) shown.rot[n].copy(J[n].quaternion);
    shown.pos.copy(J.hips.position);

    // squash and stretch
    sq.v += (-190 * sq.s - 13 * sq.v) * dt;
    sq.s += sq.v * dt;
    sq.s = clamp(sq.s, -0.3, 0.3);
    body.scale.set(1 - sq.s * 0.55, 1 + sq.s, 1 - sq.s * 0.55);

    // face
    const fk = 1 - Math.exp(-dt * 16);
    face.eye += (face.tEye - face.eye) * fk;
    face.mouth += (face.tMouth - face.mouth) * fk;
    face.o += (face.tO - face.o) * fk;
    face.nextBlink -= dt;
    if (face.nextBlink < 0) { face.blink = 0.13; face.nextBlink = rand(1.8, 4.5); }
    face.blink = Math.max(0, face.blink - dt);
    const shut = face.eye < 0.6 || (face.blink > 0 && face.tO < 0.5);   // laughing or blinking: arcs; no blink in a fright
    const open = clamp(face.eye, 0.9, 1.25);
    for (const e of eyes) {
      e.eye.scale.set(1 + (open - 1) * 0.6, open, 1);
      e.shut = shut;
    }
    cull();
    const mo = face.mouth, oo = face.o;
    mouth.visible = mo > 0.15 && oo < 0.5;
    mouth.scale.set(0.75 + 0.25 * mo, 0.25 + 0.6 * mo, 0.22);
    ooh.visible = oo >= 0.5;
    ooh.scale.set(0.8 + 0.3 * oo, 0.85 + 0.3 * oo, 1);
    smile.visible = !mouth.visible && !ooh.visible;

    // hair tuft follows through
    J.head.getWorldPosition(v1);
    v2.subVectors(v1, headPrev).divideScalar(dt);
    headPrev.copy(v1);
    J.head.getWorldQuaternion(q1);
    v2.applyQuaternion(q1.invert());
    if (v2.lengthSq() < 400) {
      const tx = clamp(-v2.z * 0.5 + v2.y * 0.25, -0.9, 0.9), tz = clamp(v2.x * 0.5, -0.9, 0.9);
      tuftS.vx += (130 * (tx - tuftS.ax) - 9 * tuftS.vx) * dt;
      tuftS.vz += (130 * (tz - tuftS.az) - 9 * tuftS.vz) * dt;
      tuftS.ax = clamp(tuftS.ax + tuftS.vx * dt, -1.2, 1.2);
      tuftS.az = clamp(tuftS.az + tuftS.vz * dt, -1.2, 1.2);
    }
    tuftJ.rotation.x = tuftS.ax * 0.9;
    tuftJ.rotation.z = tuftS.az * 0.9;

    if (done) next();
  }

  return {
    group,
    joints: J,
    lookTarget,
    bounds,
    update,
    play(name) {
      if (!states[name] || name === 'scoot' || name === 'drive') return;
      if (driven && states[name].family) return;
      hold = name;
      if (wander) lastKind = 'special';
      setState(name);
    },
    setChased(on) { chased = !!on; },
    setSpeed(v) { drv = v; },
    walk(v, dt) { drv = v; update(dt); },
    setViewer(v) { viewer = v; },
    setWander(on) { wander = !!on && !driven; if (wander && cur) lastKind = 'special'; },
    get wander() { return wander; },
    get state() { return cur ? cur.name : ''; },
    get speed() { return speed; },
    clips: CLIPS,
  };
}
