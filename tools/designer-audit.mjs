// Offline designer diagnostics, using the game's own collision and catch rules.
// No game state, live room data, or network.
import { blocked, resolve, BABY, PARENT, STARTS, STORE, roomAt } from '../src/showroom/kit.js'
import * as sim from '../src/showroom/sim.js'

export const reach = sim.reach
export const refugeReach = sim.refugeReach ?? reach
export const practicalReach = sim.practicalReach ?? null
export const practicalCatchArea = sim.practicalCatchArea ?? null
export const supportsPractical = practicalReach !== null && practicalCatchArea !== null
export const CLASS = Object.freeze({ NEITHER: 0, BOTH: 1, NORMAL: 2, EXTENDED: 3, UNREACHABLE: 4, PARENT_ONLY: 5, EXTENDED_AVAILABLE: 6 })
export const PATCH = Object.freeze({ NONE: 0, BROAD: 1, CRAMPED: 2 })
export const PATCH_NAMES = Object.freeze(['Not applicable','Practical normal stance','Cramped normal stance'])
export const NAMES = Object.freeze([
  'No reachable floor', 'Both can reach', 'Baby only • normal only',
  'Baby only • extended required', 'Uncatchable', 'Parent only', 'Baby only • extended available'
])
const { reunited } = sim

// The CLI uses the same fine 2.5 cm lattice as the refuge regression.
// An alternate step supports small synthetic test fixtures.
export function auditFloor({ colliders, store = STORE, starts = STARTS, roomFor = roomAt, step = 0.025 }) {
  if (!Number.isFinite(step) || step <= 0 ||
      !Number.isFinite(store.w) || !Number.isFinite(store.d) ||
      store.w <= 0 || store.d <= 0)
    throw Error('Invalid diagnostic dimensions or sample size')
  if (Math.abs(Math.round(store.w / step) * step - store.w) > 1e-8 ||
      Math.abs(Math.round(store.d / step) * step - store.d) > 1e-8)
    throw Error('Store dimensions must divide by the audit sample size')

  const w = Math.round(store.w / step) + 1
  const d = Math.round(store.d / step) + 1
  const count = w * d
  const inGrid = (x, z) => x >= 0 && x < w && z >= 0 && z < d

  function flood(body, role) {
    const free = new Uint8Array(count)
    const seen = new Uint8Array(count)
    const queue = []
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++)
        if (!blocked(colliders, body, x * step, z * step)) free[z * w + x] = 1

    // Starting poses are fixed design positions, not live player locations.
    for (const start of starts) {
      const [x, z] = start[role]
      if (!Number.isFinite(x) || !Number.isFinite(z) ||
          x < 0 || x > store.w || z < 0 || z > store.d)
        throw Error('Out-of-bounds ' + role + ' start')
      // Validate the actual pose before snapping to the sampling lattice. A
      // blocked off-grid start can otherwise round to a free cell.
      if (blocked(colliders, body, x, z)) throw Error('Blocked ' + role + ' start')
      const i = Math.round(z / step) * w + Math.round(x / step)
      if (!free[i]) throw Error('Rounded ' + role + ' start is blocked on the audit grid')
      if (!seen[i]) { seen[i] = 1; queue.push(i) }
    }
    if (!queue.length) throw Error('No design starts for ' + role)
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], x = i % w, z = Math.floor(i / w)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, zz = z + dz, j = zz * w + xx
        if (inGrid(xx, zz) && free[j] && !seen[j]) {
          seen[j] = 1
          queue.push(j)
        }
      }
    }
    return { seen, free }
  }

  const {seen: parent} = flood(PARENT, 'parent')
  const {seen: baby} = flood(BABY, 'baby')
  const offsets = [], cells = Math.ceil(refugeReach / step)
  for (let dz = -cells; dz <= cells; dz++)
    for (let dx = -cells; dx <= cells; dx++)
      if (Math.hypot(dx, dz) * step < refugeReach)
        offsets.push([dx, dz, dx * dx + dz * dz])
  offsets.sort((a, b) => a[2] - b[2])

  // An exact resolved footprint may lie between lattice points. Verify its
  // connection to a sampled reachable parent position with a short 2 mm walk.
  function joinedToFloor(ax, az) {
    for (let iz = Math.floor(az / step) - 1; iz <= Math.ceil(az / step) + 1; iz++)
      for (let ix = Math.floor(ax / step) - 1; ix <= Math.ceil(ax / step) + 1; ix++) {
        if (!inGrid(ix, iz) || !parent[iz * w + ix]) continue
        const px = ix * step, pz = iz * step
        const n = Math.ceil(Math.hypot(px - ax, pz - az) / 0.002)
        let clear = true
        for (let j = 0; j <= n; j++) {
          const t = n ? j / n : 0
          if (blocked(colliders, PARENT, ax + (px - ax) * t, az + (pz - az) * t)) {
            clear = false
            break
          }
        }
        if (clear) return true
      }
    return false
  }

  const state = new Uint8Array(count), stats = new Array(NAMES.length).fill(0)
  const practical = new Uint8Array(count), practicalStats = new Array(PATCH_NAMES.length).fill(0)
  const roomStats = Object.create(null), roomBounds = Object.create(null)
  let edgeCount = 0
  for (let i = 0; i < count; i++) {
    const x = i % w, z = Math.floor(i / w), bx = x * step, bz = z * step
    // The far outer boundary is a grid sample, not a department.
    const room = bx < store.w && bz < store.d ? roomFor(bx, bz) : null
    const rs = room === null ? null : (roomStats[room] ??= new Array(NAMES.length).fill(0))
    if (room !== null) {
      const b = roomBounds[room] ??= { x0: bx, x1: bx, z0: bz, z1: bz }
      b.x0 = Math.min(b.x0, bx)
      b.x1 = Math.max(b.x1, bx)
      b.z0 = Math.min(b.z0, bz)
      b.z1 = Math.max(b.z1, bz)
    }

    let value = CLASS.NEITHER
    if (parent[i]) value = baby[i] ? CLASS.BOTH : CLASS.PARENT_ONLY
    else if (baby[i]) {
      // All candidate lines and footprints lie inside this local rectangle.
      // This broad-phase filter preserves the actual shared reunited() rule.
      const radius=refugeReach+PARENT.r
      const nearby=colliders.filter(c=>c.x0<=bx+radius&&c.x1>=bx-radius&&c.z0<=bz+radius&&c.z1>=bz-radius)
      const reachable = ([dx, dz]) => {
        const xx = x + dx, zz = z + dz
        return inGrid(xx, zz) && parent[zz * w + xx]
      }
      const apart = ([dx, dz]) => Math.hypot((x + dx) * step - bx, (z + dz) * step - bz)
      const catches = ([dx, dz]) =>
        reunited(nearby, [(x + dx) * step, (z + dz) * step], [bx, bz])
      let normal = offsets.some(o => apart(o) < reach && reachable(o) && catches(o))
      if (!normal) {
        const [ax, az] = resolve(colliders, PARENT, bx, bz)
        normal = Math.hypot(ax - bx, az - bz) < reach &&
          !blocked(colliders, PARENT, ax, az) &&
          reunited(nearby, [ax, az], [bx, bz]) && joinedToFloor(ax, az)
        if (normal) edgeCount++
      }

      // This overlay measures the runtime's practical normal stance criterion
      // with the same fixed 2.5cm lattice and bounds. It deliberately uses free
      // parent footprints, not flood-reachable ones, matching the sim's local
      // predicate. The actual extended catch witness below must be reachable.
      // No practical overlay is drawn on old checkouts without these exports.
      let broad = false
      if (supportsPractical) {
        const sample=0.025, needed=Math.ceil(practicalCatchArea/(sample*sample))
        let clear=0
        for (let iz=Math.ceil((bz-practicalReach)/sample); !broad&&iz<=Math.floor((bz+practicalReach)/sample); iz++)
          for (let ix=Math.ceil((bx-practicalReach)/sample); !broad&&ix<=Math.floor((bx+practicalReach)/sample); ix++) {
            const ax=ix*sample, az=iz*sample
            if (ax<PARENT.r||az<PARENT.r||ax>store.w-PARENT.r||az>store.d-PARENT.r||
                Math.hypot(ax-bx,az-bz)>=practicalReach||blocked(nearby,PARENT,ax,az)) continue
            if (reunited(nearby,[ax,az],[bx,bz]) && ++clear>=needed) broad=true
          }
        practical[i]=broad?PATCH.BROAD:PATCH.CRAMPED
      }

      // A normal witness and an extended witness can now coexist. Report both
      // explicitly. For the older strict refuge rule any normal witness
      // excludes extension; on the practical rule only a broad patch does.
      const mayExtend=refugeReach>reach && (supportsPractical ? !broad : !normal)
      const extended=mayExtend && offsets.some(o=>apart(o)>=reach&&reachable(o)&&catches(o))
      if (extended) value=normal?CLASS.EXTENDED_AVAILABLE:CLASS.EXTENDED
      else value=normal?CLASS.NORMAL:CLASS.UNREACHABLE
    }
    state[i] = value
    stats[value]++
    practicalStats[practical[i]]++
    if (rs) rs[value]++
  }
  return { step, w, d, state, stats, practical, practicalStats, edgeCount, roomStats, roomBounds, reach, refugeReach, practicalReach, practicalCatchArea, supportsPractical }
}

