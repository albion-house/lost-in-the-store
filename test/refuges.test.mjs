import test from 'node:test'
import assert from 'node:assert/strict'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, reunited, reach, refugeReach } from '../src/showroom/sim.js'
import { blocked, resolve, BABY, PARENT, SHORTCUTS, STARTS, STORE } from '../src/showroom/kit.js'

const { colliders } = layout()

test('all nine intentional baby shortcuts really start and end in the open', () => {
  assert.equal(SHORTCUTS.length, 9)
  for (const { name, path: [x, z, tx, tz] } of SHORTCUTS) {
    for (const [sx, sz, ex, ez] of [[x, z, tx, tz], [tx, tz, x, z]]) {
      assert.ok(!blocked(colliders, BABY, sx, sz), name + ' starts in a collider')
      assert.ok(!blocked(colliders, BABY, ex, ez), name + ' ends in a collider')
      const far = Math.hypot(ex - sx, ez - sz)
      const heading = Math.atan2(ex - sx, ez - sz)
      const [bx, bz] = advance(colliders, bodies.b, [sx, sz, heading], [0, 1, 0], far / bodies.b.speed)
      assert.ok(Math.hypot(bx - ex, bz - ez) < 0.06, name + ' cannot be crawled in both directions')
    }
  }
})

test('solid desk panels stop Baby, but the open doorway furniture does not', () => {
  // The back-to-back desks have actual matching rear panels.
  assert.ok(blocked(colliders, BABY, 14.6, 15.295))
  assert.ok(blocked(colliders, BABY, 14.6, 15.455))
  // Both ends of the once-blocked bedroom/office hole are genuine open lanes.
  for (const z of [9.2, 9.6, 10, 10.4, 10.6, 11.0])
    assert.ok(!blocked(colliders, BABY, 14.95, z), 'blocked at z=' + z)
})

test('a reachable refuge permits a longer catch only through a clear line', () => {
  // The middle of the play tunnel is no longer a permanent safe spot.
  assert.ok(!blocked(colliders, PARENT, 25.0, 17))
  assert.ok(reunited(colliders, [25.0, 17], [26.4, 17]))
  // Its solid side still prevents a reunion.
  assert.equal(reunited(colliders, [26.4, 16.0], [26.4, 17]), false)
  // The centre can be caught from a corner or a broad approach, not just
  // the narrow strip which an ordinary 0.95 m catch permits.
  assert.ok(!blocked(colliders, PARENT, 21.75, 14.55))
  assert.ok(reunited(colliders, [21.75, 14.55], [22.7, 15.3]))
  assert.ok(reunited(colliders, [22.9, 14.1], [22.7, 15.3]))
  assert.ok(reunited(colliders, [21.78, 15.3], [22.7, 15.3]))
  // Reviewer's reproduction: ordinary open floor beside furniture is not a refuge.
  assert.equal(reunited(colliders, [15, 4.2], [15.87, 3.04]), false)
  // Regular open floor keeps the original reach; walls still stop any reach.
  assert.equal(reunited([], [0, 0], [1.2, 0]), false)
  assert.ok(!blocked(colliders, PARENT, 9.6, 3))
  assert.ok(!blocked(colliders, BABY, 10.4, 3))
  assert.equal(reunited(colliders, [9.6, 3], [10.4, 3]), false)
  assert.ok(!blocked(colliders, PARENT, 9.25, 3))
  assert.ok(blocked(colliders, PARENT, 10.4, 3))
  assert.equal(reunited(colliders, [9.25, 3], [10.4, 3]), false)
})

// Measure *standing area*, rather than just proving that some isolated
// collision-free parent coordinate exists. Six reported thumb-control
// problem spots must each have a generous catch area and actual long reach.
test('reported tight refuges have practical catching patches', () => {
  const step = 0.05
  const spots = [
    ['teepee centre', [22.7, 15.3]],
    ['warehouse north sliver', [6.5, 10.3]],
    ['north desk hole edge', [14.8, 10.25]],
    ['vanity hole edge', [14.65, 9.65]],
    ['tunnel west mouth', [25.95, 17]],
    ['dining table centre', [24.6, 7]]
  ]
  for (const [name, baby] of spots) {
    const [bx, bz] = baby
    assert.ok(!blocked(colliders, BABY, bx, bz), name + ' is not a playable refuge')
    let caught = 0, longer = 0
    for (let z = Math.ceil((bz - refugeReach) / step); z <= Math.floor((bz + refugeReach) / step); z++)
      for (let x = Math.ceil((bx - refugeReach) / step); x <= Math.floor((bx + refugeReach) / step); x++) {
        const parent = [x * step, z * step]
        const apart = Math.hypot(parent[0] - bx, parent[1] - bz)
        if (apart >= refugeReach || blocked(colliders, PARENT, ...parent)) continue
        if (reunited(colliders, parent, baby)) {
          caught++
          if (apart >= reach) longer++
        }
      }
    const area = caught * step * step
    assert.ok(area >= 0.15, name + ' has only ' + area.toFixed(3) + ' m² of catching area')
    assert.ok(longer > 0, name + ' has no extended catch')
    console.log(name + ': ' + area.toFixed(3) + ' m² catching area')
  }
})

test('teepee centre approaches work, shallow edges retain ordinary reach', () => {
  // A straight north approach to the centre hits the parent-height canvas but
  // can catch before the player has to discover a tiny strip in the middle.
  const north = advance(colliders, bodies.a, [22.9, 13.7, 0], [0, 1, 0], 0.9)
  assert.ok(!blocked(colliders, PARENT, north[0], north[1]))
  assert.ok(reunited(colliders, north, [22.7, 15.3]))

  // The off-centre baby has a broad normal catch on the nearer (south) side.
  // The parent must still walk around rather than reach across the whole tent.
  const south = advance(colliders, bodies.a, [22.9, 17.2, Math.PI], [0, 1, 0], 0.9)
  assert.ok(!blocked(colliders, PARENT, south[0], south[1]))
  assert.ok(reunited(colliders, south, [22.9, 15.6]))
  assert.equal(reunited(colliders, north, [22.9, 15.6]), false)

  // Ordinary furniture edges and genuinely shallow hiding spots are not
  // rewarded with longer reach merely because the parent cannot fit there.
  for (const [parent, baby] of [
    [[15, 4.2], [15.87, 3.04]],
    [[22.7, 14.4], [22.7, 15.8]],
    [[8.1, 8.9], [9.3, 8.9]],
    [[1.48, 1.5], [0.38, 1.5]]
  ]) {
    assert.ok(!blocked(colliders, PARENT, ...parent))
    assert.ok(!blocked(colliders, BABY, ...baby))
    assert.ok(blocked(colliders, PARENT, ...baby))
    assert.ok(Math.hypot(parent[0] - baby[0], parent[1] - baby[1]) >= reach)
    assert.equal(reunited(colliders, parent, baby), false)
  }
})

// Flood-fill actual reachable floor from the four starting pairs, then
// search nearby parent-reachable cells for an unobstructed catch. A 5 cm
// grid runs with ordinary regression tests; 2.5 cm is a finer optional audit.
test('every baby-reachable refuge has a parent-reachable catch position', () => {
  const step = process.env.FINE_REFUGE_GRID ? 0.025 : 0.05
  const w = Math.round(STORE.w / step) + 1, d = Math.round(STORE.d / step) + 1
  const count = w * d
  function flood(body, role) {
    const free = new Uint8Array(count), seen = new Uint8Array(count), q = []
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++)
        if (!blocked(colliders, body, x * step, z * step)) free[z * w + x] = 1
    for (const start of STARTS) {
      const [x, z] = start[role]
      const i = Math.round(z / step) * w + Math.round(x / step)
      assert.ok(free[i], role + ' start is blocked')
      if (!seen[i]) { seen[i] = 1; q.push(i) }
    }
    for (let n = 0; n < q.length; n++) {
      const i = q[n], x = i % w, z = Math.floor(i / w)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, zz = z + dz, j = zz * w + xx
        if (xx >= 0 && xx < w && zz >= 0 && zz < d && free[j] && !seen[j]) {
          seen[j] = 1; q.push(j)
        }
      }
    }
    return seen
  }
  const parent = flood(PARENT, 'parent'), baby = flood(BABY, 'baby')
  const offsets = [], cells = Math.ceil(refugeReach / step)
  for (let dz = -cells; dz <= cells; dz++)
    for (let dx = -cells; dx <= cells; dx++)
      if (Math.hypot(dx, dz) * step < refugeReach)
        offsets.push([dx, dz, dx * dx + dz * dz])
  offsets.sort((a, b) => a[2] - b[2])
  let refuges = 0, unreachable = 0, normalWitness = 0, extendedRequired = 0, edgeWitness = 0, example
  for (let i = 0; i < count; i++) {
    if (!baby[i] || parent[i]) continue
    refuges++
    const x = i % w, z = Math.floor(i / w)
    const bx = x * step, bz = z * step
    const reachable = ([dx, dz]) => {
      const xx = x + dx, zz = z + dz
      return xx >= 0 && xx < w && zz >= 0 && zz < d && parent[zz * w + xx]
    }
    const catches = ([dx, dz]) => reunited(colliders,
      [(x + dx) * step, (z + dz) * step], [bx, bz])
    const apart = ([dx, dz]) => Math.hypot((x + dx) * step - bx, (z + dz) * step - bz)
    const normal = offsets.find(o => apart(o) < reach && reachable(o) && catches(o))
    // A continuous, unblocked parent footprint can sit on a furniture edge
    // between sampled points. Certify such a normal witness by a short clear
    // walk from an adjacent parent-reachable cell rather than treating the
    // sampling grid itself as the physical limit of the parent.
    function joinedToFloor(ax, az) {
      for (let iz = Math.floor(az / step) - 1; iz <= Math.ceil(az / step) + 1; iz++)
        for (let ix = Math.floor(ax / step) - 1; ix <= Math.ceil(ax / step) + 1; ix++) {
          if (ix < 0 || ix >= w || iz < 0 || iz >= d || !parent[iz * w + ix]) continue
          const px = ix * step, pz = iz * step
          const n = Math.ceil(Math.hypot(px - ax, pz - az) / 0.002)
          let clear = true
          for (let j = 0; j <= n; j++) {
            const t = n ? j / n : 0
            if (blocked(colliders, PARENT, ax + (px - ax) * t, az + (pz - az) * t)) { clear = false; break }
          }
          if (clear) return true
        }
      return false
    }
    const witness = (ax, az) => Math.hypot(ax - bx, az - bz) < reach &&
      !blocked(colliders, PARENT, ax, az) && reunited(colliders, [ax, az], [bx, bz]) && joinedToFloor(ax, az)
    let edge = false
    if (!normal) {
      const [ax, az] = resolve(colliders, PARENT, bx, bz)
      edge = witness(ax, az)
      if (!edge && step > 0.025) {
        for (let iz = Math.ceil((bz - reach) / 0.025); !edge && iz <= Math.floor((bz + reach) / 0.025); iz++)
          for (let ix = Math.ceil((bx - reach) / 0.025); !edge && ix <= Math.floor((bx + reach) / 0.025); ix++)
            edge = witness(ix * 0.025, iz * 0.025)
      }
    }
    const long = o => apart(o) >= reach && reachable(o)
    let found
    if (normal || edge) {
      // Ordinary reach is sufficient to establish catchability. A normal
      // witness need not exclude longer reach where the stance area is too
      // small for practical play; the targeted area tests above pin that rule.
      normalWitness++
      if (edge) edgeWitness++
      found = true
    } else {
      found = offsets.some(o => long(o) && catches(o))
      if (found) extendedRequired++
    }
    if (!found) { unreachable++; example ||= [x * step, z * step] }
  }
  console.log({ step, refuges, normalWitness, extendedRequired, edgeWitness, unreachable })
  assert.ok(extendedRequired > 0 && normalWitness > 0, 'both kinds must exist')
  assert.ok(refuges > 0, 'baby-only space must stay in the game')
  assert.equal(unreachable, 0, `at least one refuge is impossible to catch: ${example}`)
})
