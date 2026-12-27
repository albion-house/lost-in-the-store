// Parent and Baby as the TV draws them: simple stand-ins. Each stands on
// y = 0 with its origin between the feet and faces +z. The scene sets
// group.position and group.rotation.y from the Worker's answer, then calls
// walk(speed, dt) with the ground speed in metres per second. A rigged
// character replaces one of these by returning the same two members.
export function createParent(THREE, flat) {
  const group = new THREE.Group()
  const part = (geometry, color, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, flat(color))
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  part(new THREE.CapsuleGeometry(0.2, 0.55, 6, 16), '#c8643f', 0, 1.08, 0)
  part(new THREE.CapsuleGeometry(0.16, 0.5, 6, 12), '#3d4a52', 0, 0.45, 0)
  part(new THREE.SphereGeometry(0.14, 20, 14), '#e8b894', 0, 1.6, 0)
  part(new THREE.SphereGeometry(0.15, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), '#4a3024', 0, 1.62, -0.02)
  part(new THREE.SphereGeometry(0.03, 8, 8), '#dba682', 0, 1.59, 0.14)
  return { group, walk() {} }
}

export function createBaby(THREE, flat) {
  const group = new THREE.Group()
  const part = (geometry, color, x, y, z, lying) => {
    const mesh = new THREE.Mesh(geometry, flat(color))
    mesh.position.set(x, y, z)
    if (lying) mesh.rotation.x = Math.PI / 2
    group.add(mesh)
    return mesh
  }
  part(new THREE.CapsuleGeometry(0.11, 0.16, 6, 14), '#8da583', 0, 0.2, -0.04, true)
  part(new THREE.SphereGeometry(0.105, 20, 14), '#f0c4a4', 0, 0.3, 0.17)
  part(new THREE.SphereGeometry(0.035, 8, 8), '#6b4630', 0, 0.405, 0.16)
  for (const side of [-1, 1]) {
    part(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), '#f0c4a4', 0.1 * side, 0.09, 0.08)
    part(new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), '#8da583', 0.09 * side, 0.06, -0.17, true)
  }
  // A crawl wiggle, so a moving baby reads as moving from across the room.
  let crawl = 0
  return {
    group,
    walk(speed, dt) {
      crawl += speed * dt * 9
      group.children[0].rotation.z = Math.sin(crawl) * 0.12
    }
  }
}
