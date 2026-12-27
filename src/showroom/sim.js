// How Parent and Baby move through the showroom. The Worker decides every
// position with these functions. The TV runs the same ones only to draw the
// moments between two answers from the Worker.
import { blocked, resolve, BABY, PARENT, STARTS } from './kit.js'

// Metres per second, radians per second, and the body collision uses.
export const bodies = {
  a: { ...PARENT, speed: 2.7, turn: 2.3 },
  b: { ...BABY, speed: 1.55, turn: 2.5 }
}
// Closer than this, with nothing solid between them, they have found each other.
export const reach = 0.95
// A phone that goes quiet keeps its last push for this many seconds, then stops.
export const coast = 0.6

const tidy = (n, places) => Math.round(n * 10 ** places) / 10 ** places

// Where a body ends up after holding one push for some seconds. turn and
// forward run from -1 to 1. Heading 0 faces +z and a left turn adds to it.
// through, when given, hears every place the body passes on the way.
export function advance(colliders, body, [x, z, heading], turn, forward, seconds, through) {
  const speed = forward * body.speed * (forward < 0 ? 0.6 : 1)
  for (let left = seconds; left > 1e-6 && (turn || speed); left -= 0.02) {
    const dt = Math.min(0.02, left)
    heading += turn * body.turn * dt
    if (!speed) continue
    const [nx, nz] = resolve(
      colliders,
      body,
      x + Math.sin(heading) * speed * dt,
      z + Math.cos(heading) * speed * dt
    )
    // Wedged between two things: stay put.
    if (!blocked(colliders, body, nx, nz)) [x, z] = [nx, nz]
    through?.(x, z)
  }
  // Keep the heading within half a turn either way.
  if (Math.abs(heading) > 3.1416) heading = Math.atan2(Math.sin(heading), Math.cos(heading))
  return [tidy(x, 3), tidy(z, 3), tidy(heading, 4)]
}

// Within reach, and a baby could crawl the straight line between them. A wall
// keeps them apart; a crawl hole or the space under a table does not.
export function reunited(colliders, [ax, az], [bx, bz]) {
  const apart = Math.hypot(bx - ax, bz - az)
  if (apart >= reach) return false
  const steps = Math.ceil(apart / 0.05)
  for (let i = 1; i < steps; i++)
    if (
      blocked(
        colliders,
        { r: 0.01, h: BABY.h },
        ax + (bx - ax) * i / steps,
        az + (bz - az) * i / steps
      )
    )
      return false
  return true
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
