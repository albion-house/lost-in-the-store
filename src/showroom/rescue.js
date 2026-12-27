// What the Worker does for a room saved under other collision boxes. A
// release that moves furniture can leave a stored player inside a box, or in
// a gap too narrow to leave. The Worker checks each room once per set of
// boxes and moves only a player who cannot move.
import { blocked, roomAt, BABY, PARENT, STARTS, STORE } from './kit.js'
import { advance, refugeReach } from './sim.js'

// A short name for one set of boxes and bodies. A room keeps the name it was
// last checked under, so the check runs again only when either changes.
export function stamp(colliders) {
  const text = JSON.stringify([colliders, PARENT, BABY])
  let hash = 2166136261
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(36)
}

// A stored place is rounded to the millimetre, so a body touching a box can
// read as a hair inside it. Deeper than this is inside.
const slack = 0.005

// Whether a body here cannot play on: it is off the floor, it overlaps a box,
// or no push in any direction moves it.
export function stuck(colliders, body, [x, z]) {
  if (!(x >= 0 && x <= STORE.w && z >= 0 && z <= STORE.d)) return true
  if (blocked(colliders, { r: body.r - slack, h: body.h }, x, z)) return true
  for (let i = 0; i < 8; i++) {
    const [nx, nz] = advance(colliders, body, [x, z, i * Math.PI / 4], [0, 1, 0], 0.3)
    if (Math.hypot(nx - x, nz - z) > 0.05) return false
  }
  return true
}

// Every place, a step apart, that Parent can walk to from where a round
// starts. Baby fits wherever Parent does, so either can stand on any of them
// and walk away, and Parent can walk up to a Baby set down on one. Worked out
// the first time someone needs moving, then kept.
const step = 0.1
const floors = new WeakMap()
export function floor(colliders) {
  if (floors.has(colliders)) return floors.get(colliders)
  const wide = Math.round(STORE.w / step) + 1,
    deep = Math.round(STORE.d / step) + 1
  const seen = new Uint8Array(wide * deep)
  const places = []
  const queue = STARTS.map(({ parent: [x, z] }) => [Math.round(x / step), Math.round(z / step)])
  while (queue.length) {
    const [i, j] = queue.pop()
    if (i < 0 || j < 0 || i >= wide || j >= deep || seen[j * wide + i]) continue
    seen[j * wide + i] = 1
    const x = Math.round(i * step * 10) / 10,
      z = Math.round(j * step * 10) / 10
    if (blocked(colliders, PARENT, x, z)) continue
    places.push([x, z])
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1])
  }
  floors.set(colliders, places)
  return places
}

// Both players as they should stand under these boxes. A player who can
// move comes back as the same array. A stuck one keeps everything but x and
// z, which become the nearest place on the floor that is out of the other
// player's reach, so being moved never ends the round by itself. A place in
// the room they were in comes first, however near the floor through a wall.
export function rescue(colliders, bodies, a, b) {
  const poses = { a, b }
  for (const [who, other] of ['ab', 'ba']) {
    if (!stuck(colliders, bodies[who], poses[who])) continue
    const [ox, oz] = poses[other]
    const x = Number.isFinite(poses[who][0]) ? poses[who][0] : STORE.w / 2,
      z = Number.isFinite(poses[who][1]) ? poses[who][1] : STORE.d / 2
    const room = roomAt(x, z)
    let best,
      near = Infinity
    for (const [fx, fz] of floor(colliders)) {
      const far = (fx - x) ** 2 + (fz - z) ** 2 + (roomAt(fx, fz) === room ? 0 : 1e6)
      if (far < near && !(Math.hypot(fx - ox, fz - oz) < refugeReach)) {
        best = [fx, fz]
        near = far
      }
    }
    if (best) poses[who] = [...best, ...poses[who].slice(2)]
  }
  return [poses.a, poses.b]
}
