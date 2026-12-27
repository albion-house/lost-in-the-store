// Furniture that plays back. A baby who crawls onto one is tossed, gently,
// to another part of the room. The Worker decides the launch and the landing;
// the TV only draws them. Parent never sets one off.
// at is [x, z] where the piece stands and faces is its heading in degrees.
// near is the patch of floor [x0, z0, x1, z1] where a crawling baby sets it
// off: the piece itself and a step around it, so the baby is thrown before
// crawling into it. Like the breakables, a piece has no collision box. seat is
// [x, y, z] where the baby is thrown from. lands lists places to come down,
// best first, and peak is how high the baby goes, in metres.
export const traps = [
  {
    id: 'recliner',
    name: 'springy recliner',
    at: [9.35, 3.6],
    faces: -90,
    near: [8.45, 3.0, 9.85, 4.2],
    seat: [9.2, 0.5, 3.6],
    lands: [[4.6, 5.0], [6.0, 5.0], [7.6, 4.9]],
    peak: 1.9
  },
  // The pouf drops the baby beside the tower of blocks, which then falls.
  {
    id: 'pouf',
    name: 'bouncy pouf',
    at: [23.6, 13.2],
    faces: 0,
    near: [22.95, 12.55, 24.25, 13.85],
    seat: [23.6, 0.42, 13.2],
    lands: [[26.2, 13.3], [25.4, 12.4]],
    peak: 1.3
  }
]

// Seconds: the piece winds up, the baby flies, then sits giggling. busy is
// all three, when the baby's phone moves nothing. A piece that has fired
// waits out rearm before it fires again.
export const windup = 0.7,
  flight = 1.3,
  giggle = 2.4,
  busy = windup + flight + giggle,
  rearm = 6

// The piece a baby at x, z has just set off.
export const sprung = (x, z) =>
  traps.find(({ near: [x0, z0, x1, z1] }) => x > x0 && x < x1 && z > z0 && z < z1)

// Where the piece throws to: the first of its places where fits(x, z) says a
// grown-up could stand, so the baby never lands in furniture, in a wall or
// somewhere Parent cannot follow.
export const landing = (trap, fits) => trap.lands.find(([x, z]) => fits(x, z))

const smooth = k => k * k * (3 - 2 * k)
// The baby t seconds after setting a piece off at from, thrown to to: where
// it is, how high, and which part of the ride this is.
export function ride(trap, [fx, fz], [tx, tz], t) {
  const [sx, sy, sz] = trap.seat
  if (t < windup) {
    // Scooped up onto the seat.
    const k = smooth(Math.max(0, t) / windup)
    return { part: 'windup', x: fx + (sx - fx) * k, y: sy * k, z: fz + (sz - fz) * k }
  }
  if (t < windup + flight) {
    const k = (t - windup) / flight
    return {
      part: 'flight',
      x: sx + (tx - sx) * k,
      y: sy * (1 - k) + trap.peak * 4 * k * (1 - k),
      z: sz + (tz - sz) * k
    }
  }
  // Down, with two small bounces.
  const s = t - windup - flight
  return { part: 'giggle', x: tx, y: 0.2 * Math.abs(Math.sin(s * 9)) * Math.exp(-s * 3.5), z: tz }
}
