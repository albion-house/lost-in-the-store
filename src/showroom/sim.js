// How Parent and Baby move through the showroom. The Worker decides every
// position with these functions. The TV runs the same ones only to draw the
// moments between two answers from the Worker.
import { blocked, resolve, BABY, PARENT, STARTS, STORE } from './kit.js'

// Metres per second in any direction, radians per second of turning at
// most, and the body collision uses. The turn is slow on purpose: a quarter
// turn takes about a second with the look stick held right over.
export const bodies = {
  a: { ...PARENT, speed: 2.7, turn: 1.6 },
  b: { ...BABY, speed: 1.55, turn: 1.6 }
}
// Closer than this, with nothing solid between them, they have found each other.
export const reach = 0.95
// Maximum reach for a refuge the parent otherwise cannot catch from normal range.
export const refugeReach = 1.5
// A phone that goes quiet keeps its last push for this many seconds, then stops.
export const coast = 0.6

const tidy = (n, places) => Math.round(n * 10 ** places) / 10 ** places
const within = n => Math.max(-1, Math.min(1, Number(n) || 0))

// Where a body ends up after holding one push for some seconds. A push is
// [turn, forward, strafe], each from -1 to 1. Heading 0 faces +z and a left
// turn adds to it. Forward and strafe are relative to the heading, strafe to
// the body's right, and never change it. Together they are one direction at
// no more than full speed, so a diagonal is no faster than straight ahead.
// through, when given, hears every place the body passes on the way.
export function advance(colliders, body, [x, z, heading], push, seconds, through) {
  const turn = within(push[0]) * body.turn
  let forward = within(push[1]),
    strafe = within(push[2])
  const size = Math.hypot(forward, strafe)
  if (size > 1) [forward, strafe] = [forward / size, strafe / size]
  forward *= body.speed
  strafe *= body.speed
  for (let left = seconds; left > 1e-6 && (turn || forward || strafe); left -= 0.02) {
    const dt = Math.min(0.02, left)
    heading += turn * dt
    if (!forward && !strafe) continue
    const sin = Math.sin(heading),
      cos = Math.cos(heading)
    const [nx, nz] = resolve(
      colliders,
      body,
      x + (sin * forward - cos * strafe) * dt,
      z + (cos * forward + sin * strafe) * dt
    )
    // Wedged between two things: stay put.
    if (!blocked(colliders, body, nx, nz)) [x, z] = [nx, nz]
    through?.(x, z)
  }
  // Keep the heading within half a turn either way.
  if (Math.abs(heading) > 3.1416) heading = Math.atan2(Math.sin(heading), Math.cos(heading))
  return [tidy(x, 3), tidy(z, 3), tidy(heading, 4)]
}

// The ordinary catch line must be clear at baby height.
function clearCatchLine(colliders, ax, az, bx, bz) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05)
  for (let i = 1; i < steps; i++)
    if (blocked(colliders, { r: 0.01, h: BABY.h },
      ax + (bx - ax) * i / steps, az + (bz - az) * i / steps)) return false
  return true
}

// Only extend the range if there is no nearby parent footprint with a normal
// clear catch. Sample on the same 2.5 cm lattice used for the fine floor audit,
// with an additional resolved-footprint candidate for tight furniture edges.
// Limit the search to relevant local boxes; it runs only for potential long catches.
function normalCatchPosition(colliders, bx, bz) {
  const nearby = colliders.filter(c => c.x0 <= bx + reach + PARENT.r &&
    c.x1 >= bx - reach - PARENT.r && c.z0 <= bz + reach + PARENT.r &&
    c.z1 >= bz - reach - PARENT.r)
  const candidate = (x, z) =>
    x >= PARENT.r && x <= STORE.w - PARENT.r &&
    z >= PARENT.r && z <= STORE.d - PARENT.r &&
    Math.hypot(x - bx, z - bz) < reach &&
    !blocked(nearby, PARENT, x, z) &&
    clearCatchLine(nearby, x, z, bx, bz)
  const [x, z] = resolve(nearby, PARENT, bx, bz)
  if (candidate(x, z)) return true
  const sample = 0.025
  for (let iz = Math.ceil((bz - reach) / sample); iz <= Math.floor((bz + reach) / sample); iz++)
    for (let ix = Math.ceil((bx - reach) / sample); ix <= Math.floor((bx + reach) / sample); ix++)
      if (candidate(ix * sample, iz * sample)) return true
  return false
}

// Within reach, and a baby could crawl the straight line between them. A wall
// keeps them apart; a crawl hole or the space under a table does not.
export function reunited(colliders, [ax, az], [bx, bz]) {
  const apart = Math.hypot(bx - ax, bz - az)
  if (apart >= refugeReach) return false
  if (apart >= reach) {
    // Ordinary floor, including the narrow band beside furniture and walls,
    // retains exactly the same catch distance. True refuges are never permanent.
    if (!blocked(colliders, PARENT, bx, bz) || blocked(colliders, BABY, bx, bz)) return false
    if (!clearCatchLine(colliders, ax, az, bx, bz)) return false
    return !normalCatchPosition(colliders, bx, bz)
  }
  return clearCatchLine(colliders, ax, az, bx, bz)
}

// Each room walks through the four starting pairs, one per round.
export function starts(code, round) {
  const { parent, baby } = STARTS[(Number(code) + round) % STARTS.length]
  return [parent, baby].map(([x, z, degrees]) => [
    x,
    z,
    tidy(degrees * Math.PI / 180, 4)
  ])
}
