// The showroom: architecture, light, furniture and the things that move.
// Units are metres, y is up. The hall spans x -14..14 and z -8.5..8.5.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const HALL = { x: 14, z: 8.5, h: 4.2 };

const MODELS = [
  'GlamVelvetSofa', 'SheenChair', 'sofa_02', 'mid_century_lounge_chair', 'modern_arm_chair_01', 'steel_frame_shelves_03',
  'round_wooden_table_01', 'modern_wooden_cabinet', 'drawer_cabinet', 'pachira_aquatica_01', 'ArmChair_01', 'GreenChair_01',
  'Ottoman_01', 'modern_coffee_table_02', 'coffee_table_round_01', 'side_table_01', 'side_table_tall_01', 'dining_chair_02',
  'wooden_display_shelves_01', 'potted_plant_01', 'potted_plant_02', 'calathea_orbifolia_01', 'anthurium_botany_01',
  'throw_pillows_01', 'hanging_picture_frame_01', 'hanging_picture_frame_02', 'fancy_picture_frame_01', 'modern_ceiling_lamp_01',
  'hanging_industrial_lamp', 'ceiling_fan', 'painted_wooden_cabinet',
  'book_encyclopedia_set_01', 'wicker_basket_01', 'wicker_basket_02', 'tea_set_01', 'desk_lamp_arm_01', 'marble_bust_01',
  'rubber_duck_toy', 'wall_clock', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'potted_plant_04',
  'wooden_bowl_01', 'brass_vase_03', 'planter_pot_clay', 'standing_picture_frame_01', 'standing_picture_frame_02',
  'carved_wooden_elephant',
];
const TEXTURES = {
  laminate_floor_02: ['diff', 'nor', 'arm'], herringbone_parquet: ['diff', 'nor', 'arm'], oak_veneer_01: ['diff', 'arm'],
  white_plaster_02: ['nor'], wool_boucle: ['diff', 'nor'], fabric_pattern_07: ['diff', 'nor'],
};

export async function buildStore(renderer, onProgress) {
  const scene = new THREE.Scene();
  const animated = [];     // functions (t, dt) run every frame
  const obstacles = [];    // { minX, maxX, minZ, maxZ } footprints for walking
  const lib = new Map();
  const tex = new Map();

  // ---------- loading ----------
  const texJobs = Object.entries(TEXTURES).flatMap(([id, maps]) => maps.map((k) => [id, k]));
  const total = MODELS.length + texJobs.length + 1;
  let done = 0;
  const tick = () => onProgress(++done / total);
  // GLTFLoader reads a model's own textures with fetch() on a blob: address when createImageBitmap exists,
  // and a page with a strict connect-src refuses that. Without it the loader uses <img>, which is allowed.
  const bitmap = self.createImageBitmap;
  self.createImageBitmap = undefined;
  const gltf = new GLTFLoader();
  const tl = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  try {
    await Promise.all([
      ...MODELS.map(async (id) => {
        const g = await gltf.loadAsync(`models/${id}.glb`);
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = o.receiveShadow = true;
          const m = o.material;
          if (m.map) m.map.anisotropy = 4;
          if (m.transparent || m.alphaTest > 0) { m.transparent = false; m.alphaTest = Math.max(m.alphaTest, 0.4); m.side = THREE.DoubleSide; }
        });
        lib.set(id, g.scene);
        tick();
      }),
      ...texJobs.map(async ([id, kind]) => {
        const t = await tl.loadAsync(`tex/${id}_${kind}.webp`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = maxAniso;
        if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
        tex.set(`${id}_${kind}`, t);
        tick();
      }),
      new RGBELoader().loadAsync('env/photo_studio_loft_hall_1k.hdr').then((hdr) => {
        const pm = new THREE.PMREMGenerator(renderer);
        scene.environment = pm.fromEquirectangular(hdr).texture;
        hdr.dispose(); pm.dispose(); tick();
      }),
    ]);
  } finally { self.createImageBitmap = bitmap; }
  scene.environmentIntensity = 0.42;
  scene.background = new THREE.Color(0x1a1612);

  // ---------- helpers ----------
  const surface = (id, repX, repY, opts = {}) => {
    const mk = (k) => { const s = tex.get(`${id}_${k}`); if (!s) return null; const t = s.clone(); t.repeat.set(repX, repY); t.needsUpdate = true; return t; };
    const arm = mk('arm');
    const p = { map: mk('diff'), normalMap: mk('nor'), metalness: 0, ...opts };
    if (arm) Object.assign(p, { roughnessMap: arm, aoMap: arm });
    return new THREE.MeshStandardMaterial(p);
  };
  const box = (w, h, d, mat, x, y, z, { cast = true, solid = false } = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = cast; m.receiveShadow = true;
    scene.add(m);
    if (solid) obstacles.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return m;
  };
  // A copy of a model (or of some of its named parts) standing on its own bottom centre.
  const make = (id, { parts = null, raw = false } = {}) => {
    const src = lib.get(id);
    const inner = new THREE.Group();
    if (parts) for (const n of parts) { const o = src.getObjectByName(n); if (o) inner.add(o.clone()); else console.warn('missing part', id, n); }
    else inner.add(src.clone());
    const g = new THREE.Group();
    g.add(inner);
    if (!raw) {
      const b = new THREE.Box3().setFromObject(inner);
      inner.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    }
    return g;
  };
  const put = (id, x, y, z, ry = 0, { s = 1, parts = null, raw = false, solid = false } = {}) => {
    const g = make(id, { parts, raw });
    g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
    scene.add(g);
    if (solid) {
      g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g);
      obstacles.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z });
    }
    return g;
  };
  const paint = (hex, rough = 0.92) => {
    const n = tex.get('white_plaster_02_nor').clone(); n.repeat.set(3, 2); n.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35) });
  };
  const DEG = Math.PI / 180;
  // Pictures hung on a wall: side is the direction the wall faces ('+x', '-x', '+z').
  const hang = (id, x, y, z, side, s = 1) => put(id, x, y, z, { '+z': 0, '+x': 90 * DEG, '-x': -90 * DEG, '-z': Math.PI }[side], { raw: true, s });

  // ---------- architecture ----------
  const { x: HX, z: HZ, h: H } = HALL;
  const wood = surface('laminate_floor_02', 11, 7, { roughness: 0.72, color: 0xf2e2cc, envMapIntensity: 0.3 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), wood);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const wallMat = paint(0xe4d8c4);
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xede5d8, roughness: 0.95 });
  const oak = surface('oak_veneer_01', 1, 3, { roughness: 0.7 });
  const oakLong = surface('oak_veneer_01', 1, 8, { roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x25221f, roughness: 0.6, metalness: 0.4 });

  box(HX * 2 + 1, 0.3, HZ * 2 + 1, ceilMat, 0, H, 0);                       // ceiling slab
  box(HX * 2, H, 0.3, wallMat, 0, 0, -HZ - 0.15);                          // north
  box(HX * 2, H, 0.3, paint(0xe6d7c0), 0, 0, HZ + 0.15);                   // south
  box(0.3, H, HZ * 2, surface('oak_veneer_01', 10, 3, { roughness: 0.75, color: 0xcfa678 }), HX + 0.15, 0, 0); // east, oak feature wall
  for (let x = -12; x <= 12; x += 4) box(0.18, 0.28, HZ * 2, oakLong, x, H - 0.28, 0, { cast: false }); // ceiling beams
  box(HX * 2, 0.1, 0.03, oakLong, 0, 0, HZ - 0.015, { cast: false });       // skirting, south
  box(0.03, 0.1, HZ * 2, oakLong, -HX + 0.015, 0, 0, { cast: false });      // skirting, west

  // West wall: five tall windows between piers, late sun behind them.
  const WIN = { w: 2.5, sill: 0.35, top: 3.6, n: 5 };
  const pitch = (HZ * 2) / WIN.n;
  box(0.3, WIN.sill, HZ * 2, wallMat, -HX - 0.15, 0, 0);
  box(0.3, H - WIN.top, HZ * 2, wallMat, -HX - 0.15, WIN.top, 0);
  for (let i = 0; i <= WIN.n; i++) box(0.3, WIN.top - WIN.sill, pitch - WIN.w, wallMat, -HX - 0.15, WIN.sill, -HZ + i * pitch);
  const glassZ = [];
  for (let i = 0; i < WIN.n; i++) {
    const z = -HZ + (i + 0.5) * pitch;
    glassZ.push(z);
    box(0.06, WIN.top - WIN.sill, 0.06, dark, -HX - 0.1, WIN.sill, z);                 // mullion
    box(0.06, 0.06, WIN.w, dark, -HX - 0.1, (WIN.sill + WIN.top) / 2 + 0.5, z);        // transom
    box(0.5, 0.05, WIN.w, oak, -HX + 0.1, WIN.sill, z, { cast: false });               // oak sill
  }
  // Evening sky behind the glass.
  {
    const c = document.createElement('canvas'); c.width = 8; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#9fc4e8'); gr.addColorStop(0.45, '#ffe2b0'); gr.addColorStop(0.62, '#ffc27a'); gr.addColorStop(0.66, '#6f7a55'); gr.addColorStop(1, '#3d4a33');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(HZ * 2 + 30, 14), new THREE.MeshBasicMaterial({ map: t }));
    sky.material.color.setScalar(2.2);
    sky.position.set(-HX - 6, 4.2, 0); sky.rotation.y = Math.PI / 2; scene.add(sky);
  }

  // ---------- light ----------
  const sunDir = new THREE.Vector3(1, -0.4, 0.14).normalize();
  const sun = new THREE.DirectionalLight(0xffdcb0, 5.5);
  sun.position.copy(sunDir).multiplyScalar(-40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 8, bottom: -8, near: 8, far: 60 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x6b5440, 0.35));

  // Soft shafts of light leaning in from each window, and dust drifting in them.
  {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(255,214,150,0.9)'); gr.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const shaftMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const len = 8.5;
    for (const z of glassZ) for (const dz of [-0.8, -0.27, 0.27, 0.8]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, WIN.top - WIN.sill), shaftMat);
      const mid = (WIN.sill + WIN.top) / 2;
      p.position.set(-HX + (sunDir.x * len) / 2, mid + (sunDir.y * len) / 2, z + dz + (sunDir.z * len) / 2);
      p.rotation.y = -Math.atan2(sunDir.z, sunDir.x);
      p.rotation.z = Math.atan2(sunDir.y, Math.hypot(sunDir.x, sunDir.z));
      scene.add(p);
    }
    const N = 500, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = -HX + Math.random() * 9; pos[i * 3 + 1] = 0.2 + Math.random() * 3; pos[i * 3 + 2] = -HZ + Math.random() * HZ * 2; seed[i] = Math.random() * 100; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.008, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);
    animated.push((t, dt) => {
      const a = geo.attributes.position;
      for (let i = 0; i < N; i++) {
        a.array[i * 3] += Math.sin(t * 0.3 + seed[i]) * 0.02 * dt + 0.015 * dt;
        a.array[i * 3 + 1] += Math.cos(t * 0.4 + seed[i] * 2) * 0.03 * dt;
        if (a.array[i * 3] > -HX + 9) a.array[i * 3] = -HX;
      }
      a.needsUpdate = true;
    });
  }

  const warmLight = (x, y, z, power = 14, dist = 9) => {
    const l = new THREE.PointLight(0xffb866, power, dist, 1.8);
    l.position.set(x, y, z); scene.add(l); return l;
  };
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc37a).multiplyScalar(4) });
  const bulb = (x, y, z, r = 0.05) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), glow); m.position.set(x, y, z); scene.add(m); return m; };
  const rug = (x, z, w, d, hex, pattern = 'wool_boucle', y = 0) => {
    // plain rugs keep the wool's weave and take a flat colour; a named pattern keeps its print
    const m = surface(pattern, w / 1.2, d / 1.2, { color: hex, roughness: 1, ...(pattern === 'wool_boucle' ? { map: null } : {}) });
    box(w, 0.018, d, m, x, y, z, { cast: false });
  };

  // ---------- room sets along the north wall ----------
  const ROOM = { w: 6.6, d: 4.6, h: 3.0 };
  const roomFront = -HZ + ROOM.d;
  const back = -HZ + 0.1;
  const rooms = [
    { x: -8.2, wall: 0x7d8f78 },   // sage
    { x: -1.0, wall: 0xc98f6f },   // clay
    { x: 6.2, wall: 0x3f5266 },    // ink blue
  ];
  for (const r of rooms) {
    box(ROOM.w, 0.04, ROOM.d, surface('herringbone_parquet', ROOM.w / 1.6, ROOM.d / 1.6, { roughness: 0.6 }), r.x, 0, -HZ + ROOM.d / 2, { cast: false });
    box(ROOM.w, ROOM.h, 0.1, paint(r.wall), r.x, 0, -HZ + 0.05);
    box(ROOM.w + 0.3, 0.12, 0.3, oakLong, r.x, ROOM.h, -HZ + 0.1, { cast: false });
  }
  const PART = [-11.6, -4.6, 2.6, 9.8];
  const partPaint = [0xd8c9b0, 0xd2bfa3, 0xd2bfa3, 0xd8c9b0];
  PART.forEach((x, i) => {
    box(0.14, ROOM.h, ROOM.d, paint(partPaint[i]), x, 0, -HZ + ROOM.d / 2, { solid: true });
    box(0.22, ROOM.h + 0.06, 0.22, oak, x, 0, roomFront + 0.02);                       // oak post at the front edge
    box(0.2, 0.06, ROOM.d, oakLong, x, ROOM.h, -HZ + ROOM.d / 2, { cast: false });     // oak cap
  });
  // a tall plant or a lamp table at each partition front, so no partition ends bare
  put('potted_plant_01', -11.6, 0, roomFront + 0.55, 0.4, { s: 1.35, solid: true });
  put('side_table_tall_01', -4.6, 0, roomFront + 0.5, 0, { solid: true });
  put('ceramic_vase_01', -4.6, 0.76, roomFront + 0.5, 0, { s: 1.1 });
  put('potted_plant_02', 2.6, 0, roomFront + 0.55, 1, { s: 1.3, solid: true });
  put('potted_plant_01', 9.8, 0, roomFront + 0.55, 2.2, { s: 1.2, solid: true });

  // Room 1, sage living room
  {
    const cx = -8.2;
    rug(cx, back + 2.3, 4.0, 2.8, 0xe8dcc6, 'wool_boucle', 0.04);
    put('GlamVelvetSofa', cx - 0.2, 0.04, back + 0.85, 0, { solid: true });
    put('throw_pillows_01', cx - 0.9, 0.5, back + 0.75, 0.1, { s: 0.8 });
    put('modern_coffee_table_02', cx - 0.2, 0.058, back + 2.35, 0, { s: 0.8, solid: true });
    put('wooden_bowl_01', cx - 0.05, 0.36, back + 2.3, 0);
    put('ceramic_vase_02', cx - 0.5, 0.36, back + 2.55, 0);
    put('mid_century_lounge_chair', cx + 2.1, 0.04, back + 2.3, -75 * DEG, { solid: true });
    put('side_table_01', cx + 1.75, 0.04, back + 0.7, 0, { solid: true });
    put('desk_lamp_arm_01', cx + 1.75, 0.59, back + 0.7, -0.6);
    put('potted_plant_02', cx - 2.7, 0.04, back + 0.7, 0.6, { s: 1.25, solid: true });
    put('wicker_basket_02', cx - 2.5, 0.04, back + 2.6, 0.4, { s: 1.7 });
    hang('hanging_picture_frame_01', cx - 0.95, 1.85, back + 0.01, '+z', 1.25);
    hang('hanging_picture_frame_02', cx + 0.25, 2.0, back + 0.01, '+z', 1.25);
    hang('fancy_picture_frame_01', cx + 0.25, 1.4, back + 0.01, '+z', 1.0);
    hang('hanging_picture_frame_01', -11.6 + 0.08, 1.7, back + 2.6, '+x', 1.3);
    hang('hanging_picture_frame_02', -4.6 - 0.08, 1.7, back + 2.2, '-x', 1.4);
    put('modern_ceiling_lamp_01', cx - 0.2, ROOM.h - 0.2 - 0.95, back + 2.3, 0);
    warmLight(cx - 0.2, 2.0, back + 2.3, 16);
    warmLight(cx + 1.75, 1.3, back + 0.85, 5, 4);
  }
  // Room 2, clay sitting room
  {
    const cx = -1.0;
    rug(cx, back + 2.4, 3.4, 3.0, 0xb5754f, 'fabric_pattern_07', 0.04);
    put('sofa_02', cx - 0.2, 0.04, back + 0.9, 0, { s: 1.15, solid: true });
    put('throw_pillows_01', cx + 0.35, 0.52, back + 0.85, -0.1, { s: 0.75 });
    put('ArmChair_01', cx + 2.0, 0.058, back + 2.3, -65 * DEG, { solid: true });
    put('GreenChair_01', cx - 2.1, 0.058, back + 2.5, 70 * DEG, { solid: true });
    put('coffee_table_round_01', cx - 0.1, 0.058, back + 2.5, 0, { s: 0.8, solid: true });
    put('tea_set_01', cx - 0.1, 0.45, back + 2.5, 0.5, { s: 0.9 });
    put('side_table_tall_01', cx + 2.55, 0.04, back + 0.7, 0, { solid: true });
    put('potted_plant_02', cx + 2.55, 0.8, back + 0.7, 0, { s: 0.75 });
    put('painted_wooden_cabinet', cx - 2.45, 0.04, back + 0.5, 0, { solid: true });
    put('ceramic_vase_04', cx - 2.7, 1.22, back + 0.5, 0);
    put('ceramic_vase_03', cx - 2.3, 1.22, back + 0.45, 0);
    hang('hanging_picture_frame_02', cx - 0.2, 1.85, back + 0.01, '+z', 1.7);
    hang('wall_clock', cx + 1.9, 2.05, back + 0.01, '+z', 1.4);
    hang('fancy_picture_frame_01', -4.6 + 0.08, 1.7, back + 2.6, '+x', 1.5);
    hang('hanging_picture_frame_01', 2.6 - 0.08, 1.75, back + 2.4, '-x', 1.3);
    put('modern_ceiling_lamp_01', cx, ROOM.h - 0.2 - 0.95, back + 2.5, 0);
    warmLight(cx, 2.0, back + 2.5, 16);
  }
  // Room 3, ink-blue dining room
  {
    const cx = 6.2;
    rug(cx, back + 2.5, 3.6, 3.2, 0xd8c7a8, 'wool_boucle', 0.04);
    put('round_wooden_table_01', cx, 0.058, back + 2.5, 0, { s: 0.78, solid: true });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      put('dining_chair_02', cx + Math.sin(a) * 0.98, 0.058, back + 2.5 + Math.cos(a) * 0.98, a + Math.PI, { solid: true });
    }
    put('ceramic_vase_04', cx, 0.85, back + 2.5, 0, { s: 1.1 });
    put('drawer_cabinet', cx - 2.5, 0.04, back + 0.4, 0, { solid: true });
    put('modern_wooden_cabinet', cx + 1.2, 0.04, back + 0.42, 0, { solid: true });
    put('marble_bust_01', cx + 0.5, 0.72, back + 0.42, 0.3, { s: 0.9 });
    put('ceramic_vase_03', cx + 1.7, 0.72, back + 0.42, 0);
    put('brass_vase_03', cx + 1.95, 0.72, back + 0.47, 0, { s: 1.4 });
    put('book_encyclopedia_set_01', cx + 0.95, 0.72, back + 0.42, 0, { s: 0.9 });
    hang('fancy_picture_frame_01', cx + 1.2, 1.75, back + 0.01, '+z', 2.0);
    hang('hanging_picture_frame_01', 2.6 + 0.08, 1.75, back + 2.4, '+x', 1.3);
    hang('hanging_picture_frame_02', 9.8 - 0.08, 1.75, back + 2.4, '-x', 1.5);
    put('hanging_industrial_lamp', cx, ROOM.h + 0.5, back + 2.5, 0, { raw: true });
    warmLight(cx, 1.75, back + 2.5, 18);
    bulb(cx, 1.72, back + 2.5, 0.045);
  }

  // ---------- atrium: planter island under a glowing oculus ----------
  const ATR = { x: 0, z: 1.0, r: 1.7 };
  {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(ATR.r, ATR.r, 0.45, 64), surface('oak_veneer_01', 8, 0.5, { roughness: 0.65 }));
    ring.position.set(ATR.x, 0.225, ATR.z); ring.castShadow = ring.receiveShadow = true; scene.add(ring);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(ATR.r - 0.35, ATR.r - 0.35, 0.5, 48), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }));
    soil.position.set(ATR.x, 0.25, ATR.z); soil.receiveShadow = true; scene.add(soil);
    obstacles.push({ minX: ATR.x - ATR.r, maxX: ATR.x + ATR.r, minZ: ATR.z - ATR.r, maxZ: ATR.z + ATR.r });
    const P = (s) => ['pachira_aquatica_01_bark_' + s, 'pachira_aquatica_01_leaves_' + s];
    const trees = [
      put('pachira_aquatica_01', ATR.x, 0.5, ATR.z, 0.4, { parts: P('d'), s: 1.7 }),
      put('pachira_aquatica_01', ATR.x - 0.75, 0.5, ATR.z + 0.35, 2.1, { parts: P('c'), s: 1.3 }),
      put('pachira_aquatica_01', ATR.x + 0.7, 0.5, ATR.z - 0.4, 4.0, { parts: P('a'), s: 1.3 }),
      put('pachira_aquatica_01', ATR.x + 0.3, 0.5, ATR.z + 0.8, 1.0, { parts: P('b'), s: 1.2 }),
    ];
    animated.push((t) => trees.forEach((g, i) => { g.rotation.z = Math.sin(t * 0.6 + i * 1.7) * 0.008; g.rotation.x = Math.cos(t * 0.45 + i) * 0.006; }));
    const cal = ['a', 'b', 'c'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = 0.95 + (i % 2) * 0.2;
      if (i % 3 === 0) put('anthurium_botany_01', ATR.x + Math.cos(a) * r, 0.5, ATR.z + Math.sin(a) * r, a, { parts: ['anthurium_botany_01_' + cal[(i / 3) | 0]], s: 0.9 });
      else put('calathea_orbifolia_01', ATR.x + Math.cos(a) * r, 0.5, ATR.z + Math.sin(a) * r, a * 2, { parts: ['calathea_orbifolia_01_' + cal[i % 3]] });
    }
    // Oculus: a ring of oak around a disc of daylight, with a real light under it.
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d8).multiplyScalar(1.7) }));
    disc.rotation.x = Math.PI / 2; disc.position.set(ATR.x, H - 0.01, ATR.z); scene.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 12, 72), oak);
    rim.rotation.x = Math.PI / 2; rim.position.set(ATR.x, H - 0.05, ATR.z); scene.add(rim);
    const sky = new THREE.SpotLight(0xfff0dc, 34, 12, 0.5, 0.8, 1.6);
    sky.position.set(ATR.x, H - 0.1, ATR.z); sky.target.position.set(ATR.x, 0, ATR.z);
    sky.castShadow = true; sky.shadow.mapSize.set(1024, 1024); sky.shadow.bias = -0.0005; sky.shadow.radius = 6;
    scene.add(sky, sky.target);
  }

  // ---------- balloons ----------
  const balloon = (x, z, hex, height, anchorY = 0, phase = 0) => {
    const g = new THREE.Group(); g.position.set(x, anchorY, z); scene.add(g);
    const mat = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 24), mat);
    b.scale.set(1, 1.22, 1); b.position.y = height; b.castShadow = true; g.add(b);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 10), mat); knot.position.y = height - 0.22; g.add(knot);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, height - 0.22, 4), new THREE.MeshBasicMaterial({ color: 0xf2ead8 }));
    str.position.y = (height - 0.22) / 2; g.add(str);
    animated.push((t) => { g.rotation.z = Math.sin(t * 0.7 + phase) * 0.05 + Math.sin(t * 1.9 + phase * 2) * 0.012; g.rotation.x = Math.cos(t * 0.55 + phase) * 0.04; });
    return g;
  };
  [0xe2574c, 0xf0b33c, 0x4f9aa8, 0xf3ead8, 0xd9825b].forEach((c, i) => balloon(ATR.x + 1.72 + (i % 2) * 0.05, ATR.z + 0.25 - i * 0.06, c, 1.7 + i * 0.16, 0.45, i * 1.3));

  // ---------- two furniture islands beside the atrium ----------
  {
    // west, in the window light: a garden corner
    const cx = -7.4, cz = 0.9;
    rug(cx, cz, 3.6, 2.8, 0xa9b08f);
    put('coffee_table_round_01', cx, 0.018, cz, 0, { s: 0.7, solid: true });
    put('modern_arm_chair_01', cx - 1.2, 0.018, cz + 0.1, 95 * DEG, { solid: true });
    put('modern_arm_chair_01', cx + 1.2, 0.018, cz - 0.1, -100 * DEG, { solid: true });
    put('tea_set_01', cx, 0.36, cz, 0.2, { s: 0.7 });
    put('potted_plant_01', cx - 1.5, 0, cz + 1.15, 1, { s: 1.5, solid: true });
    put('potted_plant_02', cx + 1.55, 0, cz + 1.1, 2, { s: 1.1, solid: true });
    put('wicker_basket_01', cx + 0.9, 0.018, cz + 0.9, 0.3, { s: 1.5 });
    put('rubber_duck_toy', cx - 0.6, 0.018, cz + 0.95, 2.4, { s: 0.55 });
    put('planter_pot_clay', cx - 1.0, 0.018, cz - 1.05, 0, { s: 1.4 });
    put('potted_plant_04', cx - 1.0, 0.33, cz - 1.05, 0, { s: 1.6 });
  }
  {
    // east: a reading corner
    const cx = 6.4, cz = 1.0;
    rug(cx, cz, 3.6, 2.8, 0x6c7f86);
    put('SheenChair', cx - 0.95, 0.018, cz - 0.1, 80 * DEG, { s: 1.15, solid: true });
    put('SheenChair', cx + 0.95, 0.018, cz + 0.15, -95 * DEG, { s: 1.15, solid: true });
    put('Ottoman_01', cx, 0.018, cz + 0.05, 0.2, { s: 0.8, solid: true });
    put('book_encyclopedia_set_01', cx - 0.1, 0.51, cz + 0.05, 0.9, { s: 0.8 });
    put('side_table_01', cx + 0.1, 0.018, cz - 1.05, 0, { solid: true });
    put('desk_lamp_arm_01', cx + 0.1, 0.57, cz - 1.05, 2.4);
    put('wooden_display_shelves_01', cx - 1.75, 0, cz - 0.75, 0, { solid: true });
    put('potted_plant_02', cx - 1.5, 0, cz + 1.05, 0.5, { s: 1.2, solid: true });
    put('wicker_basket_02', cx + 1.4, 0.018, cz + 1.05, 1.1, { s: 1.6 });
    put('rubber_duck_toy', cx + 0.5, 0.018, cz + 1.0, -0.6, { s: 0.55 });
    warmLight(cx + 0.1, 1.2, cz - 0.9, 6, 5);
  }

  // ---------- shelves ----------
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const STOCK = [
    ['ceramic_vase_01'], ['ceramic_vase_02'], ['ceramic_vase_03'], ['ceramic_vase_04'], ['wicker_basket_01', 1.3], ['wicker_basket_02', 1.3],
    ['wooden_bowl_01'], ['potted_plant_04', 1.3], ['brass_vase_03', 1.5], ['rubber_duck_toy', 0.6], ['planter_pot_clay'], ['standing_picture_frame_01'],
    ['standing_picture_frame_02'], ['book_encyclopedia_set_01', 1], ['marble_bust_01', 0.6], ['carved_wooden_elephant', 2.2], ['potted_plant_02', 0.42],
  ];
  let stockSeed = 7;
  const rnd = () => (stockSeed = (stockSeed * 16807) % 2147483647) / 2147483647;
  const stockShelf = (shelf) => {
    shelf.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(shelf);
    const meshes = []; shelf.traverse((o) => o.isMesh && meshes.push(o));
    const len = b.max.x - b.min.x, mid = (b.min.z + b.max.z) / 2;
    const n = Math.max(2, Math.floor(len / 0.36));
    for (let i = 0; i < n; i++) {
      const o = new THREE.Vector3(b.min.x + 0.2 + (i / (n - 1)) * (len - 0.4), b.max.y + 0.3, mid + (rnd() - 0.5) * 0.12);
      ray.set(o, down);
      const hits = ray.intersectObjects(meshes, false).filter((h) => h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.7);
      const levels = [];
      for (const h of hits) if (h.point.y > 0.1 && !levels.some((y) => Math.abs(y - h.point.y) < 0.12)) levels.push(h.point.y);
      levels.sort((a, c) => a - c);
      levels.forEach((y, li) => {
        const room = (levels[li + 1] ?? y + 1) - y;
        if (rnd() < 0.1) return;
        for (let tries = 0; tries < 6; tries++) {
          const [id, s = 1] = STOCK[(rnd() * STOCK.length) | 0];
          const g = make(id); g.scale.setScalar(s);
          const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
          if (size.y > room - 0.05 || Math.max(size.x, size.z) > 0.6) continue;
          g.position.set(o.x, y, o.z); g.rotation.y = rnd() * Math.PI * 2;
          if (id === 'book_encyclopedia_set_01' || id.startsWith('standing')) g.rotation.y = rnd() < 0.5 ? Math.PI : 0;
          scene.add(g); break;
        }
      });
    }
  };
  const shelfRow = (z, xs, ry) => xs.forEach((x) => stockShelf(put('steel_frame_shelves_03', x, 0, z, ry, { solid: true })));
  const XS_L = [-10.6, -8.2, -5.8, -3.4], XS_R = [3.4, 5.8, 8.2, 10.6];
  shelfRow(4.3, XS_L, 0); shelfRow(5.04, XS_L, Math.PI);
  shelfRow(4.3, XS_R, 0); shelfRow(5.04, XS_R, Math.PI);
  shelfRow(HZ - 0.42, [...XS_L, ...XS_R], Math.PI);
  rug(-7, 6.55, 9.6, 1.5, 0x8a4f3a, 'fabric_pattern_07');   // runners down the shelf aisles
  rug(7, 6.55, 9.6, 1.5, 0x8a4f3a, 'fabric_pattern_07');
  for (const x of [-9.4, -4.6, 4.6, 9.4]) for (const z of [2.9, 6.55]) {
    put('hanging_industrial_lamp', x, H, z, 0, { raw: true });
    bulb(x, H - 1.27, z, 0.05);
  }
  warmLight(-7, 2.7, 2.9, 20, 10); warmLight(7, 2.7, 2.9, 20, 10);
  warmLight(-7, 2.7, 6.55, 20, 10); warmLight(7, 2.7, 6.55, 20, 10);

  // ---------- east lounge under the sign ----------
  {
    const x = HX - 1.3;
    rug(x - 1.2, -1.0, 3.6, 4.4, 0x51606b);
    put('modern_arm_chair_01', x, 0.018, -2.0, -80 * DEG, { solid: true });
    put('modern_arm_chair_01', x, 0.018, 0.0, -100 * DEG, { solid: true });
    put('coffee_table_round_01', x - 1.5, 0.018, -1.0, 0, { s: 0.7, solid: true });
    put('ceramic_vase_01', x - 1.5, 0.36, -1.0, 0);
    put('mid_century_lounge_chair', x - 2.5, 0.018, 0.5, 115 * DEG, { solid: true });
    put('Ottoman_01', x - 2.6, 0.018, -2.3, 0.3, { solid: true });
    put('potted_plant_01', x + 0.6, 0, 1.6, 2, { s: 1.5, solid: true });
    put('painted_wooden_cabinet', x + 0.55, 0, -3.6, -Math.PI / 2, { solid: true });
    put('potted_plant_02', x + 0.55, 1.18, -3.6, 0, { s: 0.7 });
    // neon sign
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const g = c.getContext('2d');
    g.font = 'italic 150px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ffb070'; g.shadowBlur = 28; g.fillStyle = '#fff3e0';
    g.fillText('make yourself at home', 512, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    neon.position.set(HX - 0.02, 2.7, -1.0); neon.rotation.y = -Math.PI / 2; scene.add(neon);
    const wash = warmLight(HX - 0.8, 2.7, -1.0, 10, 7);
    animated.push((t2) => {
      const f = (Math.sin(t2 * 37) > 0.96 || (Math.sin(t2 * 0.9) > 0.985 && Math.sin(t2 * 60) > 0)) ? 0.35 : 1;
      neon.material.color.setScalar(2.4 * f * (0.96 + 0.04 * Math.sin(t2 * 11))); wash.intensity = 10 * f;
    });
  }

  // ---------- the window wall: plants in the sun ----------
  for (const [z, id, s] of [[-6.2, 'potted_plant_02', 1.2], [-3.2, 'potted_plant_01', 1.4], [3.0, 'potted_plant_02', 1.0], [6.6, 'potted_plant_01', 1.2]]) put(id, -HX + 0.75, 0, z, z, { s, solid: true });
  // the outer face of the first partition, which the windows light
  hang('hanging_picture_frame_02', -11.6 - 0.08, 1.75, back + 1.6, '-x', 1.6);
  hang('hanging_picture_frame_01', -11.6 - 0.08, 1.75, back + 3.1, '-x', 1.3);
  put('wicker_basket_02', -12.0, 0, back + 2.3, 0.8, { s: 1.8 });

  // ---------- ceiling fans and the clock ----------
  for (const [x, z] of [[-9, -1.4], [9, 2.4], [-2.5, 6.5], [4.5, -2.4]]) {
    const f = put('ceiling_fan', x, H, z, 0, { raw: true });
    const blades = f.getObjectByName('ceiling_fan_blades');
    animated.push((t) => { blades.rotation.y = t * 2.2 + x; });
  }
  scene.traverse((o) => {
    if (o.name === 'wall_clock_second_hand') animated.push((t) => { o.rotation.z = -Math.floor(t) * (Math.PI / 30); });
    if (o.name === 'wall_clock_minute_hand') animated.push((t) => { o.rotation.z = -t * (Math.PI / 1800); });
  });

  return { scene, animated, obstacles, balloon };
}
