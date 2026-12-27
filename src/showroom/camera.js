// Where the third-person camera stands: behind and above its player, never
// inside a wall or furniture, with a clear line to the player. No three.js
// here, so the tests can walk the camera through the store without a browser.
// A box is { x0, x1, z0, z1, y0, y1 } in metres, as the collision boxes are.

// How each player is framed. focus is the height on the body the camera
// keeps in sight, far the distance it likes, tilt how far above level it
// sits (radians), and tilts the other heights it may take when something is
// in the way: the first that gives a good view wins, so the order is the
// preference. look is the height it aims at and ahead how far in front of
// the player that point is. fov is for the lens.
export const framing = {
  a: { focus: 1.3, far: 3.3, tilt: 0.3, tilts: [0.3, 0.6, 0.9, 1.2, 1.35, 1.45], look: 1.15, ahead: 0.9, fov: 58 },
  b: { focus: 0.26, far: 1.35, tilt: 0.2, tilts: [0.2, 0.07, 0.5, 0.85, 1.2, 1.35, 1.45], look: 0.3, ahead: 0.7, fov: 60 }
}
// The camera keeps this far from every surface, sideways and up or down.
export const margin = { side: 0.115, up: 0.07 }
// It stays this far below the ceiling beams.
export const roof = 3.9

// How far a point can travel from `from` along the unit direction `way`, up
// to `far`, before it comes within the margin of a box. A box the start is
// already inside is passed over: nothing here could move the player out.
export function clear(boxes, from, way, far) {
  let reach = far
  if (way[1] > 1e-6) reach = Math.min(reach, Math.max(0, (roof - from[1]) / way[1]))
  // Exclude distant furniture before allocating per-axis intervals.
  const dx = Math.abs(way[0]) * far + margin.side
  const dz = Math.abs(way[2]) * far + margin.side
  for (const c of boxes) {
    if (c.x0 > from[0] + dx || c.x1 < from[0] - dx ||
        c.z0 > from[2] + dz || c.z1 < from[2] - dz) continue
    let enter = 0,
      leave = reach,
      inside = true
    const sides = [
      [from[0], way[0], c.x0 - margin.side, c.x1 + margin.side],
      [from[1], way[1], c.y0 - margin.up, c.y1 + margin.up],
      [from[2], way[2], c.z0 - margin.side, c.z1 + margin.side]
    ]
    for (const [at, step, low, high] of sides) {
      if (at <= low || at >= high) inside = false
      if (Math.abs(step) < 1e-9) {
        if (at <= low || at >= high) { leave = -1; break }
        continue
      }
      const one = (low - at) / step,
        two = (high - at) / step
      enter = Math.max(enter, Math.min(one, two))
      leave = Math.min(leave, Math.max(one, two))
      if (enter >= leave) break
    }
    if (!inside && enter < leave) reach = Math.min(reach, enter)
  }
  return reach
}

// The unit direction from the player to a camera behind a heading and tilted
// up. Heading 0 faces +z, so behind it is -z.
export const behind = (heading, tilt) => [
  -Math.sin(heading) * Math.cos(tilt),
  Math.sin(tilt),
  -Math.cos(heading) * Math.cos(tilt)
]

// The tilt the camera should move toward for a player at x, z: the first of
// its tilts that keeps most of the liked distance, or else the roomiest.
export function best(boxes, frame, x, z, heading) {
  const from = [x, frame.focus, z]
  let roomiest = frame.tilt,
    most = -1
  for (const tilt of frame.tilts) {
    const room = clear(boxes, from, behind(heading, tilt), frame.far)
    if (room >= frame.far * 0.76) return tilt
    if (room > most + 0.05) { most = room; roomiest = tilt }
  }
  return roomiest
}

// Where the camera stands for a player at x, z: [x, y, z] and how far that is
// from the player. back is how far it would like to be, at most frame.far.
export function stand(boxes, frame, x, z, heading, tilt, back = frame.far) {
  const from = [x, frame.focus, z],
    way = behind(heading, tilt)
  const far = clear(boxes, from, way, back)
  return [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far, far]
}
