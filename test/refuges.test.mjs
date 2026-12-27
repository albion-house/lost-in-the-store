import test from 'node:test'
import assert from 'node:assert/strict'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, reunited, refugeReach } from '../src/showroom/sim.js'
import { blocked, BABY, PARENT, SHORTCUTS, STARTS, STORE } from '../src/showroom/kit.js'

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
  // The teepee is catchable from a corner, not only a 4 cm strip.
  assert.ok(reunited(colliders, [21.75, 14.55], [22.7, 15.3]))
  // Regular open floor keeps the original reach; walls still stop any reach.
  assert.equal(reunited([], [0, 0], [1.2, 0]), false)
  assert.equal(reunited(colliders, [9.6, 5], [10.4, 5]), false)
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
  let refuges = 0, unreachable = 0, example
  for (let i = 0; i < count; i++) {
    if (!baby[i] || parent[i]) continue
    refuges++
    const x = i % w, z = Math.floor(i / w)
    const found = offsets.some(([dx, dz]) => {
      const xx = x + dx, zz = z + dz
      return xx >= 0 && xx < w && zz >= 0 && zz < d && parent[zz * w + xx] &&
        reunited(colliders, [xx * step, zz * step], [x * step, z * step])
    })
    if (!found) { unreachable++; example ||= [x * step, z * step] }
  }
  assert.ok(refuges > 0, 'baby-only space must stay in the game')
  assert.equal(unreachable, 0, `at least one refuge is impossible to catch: ${example}`)
})
