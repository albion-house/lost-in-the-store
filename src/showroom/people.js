// Parent and Baby as the TV draws them. Each stands on y = 0 with its origin
// on the floor and faces +z. The Worker owns where they are: the scene sets
// group.position and group.rotation.y, then calls walk(speed, dt) with the
// ground speed in metres per second, negative when backing away, and
// found(true) when the two meet. toward is where the other one stands.
import { createParent as rigParent } from './parent.js'
import { createBaby as rigBaby } from './baby.js'

export function createParent(THREE) {
  const rig = rigParent(THREE)
  // The rig's own stand-in baby stays out of sight; the real one is in the room.
  rig.hideFloorBaby = true
  const { group } = rig
  let hugging = false
  return {
    group,
    toward: new THREE.Vector3(),
    walk(speed, dt) {
      const heading = group.rotation.y
      // The rig eases its own speed and steps to match. It also moves and
      // turns itself, which the scene undoes straight after this call.
      rig.move(Math.sin(heading) * speed, Math.cos(heading) * speed)
      rig.update(dt)
    },
    found(on) {
      if (on === hugging) return
      hugging = on
      // Arms open, kneeling to the baby's height.
      if (on) rig.play('crouch', { loop: true })
      else rig.stop()
    }
  }
}

export function createBaby(THREE) {
  const rig = rigBaby(THREE, { driven: true })
  let hugging = false
  return {
    group: rig.group,
    toward: rig.lookTarget,
    walk: (speed, dt) => rig.walk(speed, dt),
    found(on) {
      if (on === hugging) return
      hugging = on
      // Sits and reaches up.
      rig.play(on ? 'hug' : 'sit')
    }
  }
}
