// Hazelnook showroom: the layout. A 30 m x 20 m hall, six room sets in a
// 3 x 2 grid, one winding route through all of them, and crawl holes and
// low gaps that only the baby fits through.
// x runs east, z runs south, y up. 1 unit = 1 m.
export const STORE = { w: 30, d: 20, wallH: 4.4, partH: 2.9 };

const ROOMS = [
  { name: 'Living rooms', x0: 0, x1: 10, z0: 0, z1: 10 },
  { name: 'Bedrooms', x0: 10, x1: 20, z0: 0, z1: 10 },
  { name: 'Kitchens', x0: 20, x1: 30, z0: 0, z1: 10 },
  { name: 'Warehouse', x0: 0, x1: 10, z0: 10, z1: 20 },
  { name: 'Home office', x0: 10, x1: 20, z0: 10, z1: 20 },
  { name: "Kids' rooms", x0: 20, x1: 30, z0: 10, z1: 20 },
];
export function roomAt(x, z) {
  const r = ROOMS.find((q) => x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1);
  return r ? r.name : 'Hazelnook';
}
// [x, z, heading in degrees]; heading 0 faces +z (south), 180 faces north.
export const STARTS = [
  { parent: [8.6, 9.2, 180], baby: [1.2, 18.2, 90] },
  { parent: [27.2, 4.6, -90], baby: [13.0, 13.2, 0] },
  { parent: [8.6, 15.2, -90], baby: [24.5, 14.5, 180] },
  { parent: [15.0, 4.2, 90], baby: [26.5, 18.2, -90] },
];

// The walking route's centreline, room to room.
export const ROUTE = [[8.6, 9.3], [8.6, 4.75], [1.3, 4.75], [1.3, 1.55], [12.9, 1.55], [12.9, 4.25], [17.9, 4.25], [17.9, 8], [21.6, 8], [21.6, 4.75], [27.3, 4.75], [27.3, 11.7], [21.4, 11.7], [21.4, 17.5], [16.9, 17.5], [16.9, 12.5], [8.8, 12.5], [8.8, 15.1], [1.2, 15.1], [1.2, 18.2], [8.6, 18.2]];
// Baby-only ways through: [from x, from z, to x, to z]. The baby must get from
// one point to the other in a straight crawl; the parent must not.
export const SHORTCUTS = [
  { name: 'hole behind the living room sofa, to the warehouse', path: [4.55, 9.66, 4.55, 10.8] },
  { name: 'gap behind the sofa', path: [2.6, 9.6, 6.6, 9.6] },
  { name: 'hole under the console table, living room to bedrooms', path: [8.9, 8.9, 10.8, 8.9] },
  { name: 'hole under the vanity table, bedrooms to office', path: [14.95, 9.2, 14.95, 10.6] },
  { name: 'hole from the kitchens to the kids\' rooms', path: [21.85, 9.4, 21.85, 10.6] },
  { name: 'hole from the office to the warehouse', path: [10.6, 17.75, 9.4, 17.75] },
  { name: 'under a warehouse rack', path: [5.0, 12.6, 5.0, 14.6] },
  { name: 'under the dining table', path: [24.6, 6.2, 24.6, 7.8] },
  { name: 'through the play tunnel', path: [25.0, 17.0, 27.8, 17.0] },
];

// Number keys 1-6: a composed view of each room set, [x, z, look-at x, look-at z].
export const VIEWS = [
  { parent: [8.3, 9.3, 4.2, 5.0], baby: [6.6, 5.2, 4.6, 8.8] },
  { parent: [13.2, 4.9, 15.4, 1.0], baby: [13.0, 7.6, 15.0, 3.0] },
  { parent: [21.3, 8.8, 24.6, 3.0], baby: [27.0, 8.8, 24.6, 6.8] },
  { parent: [27.3, 11.2, 24.0, 15.6], baby: [22.0, 12.8, 25.0, 15.2] },
  { parent: [19.0, 18.4, 14.6, 14.4], baby: [12.0, 12.5, 14.6, 15.4] },
  { parent: [9.2, 12.2, 4.0, 15.6], baby: [1.2, 15.1, 8.0, 15.1] },
];

export function buildShowroom(api) {
  const { THREE, PAL, box, put, strip, blob, flat, canvasTex, rng, add, light, collide } = api;
  const { w: W, d: D, wallH: H, partH: PH } = STORE;
  const T = 0.2;
  const rand = rng(7);

  // Open-bottom furniture uses identical visible pieces and collision boxes.
  // Keep the central crawl lane clear; optional rear panel is both visible and solid.
  function openTable(x, z, w, d, h, rear = 0) {
    const top = 0.09, leg = 0.08, inset = 0.035;
    box(x, h - top / 2, z, w, top, d, '#d9b98c', { solid: true });
    for (const dx of [-1, 1]) for (const dz of [-1, 1])
      box(x + dx * (w / 2 - leg / 2 - inset), (h - top) / 2, z + dz * (d / 2 - leg / 2 - inset),
        leg, h - top, leg, '#a98562', { solid: true });
    if (rear) box(x, (h - top) / 2, z + rear * (d / 2 - 0.065), w - 0.07, h - top, 0.09, '#a98562', { solid: true });
    blob(x, z, w + 0.3, d + 0.25);
  }

  // ---------- floor, route, ceiling ----------
  const planks = canvasTex(1024, 1024, (g) => {
    const r = rng(11);
    g.fillStyle = '#a98562'; g.fillRect(0, 0, 1024, 1024);
    const pw = 1024 / 16; // 16 planks across 3.2 m: 20 cm boards
    for (let i = 0; i < 16; i++) {
      let y = -r() * 400;
      while (y < 1024) {
        const len = 300 + r() * 420, l = 47 + r() * 9, s = 27 + r() * 7;
        g.fillStyle = `hsl(${28 + r() * 5}, ${s}%, ${l}%)`;
        g.fillRect(i * pw, y, pw, len);
        g.fillStyle = 'rgba(70,40,20,.10)';
        for (let k = 0; k < 5; k++) g.fillRect(i * pw + r() * pw, y + r() * len, 1, 30 + r() * 120);
        g.fillStyle = 'rgba(60,35,18,.38)'; g.fillRect(i * pw, y + len - 2, pw, 2);
        y += len;
      }
      g.fillStyle = 'rgba(60,35,18,.30)'; g.fillRect(i * pw, 0, 1.5, 1024);
    }
  }, { repeat: [W / 3.2, D / 3.2] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.62, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true; floor.userData.keep = true; add(floor);

  // The route: a pale band with rounded corners and a row of moss dots.
  // No arrows; the dots get closer together toward the next doorway.
  const bandMat = flat('#e2cbae', { roughness: 0.55 });
  const dotMat = flat(PAL.moss, { roughness: 0.5 });
  const BW = 1.25;
  ROUTE.forEach(([x, z], i) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(BW / 2, 28), bandMat);
    disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.004, z); disc.receiveShadow = true; add(disc);
    if (!i) return;
    const [px, pz] = ROUTE[i - 1], len = Math.hypot(x - px, z - pz);
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(x === px ? BW : len, x === px ? len : BW), bandMat);
    seg.rotation.x = -Math.PI / 2; seg.position.set((x + px) / 2, 0.004, (z + pz) / 2); seg.receiveShadow = true; add(seg);
    for (let s = 0.7; s < len - 0.3; s += 1.0) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), dotMat);
      d.rotation.x = -Math.PI / 2; d.position.set(px + (x - px) * s / len, 0.007, pz + (z - pz) * s / len); add(d);
    }
  });

  const top = new THREE.Group(); top.name = 'ceiling';
  const ceilPart = (m) => { m.userData.ceiling = true; top.add(m); return m; };
  const ceil = ceilPart(new THREE.Mesh(new THREE.PlaneGeometry(W, D), flat('#efe2cd')));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(W / 2, H, D / 2);
  const glow = new THREE.MeshBasicMaterial({ color: '#fff4dc' });
  for (let x = 1.25; x < W; x += 2.5) { const b = ceilPart(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, D), flat('#5f4232'))); b.position.set(x, H - 0.16, D / 2); }
  for (let x = 2.5; x < W; x += 5) for (const z of [5, 15]) {
    const s = ceilPart(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 5.5), glow)); s.rotation.x = Math.PI / 2; s.position.set(x, H - 0.01, z);
  }
  add(top);

  // ---------- walls ----------
  // A wall along x (z fixed) or along z (x fixed). gaps: [{ a, b, top }] in the
  // wall's own coordinate; top is the opening height (2.25 door, 0.62 crawl hole).
  function wall(x0, z0, x1, z1, o = {}) {
    const h = o.h || PH, color = o.color || PAL.cream, alongX = z0 === z1;
    const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const fixed = alongX ? z0 : x0;
    const piece = (a, b, y0, y1, solidFrom) => {
      if (b - a < 0.01) return;
      const cx = alongX ? (a + b) / 2 : fixed, cz = alongX ? fixed : (a + b) / 2;
      const w = alongX ? b - a : T, d = alongX ? T : b - a;
      box(cx, (y0 + y1) / 2, cz, w, y1 - y0, d, color);
      if (y0 === 0 && !o.noBase) box(cx, 0.07, cz, w + (alongX ? 0 : 0.04), 0.14, d + (alongX ? 0.04 : 0), PAL.hazelDark, { cast: false });
      collide(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, solidFrom, y1);
      if (y0 === 0) for (const side of [1, -1]) {
        const off = side * T / 2;
        if (alongX) strip(a, fixed + off, b, fixed + off, side); else strip(fixed - off, a, fixed - off, b, side);
      }
    };
    let at = a0;
    for (const g of (o.gaps || []).slice().sort((p, q) => p.a - q.a)) {
      piece(at, g.a, 0, h, 0);
      piece(g.a, g.b, g.top, h, g.top);
      if (g.top < 1) { // a painted frame so the crawl hole reads as a little door
        const mid = (g.a + g.b) / 2, fw = g.b - g.a + 0.12, col = g.color || PAL.clay;
        for (const s of [-1, 1]) {
          const cx = alongX ? mid : fixed + s * (T / 2 + 0.012), cz = alongX ? fixed + s * (T / 2 + 0.012) : mid;
          box(cx, g.top + 0.05, cz, alongX ? fw : 0.025, 0.1, alongX ? 0.025 : fw, col, { cast: false });
          for (const e of [g.a - 0.03, g.b + 0.03]) box(alongX ? e : cx, g.top / 2, alongX ? cz : e, alongX ? 0.06 : 0.025, g.top, alongX ? 0.025 : 0.06, col, { cast: false });
        }
      }
      at = g.b;
    }
    piece(at, a1, 0, h, 0);
    if (h < H - 0.5) box(alongX ? (a0 + a1) / 2 : fixed, h + 0.03, alongX ? fixed : (a0 + a1) / 2, alongX ? a1 - a0 : T + 0.08, 0.06, alongX ? T + 0.08 : a1 - a0, PAL.hazel, { cast: false });
  }
  const door = (a, b) => ({ a, b, top: 2.25 });
  const hole = (a, color) => ({ a, b: a + 0.7, top: 0.62, color });

  // Outer shell, one accent colour per room on the long walls.
  const accent = { living: '#aebb9f', bed: '#b8949a', kitchen: '#42625a', ware: '#dccfb9', office: '#7f9c8b', kids: '#efc6b0' };
  wall(0, 0, 10, 0, { h: H, color: accent.living }); wall(10, 0, 20, 0, { h: H, color: accent.bed }); wall(20, 0, 30, 0, { h: H, color: accent.kitchen });
  wall(0, D, 10, D, { h: H, color: accent.ware }); wall(10, D, 20, D, { h: H, color: accent.office }); wall(20, D, 30, D, { h: H, color: accent.kids });
  wall(0, 0, 0, D, { h: H }); wall(W, 0, W, D, { h: H });
  // Partitions. Doors alternate ends so the route winds; holes are baby-only.
  wall(10, 0, 10, 10, { gaps: [door(0.9, 2.9), hole(8.55, PAL.moss)] });        // living | bedroom
  wall(20, 0, 20, 10, { gaps: [door(7, 9)] });                                  // bedroom | kitchen
  wall(0, 10, 30, 10, { gaps: [hole(4.2, PAL.clay), hole(14.6, PAL.plum), hole(21.5, PAL.forest), door(26.1, 28.5)] }); // north row | south row
  wall(20, 10, 20, 20, { gaps: [door(16.5, 18.5)] });                           // office | kids
  wall(10, 10, 10, 20, { gaps: [door(11.5, 13.5), hole(17.4, PAL.moss)] });     // warehouse | office

  // ---------- shorthand for the two kits ----------
  const K = (n, x, z, rot, o) => put('kenney/' + n, x, z, rot, o);
  const Y = (n, x, z, rot, o) => put('kaykit/' + n, x, z, rot, o);
  const lowWall = (x0, z0, x1, z1, h = 1.35, color = PAL.cream) => wall(x0, z0, x1, z1, { h, color });

  // Hanging sign: a rounded forest-green board with cream lettering.
  function sign(text, x, z, rot = 0, o = {}) {
    const wd = o.w || 2.2, ht = o.h || 0.52, y = o.y || 3.3;
    const tex = canvasTex(1024, Math.round(1024 * ht / wd), (g, cw, ch) => {
      g.fillStyle = o.bg || PAL.forest; g.beginPath(); g.roundRect(0, 0, cw, ch, ch * 0.28); g.fill();
      g.strokeStyle = PAL.oat; g.lineWidth = 6; g.beginPath(); g.roundRect(16, 16, cw - 32, ch - 32, ch * 0.2); g.stroke();
      g.fillStyle = PAL.clay; g.beginPath(); g.arc(ch * 0.55, ch / 2, ch * 0.16, 0, 7); g.fill();
      g.fillStyle = o.fg || PAL.oat; g.font = `700 ${Math.round(ch * 0.44)}px "Bricolage Grotesque", sans-serif`;
      g.textBaseline = 'middle'; g.fillText(text, ch * 0.9, ch * 0.53);
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, side: THREE.DoubleSide });
    for (const flip of [0, 180]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), mat);
      m.position.set(x, y, z); m.rotation.y = (rot + flip) * Math.PI / 180; m.translateZ(0.012); add(m);
    }
    if (!o.onWall) for (const s of [-1, 1]) {
      const c = Math.cos(rot * Math.PI / 180), sn = Math.sin(rot * Math.PI / 180);
      box(x + s * (wd / 2 - 0.3) * c, (y + ht / 2 + H) / 2, z - s * (wd / 2 - 0.3) * sn, 0.02, H - y - ht / 2, 0.02, PAL.hazelDark, { cast: false });
    }
  }
  // Pendant lamp with a real light under it.
  function pendant(x, z, color = PAL.clay, y = 2.75, power = 22) {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 0.34, 28, 1, true), flat(color, { side: THREE.DoubleSide }));
    shade.position.set(x, y, z); shade.castShadow = false; add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff1d0' }));
    bulb.position.set(x, y - 0.08, z); add(bulb);
    box(x, (y + 0.17 + H) / 2, z, 0.015, H - y - 0.17, 0.015, PAL.ink, { cast: false });
    light(x, y - 0.25, z, '#ffc98f', power, 9);
  }
  const ART = { large_A: [1.01, 1.2], large_B: [2, 1.2], medium: [0.7, 0.9], small_A: [0.5, 0.6], small_B: [0.7, 0.44], small_C: [0.5, 0.5] };
  let artN = 0;
  const frame = (n, x, y, z, rot) => {
    Y('pictureframe_' + n, x, z, rot, { y, keepY: true });
    const [fw, fh] = ART[n].map((v) => v * 0.72 * 0.74), r = rng(31 + artN++);
    const cols = [PAL.clay, PAL.moss, PAL.plum, PAL.forest, PAL.blush, '#d9b98c'];
    const tex = canvasTex(128, Math.round(128 * fh / fw), (g, w, h) => {
      g.fillStyle = PAL.cream; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.beginPath(); g.arc(w * (0.25 + r() * 0.5), h * (0.3 + r() * 0.45), w * (0.14 + r() * 0.2), Math.PI, 0); g.fill(); }
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(0, h * 0.78, w, h * 0.22);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    m.position.set(x, y, z); m.rotation.y = rot * Math.PI / 180; m.translateZ(0.085); add(m);
  };

  // ---------- 1. Living rooms (x 0-10, z 0-10) ----------
  // Sofa set faces a media wall; a reading corner sits behind that wall.
  Y('rug_rectangle_A', 4.6, 6.6, 0, { s: 1.35 });
  Y('couch_pillows', 4.6, 8.82, 180, { tint: { yellow: '#7f9c8b', blue: PAL.blush } });                 // 0.48 m gap behind it: baby only
  Y('table_low', 4.6, 6.5, 0, { s: 0.8 });
  Y('armchair', 2.0, 6.6, 90); Y('armchair_pillows', 7.1, 6.6, -90, { tint: { blue: PAL.clay } });
  Y('lamp_standing', 6.9, 8.7, 0, { s: 0.75 });
  Y('cactus_medium_A', 1.0, 8.9, 0, { s: 0.9 });
  lowWall(2.6, 3.3, 6.6, 3.3, 1.9, '#aebb9f');
  K('cabinetTelevision', 4.6, 3.72, 0); K('televisionModern', 4.6, 3.72, 0, { y: 0.66 });
  K('speaker', 3.3, 3.75, 0); K('speaker', 5.9, 3.75, 0);
  K('plantSmall1', 5.2, 3.72, 0, { y: 0.66 });
  // reading corner
  K('bookcaseOpen', 3.2, 0.4, 0); K('bookcaseClosedWide', 4.6, 0.4, 0); K('bookcaseOpen', 6.0, 0.4, 0);
  K('books', 3.2, 0.42, 0, { y: 0.95 }); K('books', 6.0, 0.42, 0, { y: 0.52 }); K('books', 6.05, 0.42, 0, { y: 1.38 });
  Y('rug_oval_A', 5.0, 2.55, 0, { s: 0.8, tint: { yellow: PAL.blush } });
  K('loungeChair', 4.4, 2.7, 180, { tint: { carpet: PAL.moss } }); K('sideTable', 6.3, 2.6, -90); K('lampRoundTable', 6.3, 2.6, 0, { y: 0.8 });
  K('pottedPlant', 8.6, 0.6, 0, { s: 1.2 }); K('lampRoundFloor', 2.2, 0.55, 0);
  frame('large_B', 0.12, 1.9, 6.8, 90); frame('medium', 0.12, 1.95, 3.0, 90); frame('small_A', 0.12, 1.6, 3.8, 90);
  // console table hides the hole to the bedrooms
  openTable(9.5, 8.9, 0.72, 0.82, 0.72); Y('lamp_table', 9.55, 9.0, 0, { y: 0.72, s: 0.6 }); Y('book_set', 9.45, 8.68, 20, { y: 0.81, s: 0.6 });
  pendant(4.6, 6.5, PAL.clay); pendant(5.0, 1.8, PAL.moss, 2.75, 12);
  sign('Hazelnook', 5, 9.88, 180, { onWall: true, w: 3.6, h: 0.9, y: 2.25 });
  sign('Living rooms', 5.6, 4.75, 90);

  // ---------- 2. Bedrooms (x 10-20, z 0-10) ----------
  Y('bed_double_A', 15.2, 1.3, 0, { tint: { blue: PAL.plum } });
  Y('cabinet_small', 13.45, 0.55, 0); Y('cabinet_small', 16.95, 0.55, 0);
  Y('lamp_table', 13.45, 0.55, 0, { y: 0.72, s: 0.7 }); Y('lamp_table', 16.95, 0.55, 0, { y: 0.72, s: 0.7 });
  Y('rug_rectangle_stripes_A', 15.2, 2.7, 0, { s: 1.0, tint: { yellow: PAL.blush, blue: PAL.plum } });
  K('benchCushionLow', 15.2, 2.72, 0, { s: 1.1, tint: { carpet: PAL.plum } });
  frame('large_A', 14.4, 2.2, 0.12, 0); frame('medium', 15.6, 2.25, 0.12, 0); frame('small_C', 16.3, 2.0, 0.12, 0);
  // twin beds along the west partition
  Y('bed_single_A', 11.25, 4.9, 90); Y('bed_single_B', 11.25, 6.9, 90, { tint: { blue: PAL.clay } });
  Y('cabinet_small', 10.5, 5.9, 90, { s: 0.75 }); Y('cactus_small_A', 10.5, 5.9, 0, { y: 0.54 });
  Y('rug_oval_B', 13.0, 5.9, 90, { s: 0.8 });
  // wardrobes and dresser
  K('bookcaseClosedDoors', 19.55, 1.0, -90, { s: 1.15 }); K('bookcaseClosedDoors', 19.55, 2.0, -90, { s: 1.15 }); K('bookcaseClosed', 19.55, 3.0, -90, { s: 1.15 });
  K('coatRackStanding', 19.3, 4.4, 0);
  Y('cabinet_medium_decorated', 17.6, 9.4, 180); frame('large_B', 17.6, 2.0, 9.88, 180);
  // vanity table hides the hole to the office
  openTable(14.95, 9.15, 1.84, 1.22, 0.72); Y('chair_stool', 16.15, 8.1, 0); K('bathroomMirror', 14.95, 9.6, 180, { y: 0.62, s: 1.4 });
  Y('lamp_standing', 12.6, 9.2, 0, { s: 0.75 });
  K('pottedPlant', 10.7, 3.5, 0, { s: 1.2 });
  pendant(15.2, 3.6, PAL.plum); pendant(12.6, 6.2, PAL.blush, 2.75, 12);
  sign('Bedrooms', 11.6, 1.55, 90);

  // ---------- 3. Kitchens (x 20-30, z 0-10) ----------
  const kz = 0.6, ky = 0.945;
  K('kitchenFridgeLarge', 21.0, 0.55, 0);
  const kt = { tint: { wood: '#f3eadb', woodDark: '#c99f72' } };
  ['kitchenCabinet', 'kitchenStove', 'kitchenCabinetDrawer', 'kitchenSink', 'kitchenCabinet', 'kitchenCabinetDrawer'].forEach((n, i) => K(n, 22.05 + i * 0.905, kz, 0, kt));
  [0, 2, 3, 4, 5].forEach((i) => K('kitchenCabinetUpper', 22.05 + i * 0.905, 0.34, 0, { y: 1.55, ...kt }));
  K('hoodModern', 22.955, 0.4, 0, { y: 1.62 });
  K('kitchenCoffeeMachine', 22.05, 0.55, 0, { y: ky }); K('toaster', 24.0, 0.55, 0, { y: ky }); K('kitchenBlender', 26.5, 0.5, 0, { y: ky });
  K('plantSmall2', 25.7, 0.5, 0, { y: ky });
  // island with stools
  [0, 1, 2].forEach((i) => K('kitchenBar', 23.6 + i * 0.905, 2.75, 0, { collide: 'solid', ...kt }));
  K('kitchenBarEnd', 23.05, 2.75, 0, { collide: 'solid' }); K('kitchenBarEnd', 25.96, 2.75, 180, { collide: 'solid' });
  [0, 1, 2].forEach((i) => K('stoolBar', 23.6 + i * 0.905, 3.4, 180, { tint: { carpet: PAL.moss } }));
  // dining set on a rug; the baby fits under the table
  K('rugRectangle', 24.6, 7.0, 0, { s: 1.25, tint: { carpet: '#b9c3aa', carpetDarker: PAL.moss } });
  openTable(24.6, 7.0, 2.21, 1.17, 0.86);
  [-0.6, 0.6].forEach((dx) => { Y('chair_A_wood', 24.6 + dx, 6.15, 0, { s: 0.85 }); Y('chair_A_wood', 24.6 + dx, 7.85, 180, { s: 0.85 }); });
  K('plantSmall3', 24.6, 7.0, 0, { y: 0.87, s: 1.6 });
  // pantry wall on the east side
  K('bookcaseOpen', 29.55, 1.3, -90, { s: 1.1 }); K('bookcaseClosedWide', 29.55, 3.2, -90, { s: 1.1 }); K('kitchenFridge', 29.5, 5.0, -90);
  K('washerDryerStacked', 29.5, 6.2, -90); K('trashcan', 29.4, 7.3, 0);
  K('pottedPlant', 20.6, 9.3, 0, { s: 1.3 }); K('pottedPlant', 28.9, 9.3, 0, { s: 1.1 });
  frame('medium', 27.6, 2.0, 0.12, 0); frame('small_B', 28.5, 1.8, 0.12, 0);
  pendant(24.6, 7.0, PAL.clay); pendant(24.5, 2.75, PAL.moss, 2.5, 12);
  sign('Kitchens', 21.6, 6.4, 0);

  // ---------- 4. Kids' rooms (x 20-30, z 10-20) ----------
  K('bedBunk', 29.3, 17.9, 0, { tint: { carpet: PAL.moss } });
  Y('bed_single_B', 29.15, 14.4, 0, { s: 0.85, tint: { blue: PAL.clay } });
  Y('rug_oval_B', 24.6, 14.6, 0, { s: 1.25, tint: { blue: PAL.blush } });
  K('bear', 29.2, 14.9, -60, { y: 0.52, s: 0.6, tint: { fur: '#d9a77c' } });
  // toy blocks
  [['#c8643f', 24.9, 14.0, 0.26], ['#8da583', 25.25, 14.05, 0.22], ['#6d4a5c', 25.05, 14.33, 0.2], ['#e6b8a0', 24.95, 14.02, 0.2, 0.26]].forEach(([c, x, z, s, y = 0]) => box(x, y + s / 2, z, s, s, s, c, { rot: rand() * 60 }));
  // low table with stools
  Y('table_low', 23.3, 17.4, 0, { s: 0.75 }); Y('chair_stool', 22.3, 17.4, 0, { s: 0.7 }); Y('chair_stool_wood', 24.3, 17.4, 0, { s: 0.7 }); Y('chair_stool', 23.3, 18.35, 0, { s: 0.7, tint: { blue: PAL.clay } });
  [0, 1, 2, 3].forEach((i) => K('bookcaseOpenLow', 22.3 + i * 0.86, 19.6, 180)); K('books', 22.4, 19.6, 0, { y: 0.45 }); K('books', 23.9, 19.6, 0, { y: 0.45 });
  K('bear', 23.2, 19.6, 180, { y: 0.84, s: 0.7 });
  // play tunnel: the baby crawls through, the parent walks around
  const tx = 26.4, tz = 17.0;
  for (let i = 0; i < 5; i++) {
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.42, 20, 1, true, -Math.PI / 2, Math.PI), flat([PAL.moss, PAL.cream, PAL.clay, PAL.cream, PAL.moss][i], { side: THREE.DoubleSide }));
    arch.rotation.z = Math.PI / 2; arch.position.set(tx - 0.86 + i * 0.43, 0.12, tz); arch.castShadow = true; arch.receiveShadow = true; add(arch);
  }
  collide(tx - 1.07, tz - 0.5, tx + 1.07, tz - 0.4, 0, 0.6); collide(tx - 1.07, tz + 0.4, tx + 1.07, tz + 0.5, 0, 0.6);
  collide(tx - 1.07, tz - 0.5, tx + 1.07, tz + 0.5, 0.52, 0.62);
  blob(tx, tz, 2.7, 1.5);
  // teepee: the baby can sit inside, the parent cannot
  const px = 22.7, pz = 15.3;
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.9, 6, 1, true, 0.55, Math.PI * 2 - 1.1), flat(PAL.cream, { side: THREE.DoubleSide }));
  tent.position.set(px, 0.95, pz); tent.rotation.y = Math.PI / 2; tent.castShadow = true; tent.receiveShadow = true; add(tent);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 6, 1, true), flat(PAL.clay, { side: THREE.DoubleSide })); cap.position.set(px, 1.62, pz); cap.rotation.y = Math.PI / 2; add(cap);
  for (let i = 0; i < 3; i++) box(px + Math.cos(i * 2.1) * 0.05, 2.0, pz + Math.sin(i * 2.1) * 0.05, 0.025, 0.4, 0.025, PAL.hazel, { cast: false });
  collide(px - 0.6, pz - 0.6, px + 0.6, pz + 0.6, 0.55, 1.9);
  K('pillowLong', px, pz, 30, { y: 0.02, s: 1.2, tint: { carpet: PAL.clay } });
  blob(px, pz, 2.4, 2.4);
  // stacking rings and a ball
  [[0.2, PAL.clay], [0.16, PAL.cream], [0.12, PAL.moss], [0.08, PAL.plum]].forEach(([r, c], i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 10, 22), flat(c)); t.rotation.x = Math.PI / 2; t.position.set(25.6, 0.07 + i * 0.085, 15.3); t.castShadow = true; add(t);
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), flat(PAL.moss)); ball.position.set(23.6, 0.2, 15.4); ball.castShadow = true; add(ball);
  frame('large_A', 29.88, 2.0, 12.0, -90); frame('small_A', 24.0, 1.9, 19.88, 180); frame('medium', 25.0, 2.0, 19.88, 180);
  Y('cactus_medium_B', 20.7, 19.3, 0, { s: 0.8 });
  pendant(24.6, 14.6, PAL.blush); pendant(23.3, 17.4, PAL.moss, 2.4, 12);
  sign("Kids' rooms", 27.3, 11.5, 0);

  // ---------- 5. Home office (x 10-20, z 10-20) ----------
  openTable(14.95, 10.55, 1.54, 0.82, 0.81); K('chairDesk', 15.95, 11.45, 180); K('computerScreen', 14.95, 10.4, 0, { y: 0.8 }); K('computerKeyboard', 14.95, 10.75, 0, { y: 0.8 });
  K('lampSquareTable', 14.4, 10.4, 0, { y: 0.8 });
  // two desks face to face in the middle
  K('rugSquare', 14.6, 15.4, 0, { s: 1.7, tint: { carpet: '#9fb0a0', carpetDarker: PAL.forest } });
  openTable(14.6, 14.95, 1.54, 0.82, 0.81, 1); openTable(14.6, 15.8, 1.54, 0.82, 0.81, -1);
  K('chairDesk', 14.6, 14.05, 0, { tint: { carpet: PAL.moss } }); K('chairDesk', 14.6, 16.7, 180);
  K('laptop', 14.3, 14.95, 180, { y: 0.8 }); K('computerScreen', 14.7, 15.95, 180, { y: 0.8 }); K('computerKeyboard', 14.7, 15.7, 180, { y: 0.8 });
  K('books', 15.1, 14.9, 30, { y: 0.8 });
  // library wall and a waiting corner
  [0, 1, 2, 3].forEach((i) => K(i % 2 ? 'bookcaseClosed' : 'bookcaseOpen', 11.6 + i * 0.86, 19.6, 180));
  K('bookcaseClosedWide', 15.6, 19.6, 180); K('books', 11.6, 19.6, 0, { y: 0.95 }); K('books', 13.3, 19.6, 0, { y: 1.38 });
  Y('couch', 19.15, 13.6, -90, { s: 0.85, tint: { blue: PAL.forest } }); Y('table_low', 17.78, 13.6, 90, { s: 0.6 });
  K('pottedPlant', 19.3, 11.0, 0, { s: 1.4 }); K('pottedPlant', 10.7, 19.3, 0, { s: 1.2 }); K('trashcan', 12.6, 10.5, 0);
  K('lampRoundFloor', 19.4, 15.2, 0);
  frame('large_B', 17.3, 2.0, 10.12, 0); frame('medium', 19.88, 2.0, 13.6, -90);
  pendant(14.6, 15.4, PAL.forest); pendant(18.0, 13.6, PAL.clay, 2.6, 12);
  sign('Home office', 18.6, 17.5, 90);

  // ---------- 6. Warehouse (x 0-10, z 10-20) ----------
  // Steel racks of flat boxes. The lowest shelf sits 55 cm up: the baby
  // crawls straight under a rack, the parent has to walk round the aisle.
  function rack(x0, x1, z, depth = 1.05) {
    const post = flat(PAL.forest, { roughness: 0.5 }), shelf = flat('#d9b98c');
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 3) for (const s of [-1, 1]) {
      box(x, 1.5, z + s * depth / 2, 0.07, 3.0, 0.07, post); collide(x - 0.05, z + s * depth / 2 - 0.05, x + 0.05, z + s * depth / 2 + 0.05, 0, 3);
    }
    for (const y of [0.57, 1.45, 2.35]) {
      box((x0 + x1) / 2, y, z, x1 - x0, 0.05, depth, shelf);
      for (const s of [-1, 1]) box((x0 + x1) / 2, y - 0.02, z + s * depth / 2, x1 - x0, 0.1, 0.04, PAL.clay, { cast: false });
      for (let x = x0 + 0.75; x < x1 - 0.5; x += 1.5) {
        const n = 1 + Math.floor(rand() * 4), tall = rand() < 0.25;
        if (tall) K('cardboardBoxClosed', x + 0.1, z, rand() * 20 - 10, { y: y + 0.03, s: 1.3, collide: 'none' });
        else for (let i = 0; i < n; i++) K('cardboardBoxClosed', x + rand() * 0.08, z + rand() * 0.05, rand() * 6 - 3, { y: y + 0.03 + i * 0.15, sv: [2.9, 0.25, 2.0], collide: 'none', blob: false });
      }
    }
    collide(x0, z - depth / 2, x1, z + depth / 2, 0.52, 3.0);
    blob((x0 + x1) / 2, z, x1 - x0 + 0.6, depth + 0.7);
  }
  rack(2.2, 7.6, 13.6); rack(2.2, 7.6, 16.7); rack(0.5, 9.5, 19.55, 0.8);
  // pallets of boxes at the aisle ends
  for (const [x, z] of [[1.0, 11.2], [8.9, 16.7]]) {
    box(x, 0.07, z, 1.2, 0.14, 1.0, '#b98d5f', { solid: true });
    for (let i = 0; i < 5; i++) K('cardboardBoxClosed', x + rand() * 0.06, z, rand() * 8 - 4, { y: 0.14 + i * 0.15, sv: [2.9, 0.25, 2.0], collide: 'none', blob: false });
    blob(x, z, 1.8, 1.6);
  }
  K('cardboardBoxOpen', 6.4, 11.0, 15, { s: 1.4 }); K('cardboardBoxClosed', 7.3, 10.8, -10, { s: 1.5 }); K('cardboardBoxClosed', 7.25, 10.8, 20, { y: 0.88, s: 1.1, collide: 'none' });
  pendant(5, 15.15, PAL.forest, 3.2, 26); pendant(5, 12.1, PAL.forest, 3.2, 18); pendant(5, 18.1, PAL.forest, 3.2, 18);
  sign('Warehouse', 8.8, 13.9, 0);
  sign('Way out', 8.9, 18.2, 90, { w: 1.9, bg: PAL.clay });
}
