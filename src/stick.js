// How the phone's looking stick reads a thumb. No page here, so the tests
// can sweep the stick from its middle to its rim.

// A thumb resting this near the middle does nothing: a fraction of the way
// from the middle to the rim.
export const dead = 0.12
// How much of the response is the square of the push. The rest follows the
// push itself, so the stick answers all the way out, gently near the middle
// and with no sudden rush at the rim.
export const curve = 0.45
// A push mostly one way ignores this much wander the other way, so turning
// does not nudge the view up or down, nor looking up turn it.
export const stray = 0.18

// What a thumb at x, y asks for, as [right, down], each from -1 to 1. x and
// y run from -1 to 1 across the stick with 0, 0 its middle; past the rim
// counts as the rim. The answer grows from nothing at the dead zone's edge.
export function aim(x, y) {
  const size = Math.hypot(x, y)
  const push = Math.max(0, Math.min(1, size) - dead) / (1 - dead)
  if (!push) return [0, 0]
  const pull = ((1 - curve) * push + curve * push * push) / size
  const along = (one, other) =>
    Math.sign(one) * Math.max(0, Math.abs(one) - stray * Math.abs(other)) / (1 - stray)
  // Keep the whole answer inside the rim: a diagonal is no stronger than straight.
  const right = along(x, y),
    down = along(y, x),
    reach = Math.max(1, Math.hypot(right, down) / size)
  return [(right * pull) / reach, (down * pull) / reach]
}
