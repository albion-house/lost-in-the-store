// The breakable things as the TV draws them: built in code, standing until
// the Worker says they fell, then tumbling once and staying down.
import { breakables } from './breakables.js'

export function createProps(THREE, flat) {
  const group = new THREE.Group()
  const things = new Map()
  // A piece of a thing: where it rests when whole and where it ends up.
  const piece = (thing, object, fallen, turned = [0, 0, 0], delay = 0, hop = 0) => {
    thing.holder.add(object)
    thing.pieces.push({
      object,
      from: [object.position.clone(), object.quaternion.clone()],
      to: [
        new THREE.Vector3(...fallen),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turned))
      ],
      delay,
      hop
    })
  }
  const solid = (geometry, color, x = 0, y = 0, z = 0, extra) => {
    const mesh = new THREE.Mesh(geometry, flat(color, extra))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const cylinder = (top, bottom, height) =>
    new THREE.CylinderGeometry(top, bottom, height, 20)
  // Parts that fall as one, hinged at the floor.
  const standing = parts => {
    const whole = new THREE.Group()
    whole.add(...parts)
    return whole
  }
  const make = {
    // Eight plates slide off the table one after another, top plate first.
    plates(thing, drop) {
      for (let i = 0; i < 8; i++)
        piece(
          thing,
          solid(cylinder(0.13, 0.1, 0.018), i % 2 ? '#e6b8a0' : '#f7f0e4', 0, 0.009 + i * 0.02, 0),
          [-0.75 - 0.09 * (i % 4), 0.012 - drop + (i > 5 ? 0.02 : 0), (i - 3.5) * 0.17],
          [0.25 * (i % 3 - 1), i, 0.2 * (i % 2)],
          (7 - i) * 0.09,
          0.12
        )
    },
    vase(thing, drop) {
      piece(
        thing,
        standing([
          solid(cylinder(0.05, 0.1, 0.34), '#6d4a5c', 0, 0.17, 0),
          solid(cylinder(0.07, 0.05, 0.1), '#6d4a5c', 0, 0.39, 0)
        ]),
        [0.1, 0.09 - drop, 0.7],
        [Math.PI / 2, 0.4, 0],
        0,
        0.1
      )
    },
    lamp(thing) {
      piece(
        thing,
        standing([
          solid(cylinder(0.17, 0.19, 0.04), '#573a29', 0, 0.02, 0),
          solid(cylinder(0.018, 0.018, 1.45), '#573a29', 0, 0.75, 0),
          solid(cylinder(0.11, 0.21, 0.28), '#fff0cf', 0, 1.56, 0, {
            emissive: '#ffd9a0',
            emissiveIntensity: 0.9
          })
        ]),
        [0, 0.06, 0],
        [0, 0, -Math.PI / 2 + 0.07]
      )
    },
    plant(thing) {
      const leaves = [0, 1, 2, 3, 4].map(i =>
        solid(
          new THREE.SphereGeometry(0.17, 12, 10),
          i % 2 ? '#5c8f58' : '#6fa06a',
          Math.cos(i * 1.9) * 0.13,
          0.86 + (i % 3) * 0.14,
          Math.sin(i * 1.9) * 0.13
        )
      )
      piece(
        thing,
        standing([
          solid(cylinder(0.17, 0.13, 0.28), '#c8643f', 0, 0.14, 0),
          solid(cylinder(0.025, 0.035, 0.6), '#7a5239', 0, 0.56, 0),
          ...leaves
        ]),
        [0, 0.12, 0],
        [Math.PI / 2 - 0.1, 0, 0]
      )
    },
    blocks(thing) {
      const colours = ['#c8643f', '#8da583', '#6d4a5c', '#e6b8a0', '#f7f0e4', '#8da583']
      colours.forEach((colour, i) =>
        piece(
          thing,
          solid(new THREE.BoxGeometry(0.14, 0.14, 0.14), colour, (i % 2) * 0.02, 0.07 + i * 0.14, 0),
          [Math.cos(i * 1.1) * (0.25 + 0.09 * i), 0.07, Math.sin(i * 1.1) * (0.25 + 0.09 * i)],
          [0, i * 0.7, (i % 2) * Math.PI / 2],
          (5 - i) * 0.05,
          0.1
        )
      )
    }
  }
  for (const { id, at } of breakables) {
    const thing = { holder: new THREE.Group(), pieces: [], fell: false, time: 0 }
    thing.holder.position.set(...at)
    make[id](thing, at[1])
    group.add(thing.holder)
    things.set(id, thing)
  }
  // Lands with one small bounce.
  const land = u =>
    u < 0.7 ? (u / 0.7) ** 2 : 1 - 0.12 * Math.sin((u - 0.7) / 0.3 * Math.PI)
  const pose = thing => {
    for (const { object, from, to, delay, hop } of thing.pieces) {
      const u = Math.min(1, Math.max(0, (thing.time - delay) / 0.7))
      const k = land(u)
      object.position.lerpVectors(from[0], to[0], k)
      object.position.y += hop * Math.sin(Math.min(1, u) * Math.PI)
      object.quaternion.slerpQuaternions(from[1], to[1], k)
    }
  }
  return {
    group,
    // The ids that have fallen. settled draws them already down, as after a
    // reload; a list without an id stands that thing up again for a new round.
    set(broke, settled) {
      for (const [id, thing] of things) {
        const fell = broke.includes(id)
        if (fell === thing.fell) continue
        thing.fell = fell
        thing.time = fell && settled ? 9 : 0
        pose(thing)
      }
    },
    update(dt) {
      for (const thing of things.values())
        if (thing.fell && thing.time < 3) {
          thing.time += dt
          pose(thing)
        }
    }
  }
}
