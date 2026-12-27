// Seconds since Baby opened the gate. The Worker owns that clock and the
// pickups. The TV can interpolate the same three short, independent crawls
// without writing an NPC position to D1 on every frame.
import { blocked, PARENT } from './kit.js'
import { reach, reunited } from './sim.js'

export const pen = [10.9, 15.45]
export const duration = 15, pickup = 1.65
export const atGate = (x, z) => x >= 10.25 && x < 12.2 && Math.abs(z - pen[1]) < 1.14

// [seconds, x, z]. Spread out first, stop to look around, then explore.
// Each starts on a separate part of the mat. A held child resumes where
// they stopped, even if a screen joins partway through.
const paths = [
  [[0,11,14.9], [1.45,12.4,13.6], [2.5,12.4,13.6], [4,13.3,12.4], [7,10.9,12.4], [8,10.9,12.4], [11,12.9,14.1], [15,10.8,13.5]],
  [[0,11,15.45], [0.35,11,15.45], [1.25,12.05,14.85], [2.25,13.2,15.45], [3,13.2,15.45], [5,13,17.5], [8,15.6,18.2], [9,15.6,18.2], [12,13.2,17.8], [15,13.1,14.9]],
  [[0,11,16], [0.18,11,16], [2,11.6,18.1], [3.5,11.6,18.1], [6,12.1,16.1], [8,11,14.6], [10,11,14.6], [13,11.3,17.4], [15,12.7,18.4]]
]
export const count = paths.length

export function crawl(id, age, caught) {
  const held = caught !== undefined && age >= caught && age < caught + pickup
  if (caught !== undefined) age -= Math.max(0, Math.min(pickup, age - caught))
  const path = paths[id]
  let i = 1
  while (i < path.length - 1 && path[i][0] < age) i++
  const [start, x, z] = path[i - 1], [end, tx, tz] = path[i]
  const t = Math.max(0, Math.min(1, (age - start) / (end - start)))
  const dx = tx - x, dz = tz - z
  return {
    x: x + dx * t, z: z + dz * t,
    heading: dx || dz ? Math.atan2(dx, dz) : Math.PI / 2,
    speed: held ? 0 : Math.hypot(dx, dz) / (end - start)
  }
}

// If a future layout puts furniture across a crawl, keep the gate shut.
// Check once per set of boxes, including the full adult footprint.
const checked = new WeakMap()
export function safePaths(boxes) {
  if (!checked.has(boxes)) {
    const body = { ...PARENT, r: PARENT.r + 0.02 }
    const clear = paths.every((_, id) => {
      for (let i = 0; i <= duration * 40; i++) {
        const { x, z } = crawl(id, i / 40)
        if (blocked(boxes, body, x, z)) return false
      }
      return true
    })
    checked.set(boxes, clear)
  }
  return checked.get(boxes)
}

// A short grace period at the gate and after every release prevents a
// crowd from locking Parent in place. Never pick up the same child twice.
export function mistake(boxes, parent, age, picks, from) {
  const last = picks.at(-1)
  if (parent[0] < 9.8 || parent[0] > 16.6 || parent[1] < 11.4 || parent[1] > 19.4) return
  if (age < 0.7 || age > duration - pickup || (last && age < last.at + pickup + 2)) return
  let nearest = reach, choice
  for (let id = 0; id < count; id++) {
    if (picks.some(p => p.id === id)) continue
    const { x, z } = crawl(id, age)
    const d = Math.hypot(x - parent[0], z - parent[1])
    if (from && d >= Math.hypot(x - from[0], z - from[1])) continue
    if (d < nearest && reunited(boxes, parent, [x, z])) {
      nearest = d
      choice = { id, at: age }
    }
  }
  return choice
}
