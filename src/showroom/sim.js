// How Parent and Baby move through the showroom. The Worker decides every
// position with these functions. The TV runs the same ones only to draw the
// moments between two answers from the Worker.
import { blocked, resolve, BABY, PARENT, STARTS } from './kit.js'

// Metres per second in any direction, radians per second of turning at
// most, and the body collision uses. The turn is slow on purpose: a quarter
// turn takes about a second with the look stick held right over. The stick's
// own response, in stick.js, decides how soon it gets there.
export const bodies = {
  a: { ...PARENT, speed: 2.7, turn: 1.6 },
  b: { ...BABY, speed: 1.55, turn: 1.6 }
}
// How fast a full push on the look stick raises or lowers the gaze, per
// second. The gaze runs from -1, as far down as a player may look, to 1, as
// far up: bottom to top takes about a second, like the turn.
export const tip = 1.9
// Closer than this, with nothing solid between them, they have found each other.
export const reach = 0.95
// A phone that goes quiet keeps its last push for this many seconds, then stops.
export const coast = 0.6

const tidy = (n, places) => Math.round(n * 10 ** places) / 10 ** places
const within = n => Math.max(-1, Math.min(1, Number(n) || 0))

// Where a gaze ends up after holding one push up or down for some seconds.
// It stops at -1 and 1 and stays where it is left.
export const raise = (gaze, lift, seconds) =>
  tidy(within(within(gaze) + within(lift) * tip * seconds), 3)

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
