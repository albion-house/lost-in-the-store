// Parent and Baby as the TV draws them. Each stands on y = 0 with its origin
// on the floor and faces +z. The Worker owns where they are: the scene sets
// group.position and group.rotation.y, then calls walk(speed, dt) with the
// ground speed in metres per second, negative when backing away, and
// found(true) when the two meet. toward is where the other one stands.
// While Parent holds the baby, carry is where the scene draws Baby.
import { createParent as rigParent } from './parent.js'
import { createBaby as rigBaby } from './baby.js'

export function createParent(THREE) {
  const rig = rigParent(THREE)
  const { group } = rig
  // The rig brings a small stand-in baby for its hug. It stays out of sight
  // and lends its place in Parent's arms to the real one.
  const standIn = group.children.find(child => child.isGroup && !child.visible)
  rig.hideFloorBaby = true
  // A plum cardigan in place of the rig's mustard one.
  group.traverse(o => {
    if (o.material?.color?.getHex() === 0xd98a08) {
      o.material.color.set('#7d4f63')
      o.material.sheenColor.set('#d9b3c2')
    }
  })
  const carry = new THREE.Object3D()
  group.add(carry)
  // The hug: kneel, scoop the baby up, stand, twirl, then sway and hold.
  const sway = [3.45, 4.15]
  let clock = -1
  return {
    group,
    toward: new THREE.Vector3(),
    carry: null,
    walk(speed, dt) {
      if (clock < 0) {
        const heading = group.rotation.y
        // The rig eases its own speed and steps to match. It also moves and
        // turns itself, which the scene undoes straight after this call.
        rig.move(Math.sin(heading) * speed, Math.cos(heading) * speed)
        rig.update(dt)
        return
      }
      clock += dt
      rig.move(0, 0)
      if (clock < sway[1]) rig.update(dt)
      else {
        // Past the twirl the clip would set the baby down. Sway back and forth.
        const span = sway[1] - sway[0],
          t = (clock - sway[1]) % (2 * span)
        rig.scrub('hug', sway[1] - (t < span ? t : 2 * span - t))
      }
      carry.position.copy(standIn.position)
      carry.quaternion.copy(standIn.quaternion)
      standIn.visible = false
    },
    found(on) {
      if (on === clock >= 0) return
      clock = on ? 0 : -1
      rig.hideFloorBaby = !on
      this.carry = on ? carry : null
      if (on) rig.play('hug')
      else rig.stop()
    }
  }
}

export function createBaby(THREE) {
  const rig = rigBaby(THREE, { driven: true })
  return {
    group: rig.group,
    toward: rig.lookTarget,
    // low: a roof too low to sit under, or Parent's arms. A baby that stops
    // there keeps its crawling pose.
    walk: (speed, dt, low) =>
      rig.walk(low && Math.abs(speed) < 0.06 ? 0.06 : speed, dt),
    found() {},
    get pose() {
      return rig.state
    }
  }
}
