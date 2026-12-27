// The reunion's party: plump hearts that float up either side of the hug and
// a little paper confetti that pops overhead and flutters to the floor.
// Built in code. The scene says when the hug is on and where it is.

const HEARTS = 12
const PAPER = 80
// Seconds into the hug that confetti pops: as they meet, and after the twirl.
const POPS = [0.25, 3.5]

export function createParty(THREE, { calm = false } = {}) {
  const group = new THREE.Group()
  group.visible = false
  let seed = 20261226
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * rand()

  // One heart, a metre tall before scaling, puffed out like a cushion.
  const outline = new THREE.Shape()
  outline.moveTo(0, -0.42)
  outline.bezierCurveTo(-0.24, -0.2, -0.56, 0.02, -0.56, 0.26)
  outline.bezierCurveTo(-0.56, 0.5, -0.2, 0.6, 0, 0.3)
  outline.bezierCurveTo(0.2, 0.6, 0.56, 0.5, 0.56, 0.26)
  outline.bezierCurveTo(0.56, 0.02, 0.24, -0.2, 0, -0.42)
  const plump = new THREE.ExtrudeGeometry(outline, {
    depth: 0.08, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 6, curveSegments: 20
  })
  plump.center()
  const paints = ['#ff8f84', '#ffb9a6', '#f0705c', '#ffd2c2'].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.28 })
  )
  const hearts = []
  for (let i = 0; i < HEARTS; i++) {
    const mesh = new THREE.Mesh(plump, paints[i % paints.length])
    mesh.visible = false
    group.add(mesh)
    hearts.push({ mesh, born: 0.35 + i * 0.3, life: 0, base: new THREE.Vector3() })
  }

  const sheet = new THREE.PlaneGeometry(0.075, 0.04)
  const paper = new THREE.InstancedMesh(
    sheet,
    new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }),
    PAPER
  )
  paper.frustumCulled = false
  const colours = ['#8da583', '#c8643f', '#e6b8a0', '#f7f0e4', '#6d4a5c', '#f2c14e'].map(c => new THREE.Color(c))
  const bits = []
  for (let i = 0; i < PAPER; i++) {
    paper.setColorAt(i, colours[i % colours.length])
    bits.push({
      at: new THREE.Vector3(), speed: new THREE.Vector3(), spin: new THREE.Vector3(),
      turn: new THREE.Euler(), pop: i % POPS.length, out: false
    })
  }
  if (!calm) group.add(paper)
  const still = new THREE.Object3D()
  const gone = new THREE.Matrix4().makeScale(0, 0, 0)

  let clock = -1
  const centre = new THREE.Vector3(), side = new THREE.Vector3(), near = new THREE.Vector3()

  // A heart starts beside the two of them, never between their faces and the
  // camera: out to the left or right of the picture, level with or behind them.
  function send(heart, i) {
    const way = i % 2 ? 1 : -1
    heart.base.copy(centre)
      .addScaledVector(side, way * between(0.7, 1.35))
      .addScaledVector(near, between(-0.7, 0.15))
    heart.base.y = between(0.5, 1.3)
    heart.life = between(2.6, 3.4)
    heart.size = between(0.1, 0.19)
    heart.sway = between(0, 6.28)
    heart.rise = between(0.42, 0.62)
  }
  function pop(bit) {
    const angle = between(0, 6.28), out = between(0.25, 1.5)
    bit.at.copy(centre); bit.at.y = between(2.15, 2.45)
    bit.speed.set(Math.cos(angle) * out, between(0.9, 2.5), Math.sin(angle) * out)
    bit.spin.set(between(-9, 9), between(-9, 9), between(-9, 9))
    bit.turn.set(between(0, 6.28), between(0, 6.28), 0)
    bit.out = true
  }

  return {
    group,
    // How many hearts and bits of paper are showing, for anyone reading the page.
    showing: [0, 0],
    // Each frame: on while they hug, at x, z, filmed by camera.
    update(dt, on, x, z, camera) {
      if (!on) {
        if (clock >= 0) { clock = -1; group.visible = false; this.showing = [0, 0] }
        return
      }
      if (clock < 0) {
        clock = 0
        group.visible = true
        for (const heart of hearts) { heart.mesh.visible = false; heart.age = -1 }
        bits.forEach((bit, i) => { bit.out = false; paper.setMatrixAt(i, gone) })
      }
      const before = clock
      clock += dt
      centre.set(x, 0, z)
      // The picture's right, and the way from the pair to the camera, on the floor.
      near.set(camera.position.x - x, 0, camera.position.z - z).normalize()
      side.set(-near.z, 0, near.x)

      let up = 0
      hearts.forEach((heart, i) => {
        if (heart.age < 0) {
          if (clock < heart.born) return
          heart.age = 0
          send(heart, i)
        }
        heart.age += calm ? dt * 0.6 : dt
        if (heart.age > heart.life) { heart.age = 0; send(heart, i) }
        const t = heart.age, left = heart.life - t
        // Pops up a little too big, settles, and shrinks away at the top.
        const grow = t < 0.4 ? 1 + 0.25 * Math.sin(t / 0.4 * Math.PI) - (1 - t / 0.4) ** 2 : 1
        const size = heart.size * Math.max(0, grow) * Math.min(1, left / 0.45)
        heart.mesh.visible = size > 0.001
        if (!heart.mesh.visible) return
        up++
        heart.mesh.scale.setScalar(size)
        heart.mesh.position.copy(heart.base).addScaledVector(side, Math.sin(heart.sway + t * 1.9) * 0.09)
        heart.mesh.position.y += heart.rise * t
        heart.mesh.rotation.set(0, Math.atan2(near.x, near.z) + Math.sin(heart.sway + t * 1.3) * 0.5, Math.sin(heart.sway * 2 + t * 2.1) * 0.22)
      })

      let falling = 0
      if (!calm) {
        POPS.forEach((when, n) => {
          if (before < when && clock >= when) for (const bit of bits) if (bit.pop === n) pop(bit)
        })
        bits.forEach((bit, i) => {
          if (!bit.out) return
          falling++
          if (bit.at.y > 0.012) {
            // Paper: it soon stops rising, then drifts down and tumbles.
            bit.speed.y -= 3.2 * dt
            bit.speed.multiplyScalar(Math.exp(-dt * 1.9))
            bit.at.addScaledVector(bit.speed, dt)
            bit.at.x += Math.sin(clock * 3 + i) * 0.12 * dt
            bit.turn.x += bit.spin.x * dt; bit.turn.y += bit.spin.y * dt; bit.turn.z += bit.spin.z * dt
            if (bit.at.y <= 0.012) { bit.at.y = 0.012; bit.turn.set(-Math.PI / 2, 0, bit.turn.z) }
          }
          still.position.copy(bit.at); still.rotation.copy(bit.turn); still.updateMatrix()
          paper.setMatrixAt(i, still.matrix)
        })
        paper.instanceMatrix.needsUpdate = true
      }
      this.showing = [up, falling]
    }
  }
}
