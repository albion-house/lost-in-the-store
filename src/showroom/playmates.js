import { createBaby } from './baby.js'
import { createParent } from './parent.js'
import { count, crawl, duration, pen, pickup } from './playpen.js'
import { clear } from './camera.js'

const clamp = x => Math.max(0, Math.min(1, x))
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x))

// A low folding play yard, flush against the wall in Home office. Like the
// spring furniture it has no collision box. Its sides fold into the mat.
export function createPlaymates(THREE, flat, canvasTex, blobMat, canvas) {
  const group = new THREE.Group(), rails = new THREE.Group()
  const [x, z] = pen
  rails.position.set(x, 0, z)
  group.add(rails)
  const colors = ['#8cbdab', '#efa263', '#c897ae']
  const cube = new THREE.BoxGeometry()
  function bar(root, color, a, b, c, w, h, d) {
    const m = new THREE.Mesh(cube, flat(color))
    m.scale.set(w, h, d)
    m.position.set(a, b, c)
    root.add(m)
  }
  bar(group, '#529389', x, 0.015, z, 1.48, 0.03, 2)
  bar(group, '#ffdb93', x, 0.032, z, 1.34, 0.01, 1.86)
  for (const side of [-1, 1]) {
    for (let i = -5; i <= 5; i++)
      bar(rails, colors[(i + 5) % 3], side * 0.7, 0.29, i * 0.19, 0.062, 0.54, 0.062)
    for (let i = -3; i <= 3; i++)
      bar(rails, colors[(i + 3) % 3], i * 0.18, 0.29, side * 0.95, 0.062, 0.54, 0.062)
    bar(rails, '#fff0ca', 0, 0.57, side * 0.95, 1.46, 0.084, 0.09)
    bar(rails, '#fff0ca', side * 0.7, 0.57, 0, 0.09, 0.084, 2)
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.55), new THREE.MeshBasicMaterial({
    transparent: true, map: canvasTex(768, 256, g => {
      g.fillStyle = '#285650'
      g.beginPath(); g.roundRect(8, 8, 752, 240, 70); g.fill()
      g.fillStyle = '#fff4d8'; g.textAlign = 'center'
      g.font = 'bold 98px sans-serif'; g.fillText('Playpen', 384, 116)
      g.fillStyle = '#ffd384'; g.font = 'bold 48px sans-serif'
      g.fillText('Crawl up to open', 384, 190)
    })
  }))
  sign.rotation.y = Math.PI / 2
  sign.position.set(10.12, 0.98, z)
  group.add(sign)

  const kids = Array.from({ length: count }, (_, id) => {
    const rig = createBaby(THREE, { driven: true, playmate: true })
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.141, 0.014, 6, 24), flat(colors[id]))
    band.rotation.x = Math.PI / 2
    band.position.y = 0.18
    rig.joints.head.add(band)
    rig.group.traverse(o => { o.castShadow = false })
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.65), blobMat)
    shade.rotation.x = -Math.PI / 2
    shade.renderOrder = 4
    group.add(rig.group, shade)
    return { rig, shade }
  })

  // An independent Parent on layer 3 for the left camera alone. Scrub just
  // the scoop, then reverse it. Neither player's own rig is ever repurposed.
  const actor = createParent(THREE)
  const arms = actor.group.getObjectByName('stand-in baby')
  actor.group.traverse(o => { o.layers.set(3); o.castShadow = false })
  group.add(actor.group)
  const heart = document.createElement('div')
  heart.className = 'broken'
  heart.setAttribute('aria-label', 'Oops! Wrong baby')
  heart.innerHTML = Array.from({ length: 5 }, () => `<svg viewBox="0 0 100 100">
    <path d="M48 21 C19 -7 -13 29 19 60 L42 85 37 55 49 45 36 37Z"/>
    <path d="M56 18 C89 -5 112 32 83 60 L51 89 49 60 62 43 48 34Z"/>
  </svg>`).join('')
  heart.hidden = true
  canvas.after(heart)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let state, heard, held, angle, view
  const origin = new THREE.Vector3(), rotation = new THREE.Quaternion()
  return {
    group,
    hear(next) {
      state = next
      heard = performance.now()
    },
    update(dt, people, sight, found) {
      const age = state ? state.age + (performance.now() - heard) / 1000 : 0
      const live = Boolean(state) && age < duration && !found
      // Leave the faces above the gate visible from Baby's low camera.
      rails.scale.y = 0.72 - 0.70 * ease(age / 0.36)
      sign.visible = !state
      const pick = state?.picks.at(-1)
      const t = pick ? age - pick.at : Infinity
      const close = live && t < pickup
      const [parent] = people
      const near = people.some(p => Math.hypot(p.x - x, p.z - z) < 10)
      group.visible = near
      for (const [id, { rig, shade }] of kids.entries()) {
        const show = !found && near && (!state || live)
        rig.group.visible = shade.visible = show
        if (!show) continue
        const pos = crawl(id, age, state?.picks.find(p => p.id === id)?.at)
        const lift = age < 0.45 ? 0.04 : 0
        rig.group.position.set(pos.x, lift, pos.z)
        const turn = (state ? pos.heading : Math.PI / 2) - rig.group.rotation.y
        rig.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 12))
        rig.group.scale.setScalar(state ? Math.min(1, (duration - age) / 0.45) : 1)
        rig.lookTarget.set(parent.x, 1.1, parent.z)
        rig.walk(state ? pos.speed : 0, dt)
        shade.position.set(pos.x, lift + 0.02, pos.z)
      }
      canvas.dataset.pen = live ? 'loose' : state ? 'spent' : 'ready'
      canvas.dataset.mistake = close ? String(pick.id) : ''
      actor.group.visible = close
      heart.hidden = !close
      parent.cam.layers.disable(3)
      if (!close) { held = null; return live }

      const child = kids[pick.id].rig.group
      if (held !== child) {
        held = child
        angle = Math.atan2(child.position.x - parent.x, child.position.z - parent.z)
        // Pick a clear front three-quarter view, even next to a partition.
        let best = -1
        for (const offset of [0.72, -0.72, 1.2, -1.2, 0, 1.7, -1.7]) {
          const a = angle + offset
          const far = clear(sight, [parent.x, 1.1, parent.z], [Math.sin(a), 0, Math.cos(a)], 2.55)
          if (far > best) { best = far; view = { a, far } }
        }
      }
      const up = ease(Math.min(t, pickup - t) / 0.68)
      actor.group.position.set(parent.x, 0, parent.z)
      actor.group.rotation.y = angle
      actor.scrub('hug', 0.18 + up * 1.30, {
        eye: 1 + up * 0.36, worry: up, brow: up, mouth: up * 0.7,
        smile: 1 - up, py: -0.65, nx: 0.35, nz: -0.12 * up
      })
      arms.visible = false
      arms.updateWorldMatrix(true, false)
      origin.copy(child.position); rotation.copy(child.quaternion)
      const take = ease(Math.min(t, pickup - t) / 0.28)
      child.position.lerp(arms.getWorldPosition(new THREE.Vector3()), take)
      child.quaternion.slerp(arms.getWorldQuaternion(new THREE.Quaternion()), take)

      const cam = parent.cam, back = view.far * (calm ? 0.88 : 1 - up * 0.24)
      cam.layers.disable(1); cam.layers.enable(3)
      cam.position.set(parent.x + Math.sin(view.a) * back, 1.24, parent.z + Math.cos(view.a) * back)
      cam.lookAt(parent.x, 0.68 + up * 0.52, parent.z)
      cam.fov = 52
      for (const [i, el] of [...heart.children].entries()) {
        const u = clamp((t - 0.32 - i * 0.06) / 0.95)
        const dx = (i % 2 ? -1 : 1) * (27 + (calm ? 0 : u * 12))
        el.style.left = (50 + dx) + '%'
        el.style.top = (55 + (i - 2) * 6 - (calm ? 0 : u * 33)) + '%'
        el.style.opacity = Math.min(1, 7 * u, 5 * (1 - u))
        el.style.transform = `translate(-50%,-50%) rotate(${dx * 0.65}deg) scale(${0.6 + 0.4 * Math.sin(u * Math.PI)})`
      }
      return live
    },
    // Restore the decoy to the floor before drawing Baby's ordinary view.
    afterParent() {
      if (!held) return
      held.position.copy(origin)
      held.quaternion.copy(rotation)
    }
  }
}
