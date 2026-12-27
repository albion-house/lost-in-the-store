// The springy furniture as the TV draws it, built in code. A piece sits
// quietly until the Worker says the baby set it off. Then it trembles and
// squashes, springs open, throws the baby, and stays sprung for the round.
import { busy, flight, ride, traps, windup } from './traps.js'

export function createSprings(THREE, flat) {
  const group = new THREE.Group()
  const solid = (geometry, color, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, flat(color))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
  const pivot = (x, y, z, ...parts) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.add(...parts)
    return g
  }
  // A coil that shows when the seat pops up.
  const coil = (radius, y) => {
    const rings = new THREE.Group()
    for (let i = 0; i < 4; i++) {
      const ring = solid(new THREE.TorusGeometry(radius, 0.018, 6, 18), '#c9c2b6', 0, i * 0.05, 0)
      ring.rotation.x = Math.PI / 2 + (i % 2 ? 0.12 : -0.12)
      rings.add(ring)
    }
    rings.position.y = y
    return rings
  }
  // Each maker returns pose(t, sprung): t is seconds since the piece was set
  // off, or null when it is at rest, and sprung says it has fired this round.
  const make = {
    recliner(holder) {
      const wood = '#573a29', cloth = '#b5654a', trim = '#f1e6d4'
      holder.add(solid(box(0.8, 0.16, 0.8), wood, 0, 0.08, 0))
      const spring = coil(0.2, 0.17)
      const seat = pivot(0, 0.2, 0,
        solid(box(0.62, 0.2, 0.62), cloth, 0, 0.1, 0.03),
        solid(box(0.64, 0.03, 0.64), trim, 0, 0.215, 0.03))
      const arms = [-0.37, 0.37].map(x => solid(box(0.13, 0.4, 0.8), cloth, x, 0.36, 0))
      const back = pivot(0, 0.36, -0.3,
        solid(box(0.62, 0.62, 0.16), cloth, 0, 0.31, -0.02),
        solid(box(0.4, 0.2, 0.05), trim, 0, 0.42, 0.07))
      const foot = pivot(0, 0.36, 0.38, solid(box(0.58, 0.08, 0.4), cloth, 0, 0, 0.2))
      holder.add(spring, seat, ...arms, back, foot)
      return (t, sprung) => {
        // Folded, the footrest hangs down the front. Sprung, it sticks out.
        let up = sprung ? 0.07 : 0, lean = sprung ? 0.16 : 0, out = sprung ? 1 : 0, shake = 0, squash = 0
        if (t !== null && t < windup) {
          const k = t / windup
          up -= 0.06 * k
          lean = lean + (0.42 - lean) * k
          shake = k
          squash = 0.1 * k
        } else if (t !== null) {
          const s = t - windup, ring = Math.exp(-s * 3)
          up = 0.07 + 0.26 * ring * Math.cos(s * 17)
          lean = 0.16 - 0.55 * Math.exp(-s * 4) * Math.cos(s * 13)
          out = Math.min(1, s / 0.1) + 0.25 * ring * Math.sin(s * 21)
        }
        seat.position.y = 0.2 + up
        spring.scale.y = Math.max(0.2, (0.03 + up + 0.03) / 0.18)
        back.rotation.x = -lean
        foot.rotation.x = (1 - out) * Math.PI / 2 - out * 0.12
        holder.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6)
        holder.position.x = holder.userData.x + Math.sin(t * 71) * 0.012 * shake
        holder.position.z = holder.userData.z + Math.cos(t * 83) * 0.012 * shake
      }
    },
    pouf(holder) {
      const body = pivot(0, 0, 0,
        solid(new THREE.CylinderGeometry(0.28, 0.25, 0.36, 20), '#7d4f63', 0, 0.18, 0),
        solid(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 20), '#f1e6d4', 0, 0.2, 0),
        solid(new THREE.SphereGeometry(0.05, 10, 8), '#f1e6d4', 0, 0.37, 0))
      const spring = coil(0.12, 0.02)
      holder.add(spring, body)
      return (t, sprung) => {
        // Sprung, it sits askew on its coil.
        let tall = 1, up = sprung ? 0.09 : 0, tip = sprung ? 0.2 : 0
        if (t !== null && t < windup) {
          const k = t / windup
          tall = 1 - 0.45 * k
          up *= 1 - k
          tip *= 1 - k
        } else if (t !== null) {
          const s = t - windup, ring = Math.exp(-s * 3.5)
          tall = 1 + 0.5 * ring * Math.cos(s * 20)
          up = 0.09 + 0.2 * ring * Math.abs(Math.cos(s * 10))
          tip = 0.2 * (1 - ring)
        }
        body.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall))
        body.position.y = up
        body.rotation.z = tip
        spring.scale.y = Math.max(0.1, up / 0.15)
      }
    }
  }
  const pieces = traps.map(trap => {
    const holder = new THREE.Group()
    holder.position.set(trap.at[0], 0, trap.at[1])
    holder.userData = { x: trap.at[0], z: trap.at[1] }
    holder.rotation.y = trap.faces * Math.PI / 180
    group.add(holder)
    const pose = make[trap.id](holder)
    pose(null, false)
    return { trap, pose }
  })
  let now, fired = []
  return {
    group,
    // fly is the Worker's [id, from x, from z, seconds since], with the baby
    // already standing where it will land. sprung lists what has fired.
    hear(fly, sprung, [x, z]) {
      fired = sprung
      now = fly && { id: fly[0], from: [fly[1], fly[2]], to: [x, z], t: fly[3], heard: performance.now() }
    },
    // Draws every piece, and returns where the baby is on its ride, if any:
    // x, y, z, a lean in radians and the part of the ride.
    update() {
      const t = now ? now.t + (performance.now() - now.heard) / 1000 : null
      for (const { trap, pose } of pieces)
        pose(now?.id === trap.id ? t : null, fired.includes(trap.id))
      if (t === null || t >= busy) return null
      const trap = traps.find(({ id }) => id === now.id)
      const at = ride(trap, now.from, now.to, t)
      const k = (t - windup) / flight
      return { ...at, lean: at.part === 'flight' ? -0.55 * Math.sin(k * Math.PI) : 0 }
    }
  }
}
