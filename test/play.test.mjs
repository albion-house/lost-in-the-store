import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { best, framing, stand as cameraAt, roof } from '../src/showroom/camera.js'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, raise, reach, reunited, starts, tip } from '../src/showroom/sim.js'
import { ROUTE, SHORTCUTS, STARTS, STORE, blocked, BABY, PARENT } from '../src/showroom/kit.js'
import { busy, flight, landing, rearm, ride, sprung, traps, windup } from '../src/showroom/traps.js'
import { bill, breakables, bumped, clumsy } from '../src/showroom/breakables.js'
import { nickname, version } from '../src/version.js'
import { aim, dead } from '../src/stick.js'
import { voteReplay } from '../src/roles.js'

const label = version + ' · ' + nickname
const base = homedir() + '/.cache/lost-in-the-store/third-person'
const phone = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true
}

// The actual Worker with local D1, a TV and two phones in separate contexts.
const legacyTV = (page, url) =>
  page.route(/\/rooms\?roles$/, route => route.continue({ url: url + '/rooms' }))

async function party(t, { roles = false } = {}) {
  await mkdir(base, { recursive: true })
  const scratch = await mkdtemp(base + '/play-')
  process.env.TMPDIR = scratch
  t.after(() => rm(scratch, { recursive: true, force: true }))
  // Use Miniflare 5’s supported migration adapter to preserve the isolated v4 fixture.
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    scriptPath: 'site/dist/server/index.js',
    d1Databases: ['DB'],
    host: '127.0.0.1',
    compatibilityDate: '2026-06-01'
  }))
  t.after(() => mf.dispose())
  const url = (await mf.ready).origin
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const tv = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  if (!roles) await legacyTV(tv, url)
  const parent = await browser.newPage(phone),
    baby = await browser.newPage(phone)
  const errors = []
  for (const page of [tv, parent, baby]) {
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => {
      errors.push(e.message)
      if (process.env.PREVIEW) console.log('page error:', e.stack)
    })
    page.on('websocket', ws =>
      assert.match(ws.url().slice(url.length - 2), /^(\/classic)?\/ws\/\d{6}$/)
    )
    page.on('console', m => {
      if (m.type() === 'error') console.log(m.text())
    })
  }
  // The Worker's last answer to the TV: [x, z, heading] for Parent or Baby.
  const pose = async who =>
    (await tv.locator('#tv').getAttribute('data-' + who)).split(',').map(Number)
  // Stand both players somewhere by writing the room's row, as the Worker does.
  const stand = async (code, a, b) => {
    const db = await mf.getD1Database('DB')
    const text = ([x, z, degrees]) =>
      JSON.stringify([x, z, degrees * Math.PI / 180, 0, 0, Date.now()])
    await db
      .prepare('UPDATE games SET ap=?, bp=? WHERE code=?')
      .bind(text(a), text(b), code)
      .run()
    await tv.waitForFunction(
      ([a, b]) =>
        document.querySelector('#tv').dataset.a?.startsWith(a) &&
        document.querySelector('#tv').dataset.b?.startsWith(b),
      [a.slice(0, 2).join() + ',', b.slice(0, 2).join() + ',']
    )
  }
  // Hold the joystick: x 1 is right, y 1 is up. Returns the release.
  // The top stick, '#look', reads both: x turns, y looks up.
  const hold = async (page, x, y, which = '#stick') => {
    const stick = await page.locator(which).boundingBox()
    const centre = [stick.x + stick.width / 2, stick.y + stick.height / 2]
    await page.mouse.move(...centre)
    await page.mouse.down()
    await page.mouse.move(
      centre[0] + x * stick.width * 0.45,
      centre[1] - y * stick.height * 0.45
    )
    return () => page.mouse.up()
  }
  // Real touches, as many at once as a hand has thumbs. press puts a finger
  // down on a control or slides the one already there; lift takes it off.
  const thumbs = async page => {
    const cdp = await page.context().newCDPSession(page)
    const down = new Map()
    const say = (type, points = [...down.values()]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    return {
      async press(id, which, x, y) {
        const box = await page.locator(which).boundingBox()
        const fresh = !down.has(id)
        down.set(id, {
          id,
          x: Math.round(box.x + box.width / 2 + x * box.width * 0.45),
          y: Math.round(box.y + box.height / 2 - y * box.height * 0.45)
        })
        await say(fresh ? 'touchStart' : 'touchMove')
      },
      async lift(id) {
        const finger = down.get(id)
        down.delete(id)
        await say('touchEnd', [finger])
      },
      cancel: () => (down.clear(), say('touchCancel', []))
    }
  }
  // The player has stopped: two looks a moment apart agree.
  const still = async who => {
    for (let before = await pose(who); ; ) {
      await tv.waitForTimeout(450)
      const now = await pose(who)
      if (now.join() === before.join()) return now
      before = now
    }
  }
  // Messages that last a few seconds are easy to miss on a busy machine, so
  // each page keeps its own record of them as it draws: what its status line
  // and the bill's last line have said, and every notice floating on the TV
  // with whose it is, where it sat and where the bill was then.
  const watch = page =>
    page.evaluate(() => {
      if (window.said) return
      const said = (window.said = { status: [], fell: [], notices: {} })
      const box = el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y, width, height }
      }
      const look = () => {
        for (const id of ['status', 'fell']) {
          const text = document.querySelector('#' + id)?.textContent
          if (text && !said[id].includes(text)) said[id].push(text)
        }
        for (const el of document.querySelectorAll('.fall'))
          if (Number(el.style.opacity) > 0.9)
            said.notices[el.dataset.who + ' ' + el.textContent] ??= { at: box(el), bill: box(document.querySelector('#damage')) }
        requestAnimationFrame(look)
      }
      look()
    })
  // Waits until a page has said something, and returns what it recorded.
  const heard = async (page, kind, text) =>
    (
      await page.waitForFunction(
        ([kind, text]) =>
          kind === 'notices' ? window.said.notices[text] : window.said[kind].some(line => line.includes(text)),
        [kind, text]
      )
    ).jsonValue()
  const found = state =>
    Promise.all(
      [tv, parent, baby].map(page =>
        page.getByText('Found each other!').waitFor({ state })
      )
    )
  return { browser, mf, url, tv, parent, baby, errors, pose, stand, hold, thumbs, still, found, watch, heard }
}

const { colliders } = layout()

test('both follow cameras have a clear sightline on the route and in every shortcut', () => {
  function check(frame, x, z) {
    for (let angle = 0; angle < 8; angle++) {
      const heading = angle * Math.PI / 4
      const tilt = best(colliders, frame, x, z, heading)
      const [cx, cy, cz, distance] = cameraAt(colliders, frame, x, z, heading, tilt)
      assert.ok(distance > 0 && distance <= frame.far && cy <= roof + 1e-6)
      for (let step = 1; step <= 20; step++) {
        const t = step / 20
        const px = x + t * (cx - x), pz = z + t * (cz - z)
        const py = frame.focus + t * (cy - frame.focus)
        assert.ok(!colliders.some(c =>
          px > c.x0 && px < c.x1 && py > c.y0 && py < c.y1 && pz > c.z0 && pz < c.z1
        ), 'obstruction at ' + [px, py, pz])
      }
    }
  }
  for (const [x, z] of ROUTE) check(framing.a, x, z)
  for (const { path: [x, z, tx, tz] } of SHORTCUTS)
    for (let i = 0; i <= 10; i++)
      check(framing.b, x + (tx - x) * i / 10, z + (tz - z) * i / 10)
})

test('the Worker walks the route and keeps the shortcuts for the baby', () => {
  // Hold one push along a straight line for as long as it should take. The
  // body is turned so that push carries it along the line: facing down it to
  // walk, side on to sidestep, and half way between for a diagonal.
  const ways = {
    'walking forward': [[0, 1, 0], 0],
    'walking backward': [[0, -1, 0], Math.PI],
    'sidestepping right': [[0, 0, 1], Math.PI / 2],
    'sidestepping left': [[0, 0, -1], -Math.PI / 2],
    'on a diagonal': [[0, 1, 1], Math.PI / 4]
  }
  const walk = (who, [x, z, tx, tz], spare = 0.3, [push, side] = ways['walking forward']) => {
    const far = Math.hypot(tx - x, tz - z)
    const [ex, ez] = advance(
      colliders,
      bodies[who],
      [x, z, Math.atan2(tx - x, tz - z) + side],
      push,
      far / bodies[who].speed + spare
    )
    return Math.hypot(ex - x, ez - z) / far
  }
  // Every baby-only shortcut lets the baby through and keeps the parent out,
  // whichever way either of them is facing.
  assert.equal(SHORTCUTS.length, 9)
  for (const { name, path } of SHORTCUTS)
    for (const [how, way] of Object.entries(ways)) {
      assert.ok(walk('b', path, 0, way) > 0.97, `the baby is stopped at the ${name} ${how}`)
      assert.ok(walk('a', path, 0.3, way) < 0.9, `the parent gets through the ${name} ${how}`)
    }
  for (let i = 1; i < ROUTE.length; i++)
    assert.ok(
      walk('a', [...ROUTE[i - 1], ...ROUTE[i]], 0) > 0.97,
      'the parent is stopped on route leg ' + i
    )
  // Every round starts both players in the open and out of reach.
  for (let round = 0; round < STARTS.length; round++) {
    const [a, b] = starts('123456', round)
    assert.deepEqual(advance(colliders, bodies.a, a, [0, 0.01, 0], 0.02).slice(0, 2).map(Math.round), a.slice(0, 2).map(Math.round))
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 8)
    assert.equal(reunited(colliders, a, b), false)
  }
  // Arm's reach does not pass through a wall, and does pass under a table.
  assert.equal(reunited(colliders, [9.6, 5], [10.4, 5]), false)
  assert.equal(reunited(colliders, [8.2, 5], [8.9, 5]), true)
  assert.equal(reunited(colliders, [24.6, 6.0], [24.6, 6.8]), true)
  // A turn with no push spins in place.
  assert.deepEqual(advance(colliders, bodies.b, [5, 5, 0], [1, 0, 0], 0.2), [5, 5, 0.32])
  // The Worker sets the turn rate: asking for more than full gets full.
  assert.deepEqual(advance(colliders, bodies.b, [5, 5, 0], [9, 0, 0], 0.2), [5, 5, 0.32])
})

test('a push goes any way at one speed and a sidestep keeps the heading', () => {
  // The first patch of floor with a metre clear all round, facing east.
  const clear = (x, z) =>
    [0, 0.25, 0.5, 0.75, 1].every(r =>
      Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).every(
        t => !blocked(colliders, bodies.a, x + r * Math.cos(t), z + r * Math.sin(t))
      )
    )
  let from
  for (let x = 1; x < 30 && !from; x += 0.5)
    for (let z = 1; z < 20 && !from; z += 0.5) if (clear(x, z)) from = [x, z, Math.PI / 2]
  assert.ok(from, 'no open floor')
  const go = (push, who = 'b') => {
    const [x, z, heading] = advance(colliders, bodies[who], from, push, 0.3)
    return { far: Math.hypot(x - from[0], z - from[1]), way: Math.atan2(z - from[1], x - from[0]), heading }
  }
  for (const who of ['a', 'b']) {
    const straight = go([0, 1, 0], who).far
    assert.ok(Math.abs(straight - bodies[who].speed * 0.3) < 0.002, who + ' ' + straight)
    // Every direction, 15 degrees apart: the same distance, the way asked,
    // and the body still facing east.
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const angle = (degrees * Math.PI) / 180
      const { far, way, heading } = go([0, Math.cos(angle), Math.sin(angle)], who)
      assert.ok(Math.abs(far - straight) < 0.003, `${who} at ${degrees}: ${far}`)
      // Facing east, a step to the right is a step south.
      const off = Math.atan2(Math.sin(way - angle), Math.cos(way - angle))
      assert.ok(Math.abs(off) < 0.01, `${who} at ${degrees} went ${way}`)
      assert.equal(heading, 1.5708)
    }
    // Both pushed right over is a diagonal at straight speed, not faster.
    assert.ok(Math.abs(go([0, 1, 1], who).far - straight) < 0.003)
    assert.ok(Math.abs(go([0, -1, -1], who).far - straight) < 0.003)
    assert.ok(Math.abs(go([0, 7, 7], who).far - straight) < 0.003)
    // Half a push is half the speed.
    assert.ok(Math.abs(go([0, 0.3, 0.4], who).far - straight / 2) < 0.003)
  }
  // Turning alone goes nowhere, and a pre-0.7.0 push with no strafe walks.
  assert.deepEqual(advance(colliders, bodies.a, from, [-1, 0, 0], 0.5).slice(0, 2), from.slice(0, 2))
  assert.ok(Math.abs(advance(colliders, bodies.a, from, [0, 1], 0.3)[0] - from[0] - 0.81) < 0.002)
})

test('the looking stick answers smoothly from a small dead zone to the rim', () => {
  // To a millionth: the sums inside are not exact.
  const tidy = n => Math.round(n * 1e6) / 1e6 || 0
  const turn = d => tidy(aim(d, 0)[0])
  // A thumb resting near the middle does nothing, any way it leans.
  assert.ok(dead <= 0.15)
  for (let degrees = 0; degrees < 360; degrees += 30) {
    const t = (degrees * Math.PI) / 180
    assert.deepEqual(aim(0.1 * Math.cos(t), 0.1 * Math.sin(t)), [0, 0])
  }
  // 15, 25, 50, 75 and 100% of the way out: already answering at 15%, a
  // fine adjustment at 25%, about a third at half way, and full at the rim.
  const at = [0.15, 0.25, 0.5, 0.75, 1].map(turn)
  assert.ok(at[0] > 0.01 && at[0] < 0.05, '15%: ' + at[0])
  assert.ok(at[1] > 0.06 && at[1] < 0.15, '25%: ' + at[1])
  assert.ok(at[2] > 0.27 && at[2] < 0.4, '50%: ' + at[2])
  assert.ok(at[3] > 0.55 && at[3] < 0.7, '75%: ' + at[3])
  assert.equal(at[4], 1)
  assert.equal(turn(1.4), 1)
  // The last quarter of the travel holds well under half of the response.
  assert.ok(at[4] - at[3] < 0.45)
  // No sharp edge anywhere: every hundredth of the travel adds a little, and
  // never more than a fiftieth of the whole response.
  for (let d = dead + 0.01; d <= 1.0001; d += 0.01) {
    const step = turn(d) - turn(d - 0.01)
    assert.ok(step > 0 && step < 0.02, `at ${d.toFixed(2)} the step is ${step}`)
  }
  // The same up and down, left and right.
  for (const d of [0.15, 0.25, 0.5, 0.75, 1]) {
    assert.equal(tidy(aim(0, d)[1]), turn(d))
    assert.equal(tidy(aim(-d, 0)[0]), -turn(d))
    assert.equal(tidy(aim(0, -d)[1]), -turn(d))
    assert.equal(tidy(aim(d, 0)[1]), 0)
  }
  // A sideways push that wanders a little up or down only turns, and the
  // wander comes in from nothing, with no step.
  assert.equal(aim(0.8, 0.1)[1], 0)
  assert.equal(aim(0.1, -0.8)[0], 0)
  assert.ok(aim(0.8, 0.2)[1] > 0 && aim(0.8, 0.2)[1] < 0.08)
  // A diagonal gives both, equally, and no more than a straight push.
  const [right, down] = aim(0.6, 0.6)
  assert.equal(tidy(right), tidy(down))
  assert.ok(right > 0.3 && Math.hypot(right, down) <= 1)
  assert.ok(Math.hypot(...aim(1, 1)) <= 1.0001)
})

test('a gaze rises and falls at one rate, stops at its bounds and stays where it is left', () => {
  // A full push for a tenth of a second, and half a push for half of that.
  assert.equal(raise(0, 1, 0.1), Math.round(tip * 100) / 1000)
  assert.equal(raise(0, -0.5, 0.1), -Math.round(tip * 50) / 1000)
  // It stops at 1 and -1 however long or hard the push, and from wherever.
  assert.equal(raise(0, 1, 60), 1)
  assert.equal(raise(0.9, 1, 1), 1)
  assert.equal(raise(0, -1, 60), -1)
  assert.equal(raise(0, 7, 60), 1)
  assert.equal(raise(5, 0, 1), 1)
  assert.equal(raise(-5, 0, 1), -1)
  // No push, or no time, leaves it where it was. Nonsense reads as level.
  assert.equal(raise(0.4, 0, 3), 0.4)
  assert.equal(raise(-0.25, 1, 0), -0.25)
  assert.equal(raise(undefined, undefined, 1), 0)
  assert.equal(raise('x', 1, 0), 0)
  // Bottom to top takes about a second.
  assert.ok(2 / tip > 0.8 && 2 / tip < 1.3)
})

test('the baby can reach every breakable thing and bumps each once', () => {
  assert.ok(breakables.length >= 5)
  for (const { id, price, near: [x0, z0, x1, z1] } of breakables) {
    // The toy tower is free. Everything else has a price.
    assert.ok(Number.isInteger(price) && (id === 'blocks' ? price === 0 : price > 0))
    // Somewhere on its patch of floor the baby can be.
    let reachable = false
    for (let x = x0 + 0.05; x < x1; x += 0.1)
      for (let z = z0 + 0.05; z < z1; z += 0.1)
        reachable ||= !blocked(colliders, BABY, x, z)
    assert.ok(reachable, 'the baby cannot touch the ' + id)
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]
    assert.deepEqual(bumped(x, z, []), [id])
    assert.deepEqual(bumped(x, z, [id]), [])
    assert.deepEqual(bumped(x0 - 0.01, z, []), [])
  }
  // No starting place sets anything off.
  for (let round = 0; round < STARTS.length; round++) {
    assert.deepEqual(bumped(...starts('123456', round)[1].slice(0, 2), []), [])
    assert.deepEqual(bumped(...starts('123456', round)[0].slice(0, 2), [], clumsy), [])
  }
  // A grown-up can knock each one over too, by brushing past it or bumping
  // what it stands on, from a little farther out than a baby.
  for (const { id, near: [x0, z0, x1, z1] } of breakables) {
    let reachable = false
    for (let x = x0 - 0.5; x < x1 + 0.5; x += 0.02)
      for (let z = z0 - 0.5; z < z1 + 0.5; z += 0.02)
        reachable ||= !blocked(colliders, PARENT, x, z) && bumped(x, z, [], clumsy).includes(id)
    assert.ok(reachable, 'a grown-up cannot knock over the ' + id)
    assert.deepEqual(bumped(x0 - 0.41, (z0 + z1) / 2, [], clumsy), [])
  }
  // Walking the marked route down its middle costs nothing.
  for (let i = 1; i < ROUTE.length; i++) {
    const [x, z] = ROUTE[i - 1], [tx, tz] = ROUTE[i]
    for (let k = 0; k <= 1; k += 0.01)
      assert.deepEqual(bumped(x + (tx - x) * k, z + (tz - z) * k, [], clumsy), [], 'route leg ' + i)
  }
  assert.equal(bill(['plates', 'lamp']), 225)
  assert.equal(bill([]), 0)
})

test('springy furniture throws the baby somewhere safe and never the parent', () => {
  const fits = (x, z) => !blocked(colliders, PARENT, x, z)
  assert.ok(traps.length >= 2)
  assert.ok(rearm > busy)
  for (const trap of traps) {
    const { id, at, near: [x0, z0, x1, z1] } = trap
    // The patch covers the piece, so a baby is thrown before crawling into it.
    assert.equal(sprung(...at), trap)
    assert.ok(Math.min(at[0] - x0, x1 - at[0], at[1] - z0, z1 - at[1]) >= 0.45, id)
    // The baby can get onto its patch of floor, and only there sets it off.
    const spots = []
    for (let x = x0 + 0.03; x < x1; x += 0.05)
      for (let z = z0 + 0.03; z < z1; z += 0.05)
        if (!blocked(colliders, BABY, x, z)) spots.push([x, z])
    assert.ok(spots.length > 20, 'the baby cannot reach the ' + id)
    for (const spot of spots) assert.equal(sprung(...spot), trap)
    assert.equal(sprung(x0 - 0.01, (z0 + z1) / 2), undefined)
    assert.equal(sprung((x0 + x1) / 2, z1 + 0.01), undefined)
    // It lands on open floor inside the store, where a grown-up can stand,
    // well away, and not on a piece that would throw it again.
    const to = landing(trap, fits)
    assert.deepEqual(to, trap.lands[0], 'the first landing of the ' + id + ' is taken')
    for (const [x, z] of trap.lands) {
      assert.ok(fits(x, z) && !blocked(colliders, BABY, x, z), `the ${id} lands in something at ${x}, ${z}`)
      assert.ok(x > 0.5 && x < STORE.w - 0.5 && z > 0.5 && z < STORE.d - 0.5)
      assert.equal(sprung(x, z), undefined)
      assert.ok(Math.hypot(x - at[0], z - at[1]) > 1.8)
      // Parent can walk up and find the baby there: from some side, a step
      // away, nothing stands between them.
      const sides = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [x + 0.7 * Math.cos(i * Math.PI / 4), z + 0.7 * Math.sin(i * Math.PI / 4)])
      assert.ok(sides.some(side => fits(...side) && reunited(colliders, side, [x, z])), `nobody can reach the ${id} landing`)
    }
    // With the best places taken it uses the next, and with none it stays shut.
    assert.deepEqual(landing(trap, (x, z) => fits(x, z) && x !== to[0]), trap.lands[1])
    assert.equal(landing(trap, () => false), undefined)
    // The ride starts where the baby was, never dips under the floor, never
    // jumps, goes up, and ends on the landing.
    for (const from of [spots[0], spots.at(-1)]) {
      let before = ride(trap, from, to, 0), top = 0
      assert.deepEqual([before.x, before.y, before.z], [from[0], 0, from[1]])
      for (let t = 0.01; t <= busy; t += 0.01) {
        const now = ride(trap, from, to, t)
        assert.ok(now.y >= 0 && now.y <= trap.peak + 0.5, id + ' at ' + t)
        assert.ok(Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z) < 0.09, `${id} jumps at ${t}`)
        assert.equal(now.part, t < windup ? 'windup' : t < windup + flight ? 'flight' : 'giggle')
        top = Math.max(top, now.y)
        before = now
      }
      assert.ok(top > 1, id + ' only rises ' + top)
      assert.ok(Math.abs(before.x - to[0]) < 1e-9 && Math.abs(before.z - to[1]) < 1e-9 && before.y < 0.01)
    }
  }
  // No round starts anyone on a piece.
  for (let round = 0; round < STARTS.length; round++)
    assert.equal(sprung(...starts('123456', round)[1].slice(0, 2)), undefined)
  // The pouf drops the baby into the tower of blocks. The recliner's landing is clear.
  assert.deepEqual(bumped(...traps.find(t => t.id === 'pouf').lands[0], []), ['blocks'])
  assert.deepEqual(bumped(...traps.find(t => t.id === 'recliner').lands[0], []), [])
})

test(
  'the recliner and the pouf toss the baby and all three screens agree',
  { timeout: 180000 },
  async t => {
    const { mf, url, tv, parent, baby, errors, pose, hold, still, found, watch, heard } = await party(t)
    await tv.goto(url)
    await tv.locator('#code').filter({ hasText: /^\d{6}$/ }).waitFor()
    const code = await tv.locator('#code').innerText()
    await parent.goto(url + '/?join=' + code)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url + '/?join=' + code)
    await baby.getByText('You’re Baby').waitFor()
    await tv.locator('.where').first().filter({ hasText: /\w/ }).waitFor({ timeout: 60000 })
    const view = tv.locator('#view')
    for (const page of [tv, parent, baby]) await watch(page)
    const db = await mf.getD1Database('DB')
    // Stand both somewhere, with the last ride as given: null for none.
    const set = async (a, b, flew = null) => {
      const text = ([x, z, degrees]) => JSON.stringify([x, z, degrees * Math.PI / 180, 0, 0, Date.now()])
      await db.prepare('UPDATE games SET ap=?, bp=?, flew=? WHERE code=?').bind(text(a), text(b), flew && JSON.stringify(flew), code).run()
      await tv.waitForFunction(
        ([a, b]) => document.querySelector('#tv').dataset.a?.startsWith(a) && document.querySelector('#tv').dataset.b?.startsWith(b),
        [a.slice(0, 2).join() + ',', b.slice(0, 2).join() + ',']
      )
    }
    const data = name => tv.locator('#tv').getAttribute('data-' + name)
    const shot = name => process.env.PREVIEW && tv.screenshot({ path: `${base}/tv-${name}.png` })
    const recliner = traps.find(t => t.id === 'recliner')

    if (process.env.PREVIEW) {
      // Only to look at: each knocks one thing over, named in their own half.
      await set([7.9, 7.0, 0], [24.6, 6.2, 0])
      const both = [await hold(parent, 0, 1), await hold(baby, 0, 1)]
      await tv.locator('.fall[data-who="a"]').waitFor()
      await tv.locator('.fall[data-who="b"]').waitFor()
      await tv.waitForTimeout(400)
      await shot('falls')
      for (const up of both) await up()
      await db.prepare('UPDATE games SET broke=NULL WHERE code=?').bind(code).run()
      await tv.waitForTimeout(3600)
    }
    // Parent walks right up to the recliner and it stays shut.
    await set([6.6, 3.9, 90], [1.2, 15.1, 90])
    await tv.waitForTimeout(process.env.PREVIEW ? 1200 : 0)
    await shot('recliner-shut')
    await set([7.6, 3.6, 90], [1.2, 15.1, 90])
    let off = await hold(parent, 0, 1)
    await tv.waitForTimeout(1200)
    await off()
    let a = await still('a')
    assert.ok(a[0] > 8.6, 'parent ' + a)
    assert.equal(await data('fly'), '')
    assert.equal(await data('sprung'), '')

    // Baby crawls up to it. It winds up, throws, and Baby lands by the rug.
    // The TV keeps a diary of the ride as it draws it: each part with the
    // baby's pose, how high the baby got, where the Worker said the baby
    // was, and whether anyone was called found in mid-air.
    await set([8.6, 9.2, 180], [7.6, 3.6, 90])
    await tv.evaluate(() => {
      const diary = (window.diary = { parts: [], top: 0, places: [], foundAloft: false, low: 9, began: 0, moved: 0 })
      const look = () => {
        const { ride, baby, lift } = document.querySelector('#view').dataset
        // When the ride was first drawn, and when the baby next left the landing.
        if (ride && !diary.began) diary.began = performance.now()
        if (diary.places.length && !diary.moved && document.querySelector('#tv').dataset.b.split(',').slice(0, 2).join() !== diary.places[0])
          diary.moved = performance.now()
        if (ride) {
          const part = ride + ' ' + baby
          if (!diary.parts.includes(part)) diary.parts.push(part)
          diary.top = Math.max(diary.top, Number(lift))
          if (ride === 'giggle') diary.low = Math.min(diary.low, Number(lift))
          const place = document.querySelector('#tv').dataset.b.split(',').slice(0, 2).join()
          if (!diary.places.includes(place)) diary.places.push(place)
          if (ride !== 'giggle' && !document.querySelector('#win').hidden) diary.foundAloft = true
        }
        requestAnimationFrame(look)
      }
      look()
    })
    off = await hold(baby, 0, 1)
    await tv.locator('#tv[data-fly="recliner"]').waitFor({ state: 'attached' })
    // Every screen says so, and Boing! floats over the recliner in Baby's half.
    const { at: spot } = await heard(tv, 'notices', 'b Boing!')
    assert.ok(spot.x >= 720 && spot.x + spot.width <= 1440, 'Boing sits at ' + JSON.stringify(spot))
    for (const page of [tv, parent, baby]) await heard(page, 'status', 'Wheee! The springy recliner tossed Baby')
    // The stick stays held through the whole ride. When the giggles are over
    // it crawls again, and not before.
    await tv.waitForFunction(x => Number(document.querySelector('#tv').dataset.b.split(',')[0]) > x + 0.3, recliner.lands[0][0])
    await shot('recliner-after')
    const diary = await tv.evaluate(() => window.diary)
    // The TV first draws a ride a moment after the Worker starts it.
    assert.ok(diary.moved - diary.began > busy * 1000 - 600, 'crawled after ' + (diary.moved - diary.began))
    // Wound up startled, flew and landed giggling, in that order.
    assert.deepEqual(diary.parts.filter(part => part !== 'windup sit' && part !== 'windup drive'), ['windup startle', 'flight giggle', 'giggle giggle'], diary.parts.join())
    assert.ok(diary.top > 1.2 && diary.top <= recliner.peak + recliner.seat[1], 'rose ' + diary.top)
    assert.ok(diary.low < 0.05, 'never came down: ' + diary.low)
    // From the first moment the Worker had the baby on the landing, the
    // same for every screen, and the held stick moved nothing.
    assert.deepEqual(diary.places, [recliner.lands[0].join()])
    assert.equal(diary.foundAloft, false)
    await off()
    await view.and(tv.locator('[data-ride=""]')).waitFor()
    assert.equal(await data('fly'), '')
    // The recliner stays sprung, as evidence, and the message has gone.
    assert.equal(await data('sprung'), 'recliner')
    assert.equal(await tv.locator('#status').innerText(), '')
    await set([6.6, 3.9, 90], [1.2, 15.1, 90], [0, 'recliner', 8.5, 3.6, Date.now() - 20000, ['recliner']])
    await tv.waitForTimeout(600)
    await shot('recliner-sprung')

    // Start just outside the trigger patch as the ride ends. Release as soon
    // as the TV sees Baby inside it, while the recliner is still cooling down.
    await set([8.6, 9.2, 180], [8.3, 3.6, 90], [0, 'recliner', 8.5, 3.6, Date.now() - busy * 1000, ['recliner']])
    off = await hold(baby, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.b.split(',')[0]) > 8.6)
    await off()
    let b = await still('b')
    assert.equal(await data('fly'), '')
    assert.ok(b[0] > 8.6, 'baby ' + b)
    // Rested, it throws the baby who is still leaning on it.
    await set([8.6, 9.2, 180], [8.2, 3.6, 90], [0, 'recliner', 8.5, 3.6, Date.now() - rearm * 1000, ['recliner']])
    off = await hold(baby, 0, 1)
    await tv.locator('#tv[data-fly="recliner"]').waitFor({ state: 'attached' })
    await off()

    // Through Baby's own eyes the ride goes up too.
    await tv.keyboard.press('v')
    await tv.locator('#view[data-view="first"]').waitFor()
    await tv.waitForFunction(() => Number(document.querySelector('#view').dataset.cams.split(' ')[1].split(',')[1]) > 1.3)
    await tv.keyboard.press('v')
    await view.and(tv.locator('[data-ride=""]')).waitFor()
    // Left standing, both look about for each other. A ride stops Baby's
    // looking about, so Baby flies facing the way of the throw, while Parent,
    // who is not on it, goes on looking.
    const about = () =>
      tv.waitForFunction(() =>
        document.querySelector('#view').dataset.faces?.split(' ').every(turned => Math.abs(turned) > 1.5)
      )
    const rested = [0, 'recliner', 8.5, 3.6, Date.now() - 20000, ['recliner']]
    await set([7.0, 7.9, 0], [...recliner.lands[0], 90], rested)
    await about()
    await tv.evaluate(() => {
      const seen = (window.seen = { parts: [], baby: 0, parent: 0 })
      const look = () => {
        const { ride, faces } = document.querySelector('#view').dataset
        const [parent, baby] = faces.split(' ').map(turned => Math.abs(turned))
        if (ride) {
          if (!seen.parts.includes(ride)) seen.parts.push(ride)
          seen.parent = Math.max(seen.parent, parent)
          if (ride !== 'windup') seen.baby = Math.max(seen.baby, baby)
        }
        requestAnimationFrame(look)
      }
      look()
    })
    await set([7.0, 7.9, 0], [...recliner.lands[0], 90], [0, 'recliner', 8.5, 3.6, Date.now(), ['recliner']])
    await tv.locator('#view[data-ride="giggle"]').waitFor({ state: 'attached' })
    await view.and(tv.locator('[data-ride=""]')).waitFor()
    const seen = await tv.evaluate(() => window.seen)
    assert.deepEqual(seen.parts, ['windup', 'flight', 'giggle'])
    assert.ok(seen.baby < 0.5, 'Baby looked about in the air: ' + seen.baby)
    assert.ok(seen.parent > 1.5, 'Parent stopped looking about: ' + seen.parent)
    // Down again and left alone, Baby looks about once more. Then the lamp
    // beside Parent falls and is put down to Parent: the view glances at it
    // and the body faces its heading while it does, then both come back.
    await about()
    await db.prepare('UPDATE games SET broke=? WHERE code=?').bind('["0:lamp:a"]', code).run()
    await tv.waitForFunction(() => {
      const { peek, faces } = document.querySelector('#view').dataset
      return Math.abs(peek.split(' ')[0]) > 0.2 && Math.abs(faces.split(' ')[0]) < 0.3
    })
    await tv.waitForFunction(() => document.querySelector('#view').dataset.peek === '0.00 0.00')
    await about()
    await db.prepare('UPDATE games SET broke=NULL WHERE code=?').bind(code).run()
    await tv.locator('.fall').waitFor({ state: 'detached' })
    if (process.env.PREVIEW) {
      // One more ride, only to look at: a picture every half second or so.
      await set([6.6, 3.9, 90], [8.2, 3.6, 90], [0, 'recliner', 8.5, 3.6, Date.now() - 20000, ['recliner']])
      off = await hold(baby, 0, 1)
      await tv.locator('#tv[data-fly="recliner"]').waitFor({ state: 'attached' })
      for (let i = 1; i <= 6; i++) await shot('ride-' + i)
      await off()
      await view.and(tv.locator('[data-ride=""]')).waitFor()
    }

    // The pouf drops Baby into the tower of blocks, which falls: one more
    // thing on the trail.
    const pouf = traps.find(t => t.id === 'pouf')
    await set([27.3, 4.75, 0], [22.4, 13.2, 90], [0, 'recliner', 8.5, 3.6, Date.now() - 20000, ['recliner']])
    await shot('pouf-shut')
    off = await hold(baby, 0, 1)
    await tv.locator('#tv[data-fly="pouf"]').waitFor({ state: 'attached' })
    assert.equal(await data('broke'), '')
    await view.and(tv.locator('[data-ride="flight"]')).waitFor()
    assert.equal(await data('broke'), '')
    await shot('pouf-flight')
    await tv.locator('#tv[data-broke="blocks"]').waitFor({ state: 'attached' })
    assert.equal(await view.getAttribute('data-ride'), 'giggle')
    await off()
    // Toys are for knocking down: named in Baby's half and on Baby's phone,
    // and nothing on the bill.
    await heard(tv, 'notices', 'b Tower of blocks · no charge')
    await heard(baby, 'status', 'Baby · Tower of blocks · no charge')
    assert.ok(!(await parent.evaluate(() => window.said.status)).some(line => line.includes('blocks')))
    for (const page of [tv, parent, baby]) assert.equal(await page.locator('#damage').isVisible(), false)
    assert.deepEqual((await pose('b')).slice(0, 2), pouf.lands[0])
    assert.equal(await data('sprung'), 'recliner pouf')
    await view.and(tv.locator('[data-ride=""]')).waitFor()
    await shot('pouf-sprung')

    // Parent waits where the recliner throws to. Baby is found on landing,
    // not before, and the hug takes over from the giggle.
    await set([5.3, 5.0, -90], [8.2, 3.6, 90], [0, 'pouf', 22.4, 13.2, Date.now() - 20000, ['recliner', 'pouf']])
    off = await hold(baby, 0, 1)
    await view.and(tv.locator('[data-ride="flight"]')).waitFor()
    assert.equal(await tv.getByText('Found each other!').isVisible(), false)
    await found('visible')
    await off()
    await tv.locator('#view[data-shot="reunion"][data-ride=""]').waitFor()
    assert.equal(await data('fly'), '')
    // Play again shuts every piece and clears the trail.
    await tv.waitForTimeout(1200)
    await tv.getByRole('button', { name: 'Play again' }).click()
    await tv.locator('#tv[data-round="1"]').waitFor({ state: 'attached' })
    await found('hidden')
    assert.equal(await data('sprung'), '')
    assert.equal(await data('broke'), '')
    assert.deepEqual(errors, [])
  }
)

test(
  'TV and two phones walk the showroom to a reunion and play again',
  { timeout: 240000 },
  async t => {
    const { mf, url, tv, parent, baby, errors, pose, stand, hold, thumbs, still, found, watch, heard } =
      await party(t)
    const outside = []
    for (const page of [tv, parent, baby])
      page.on('request', r => {
        if (!r.url().startsWith(url) && !/^(blob|data):/.test(r.url()))
          outside.push(r.url())
      })
    await tv.goto(url)
    const png = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    const link = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
      .data
    const code = await tv.locator('#code').innerText()
    assert.match(code, /^\d{6}$/)
    assert.equal(link, url + '/?join=' + code)
    await parent.goto(link)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url)
    await baby.getByLabel('Enter the TV code').fill(code)
    await baby.getByText('Join game').tap()
    await baby.getByText('You’re Baby').waitFor()
    await tv.locator('#goal').waitFor()
    // The store has drawn: both halves show a room name and a real picture.
    await tv.locator('.where').first().filter({ hasText: /\w/ }).waitFor({ timeout: 60000 })
    const view = tv.locator('#view')
    assert.equal(await view.getAttribute('data-view'), 'third')
    await tv.keyboard.press('v')
    assert.equal(await view.getAttribute('data-view'), 'first')
    await tv.waitForTimeout(1100)
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/first-person.png' })
    await tv.reload()
    await tv.locator('#view[data-view="first"]').waitFor({ timeout: 60000 })
    await tv.locator('#perspective').click()
    await tv.locator('#view[data-view="third"][data-cams]').waitFor()
    await tv.waitForTimeout(1200)
    const picture = PNG.sync.read(await tv.locator('#view').screenshot())
    const colours = new Set()
    for (let i = 0; i < picture.data.length; i += 4 * 97)
      colours.add(picture.data.readUInt32BE(i) >> 12)
    assert.ok(colours.size > 40, 'the TV drew ' + colours.size + ' colours')
    // Left standing, both look about for each other: each drawn body turns
    // well away from its heading, and no party is on.
    const faces = () =>
      tv.evaluate(() => document.querySelector('#view').dataset.faces.split(' ').map(Number))
    await tv.waitForFunction(() =>
      document.querySelector('#view').dataset.faces?.split(' ').every(turned => Math.abs(turned) > 1.5)
    )
    assert.equal(await view.getAttribute('data-party'), '0,0')
    if (process.env.PREVIEW) {
      await tv.screenshot({ path: base + '/tv-playing.png' })
      await parent.screenshot({ path: base + '/phone.png' })
    }

    // Every screen names the release and links to its changelog entry.
    for (const page of [tv, parent, baby]) {
      const link = page.getByRole('link', { name: label })
      await link.waitFor()
      assert.equal(await link.getAttribute('href'), '/changelog#' + version)
    }
    assert.equal(label, '0.13.0 · Coin Toss')
    await baby.getByRole('link', { name: label }).tap()
    await baby.waitForURL(url + '/changelog#' + version)
    const entries = await baby.locator('article h2').allInnerTexts()
    assert.ok(entries[0].startsWith(label), entries[0])
    assert.ok(entries.at(-1).startsWith('0.1.0'))
    await baby.locator('#' + nickname.toLowerCase().replace(' ', '-')).waitFor()
    await baby.getByRole('link', { name: 'Back to the game' }).tap()
    await baby.getByText('You’re Baby').waitFor()
    assert.equal(
      JSON.parse(await readFile('package.json', 'utf8')).version,
      version
    )

    // The TV fills the screen and comes back. Phones have no such button.
    const full = () => tv.evaluate(() => Boolean(document.fullscreenElement))
    await tv.getByRole('button', { name: 'Fullscreen', exact: true }).click()
    await tv.getByRole('button', { name: 'Exit fullscreen' }).waitFor()
    assert.equal(await full(), true)
    await tv.getByRole('button', { name: 'Exit fullscreen' }).click()
    await tv.getByRole('button', { name: 'Fullscreen', exact: true }).waitFor()
    assert.equal(await full(), false)
    assert.equal(
      await parent.getByRole('button', { name: 'Fullscreen' }).count(),
      0
    )

    // The phone upright: the looking stick on top, the walking stick under
    // it with the cross beside it, up above down and left and right on their
    // own sides, nothing on top of anything else and all of it on the page.
    const spot = async name => {
      const box = await parent
        .getByRole('button', { name, exact: true })
        .boundingBox()
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const [up, down, left, right] = await Promise.all(
      ['up', 'down', 'left', 'right'].map(spot)
    )
    const box = which => parent.locator(which).boundingBox()
    const apart = (a, b) =>
      a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
    // Every control is whole, clear of the others and clear of the footer.
    const clear = async (width, height) => {
      const parts = ['#look', '#stick', '#pad', '#change-playing', '#reload', '#version', '#who']
      const boxes = await Promise.all(parts.map(box))
      for (let i = 0; i < parts.length; i++) {
        const at = boxes[i]
        assert.ok(
          at.x >= 0 && at.y >= 0 && at.x + at.width <= width && at.y + at.height <= height,
          `${parts[i]} runs off a ${width} by ${height} phone`
        )
        for (let j = i + 1; j < parts.length; j++)
          assert.ok(apart(at, boxes[j]), `${parts[i]} covers ${parts[j]} at ${width} by ${height}`)
      }
      return boxes
    }
    let [look, stick, pad] = await clear(390, 844)
    assert.ok(look.y + look.height < stick.y, 'the looking stick is on top')
    assert.ok(pad.x > stick.x + stick.width, 'the cross is beside the walking stick')
    assert.ok(look.height >= 60 && stick.width >= 150)
    assert.ok(up[1] < left[1] && left[1] < down[1])
    assert.equal(Math.round(left[1]), Math.round(right[1]))
    assert.ok(left[0] < up[0] && up[0] < right[0])
    assert.equal(Math.round(up[0]), Math.round(down[0]))
    // Small phones, upright, with the browser's bars taking their share.
    for (const [width, height] of [[375, 548], [320, 568], [360, 640]]) {
      await parent.setViewportSize({ width, height })
      ;[look, stick, pad] = await clear(width, height)
      assert.ok(look.height >= 60 && stick.width >= 150 && pad.width >= 100, width + ' wide')
    }

    // On its side: the walking stick under the left thumb, the looking stick
    // under the right, the cross between, with buttons big enough for a thumb.
    await parent.setViewportSize({ width: 664, height: 390 })
    ;[look, stick, pad] = await clear(664, 390)
    assert.ok(stick.x + stick.width < pad.x && pad.x + pad.width < look.x)
    assert.ok(stick.x < 60 && look.x + look.width > 664 - 60)
    for (const name of ['up', 'down', 'left', 'right']) {
      const button = await parent.getByRole('button', { name, exact: true }).boundingBox()
      assert.ok(button.width >= 44 && button.height >= 44, name + ' ' + button.width)
    }
    if (process.env.PREVIEW) await parent.screenshot({ path: base + '/phone-side.png' })
    await parent.setViewportSize({ width: 390, height: 844 })
    if (process.env.PREVIEW) await parent.screenshot({ path: base + '/phone-upright.png' })

    // Round one starts both where the room's first pair says.
    const first = starts(code, 0)
    assert.deepEqual(await pose('a'), first[0])
    assert.deepEqual(await pose('b'), first[1])

    // Both walk at once, smoothly: many places along the way, none a jump.
    await stand(code, [8.6, 9.2, 180], [1.2, 15.1, 90])
    const release = [await hold(parent, 0, 1), await hold(baby, 0, 0.6)]
    const seen = { a: new Set(), b: new Set() }
    let before = { a: await pose('a'), b: await pose('b') }
    // A look that came long after the one before says nothing about a jump:
    // the machine running this stalled, and anyone walks far in that time.
    const looked = { a: Date.now(), b: Date.now() }
    // Watch for a second and a half, or longer on a machine too busy to
    // have looked four times by then.
    const few = () => seen.a.size < 4 || seen.b.size < 4
    for (const began = Date.now(); Date.now() < began + 1500 || (few() && Date.now() < began + 6000); ) {
      for (const who of ['a', 'b']) {
        const now = await pose(who)
        const step = Math.hypot(now[0] - before[who][0], now[1] - before[who][1])
        const spent = (Date.now() - looked[who]) / 1000
        looked[who] = Date.now()
        assert.ok(spent > 0.25 || step < 1.3, `${who} jumped ${step} in ${spent} s`)
        seen[who].add(now.join())
        before[who] = now
      }
      await tv.waitForTimeout(60)
    }
    for (const up of release) await up()
    assert.ok(seen.a.size >= 4 && seen.b.size >= 4, seen.a.size + ' ' + seen.b.size)
    let a = await still('a'),
      b = await still('b')
    // Parent walked north and Baby crawled east, each straight ahead.
    assert.ok(a[1] < 8.2 && Math.abs(a[0] - 8.6) < 0.05, 'parent ' + a)
    assert.ok(b[0] > 1.6 && Math.abs(b[1] - 15.1) < 0.05, 'baby ' + b)
    assert.ok(!Number.isInteger(a[1]) && !Number.isInteger(b[0]), `places are whole numbers: parent ${a}, baby ${b}`)
    // A lighter push is a slower walk: Baby covered less than full speed would.
    assert.ok(b[0] - 1.2 < 1.5 * 1.55 * 0.8, 'baby ' + b)

    // The top stick looks: left is counter-clockwise from above, and it moves
    // nobody. Pushing the bottom stick sideways does not turn at all.
    let off = await hold(parent, -1, 0, '#look')
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) !== h, a[2])
    await off()
    const turned = await still('a')
    assert.deepEqual(turned.slice(0, 2), a.slice(0, 2))
    assert.ok(turned[2] > a[2] || turned[2] < a[2] - 3, 'turned ' + turned[2] + ' from ' + a[2])
    // A thumb resting near the middle of either stick does nothing.
    off = await hold(parent, 0.08, 0.08, '#look')
    await tv.waitForTimeout(500)
    await off()
    const gaze = async who =>
      Number((await view.getAttribute('data-gaze')).split(' ')[who === 'a' ? 0 : 1])
    const lens = async who =>
      Number((await view.getAttribute('data-pitch')).split(' ')[who === 'a' ? 0 : 1])
    const drawn = (who, wanted) =>
      tv.waitForFunction(
        ([i, wanted]) => Number(document.querySelector('#view').dataset.gaze.split(' ')[i]) === wanted,
        [who === 'a' ? 0 : 1, wanted]
      )
    assert.equal(await gaze('a'), 0)
    off = await hold(parent, 0.1, 0.1)
    await tv.waitForTimeout(500)
    await off()
    assert.deepEqual(await still('a'), turned)

    // The top stick also looks up and down, within limits: up looks up. It
    // turns and moves nobody, and the camera behind stays where it stood.
    // Where Parent's camera stands once it has come to rest after the turn
    // before: two looks a moment apart agree. A busy machine eases slowly.
    const rested = async () => {
      for (let before = await view.getAttribute('data-cams'); ; ) {
        await tv.waitForTimeout(300)
        const now = await view.getAttribute('data-cams')
        if (now === before) return now.split(' ')[0].split(',').map(Number)
        before = now
      }
    }
    // The same place to within two centimetres.
    const unmoved = async from => {
      const now = await rested()
      assert.ok(Math.hypot(...now.map((n, i) => n - from[i])) < 0.02, `the camera moved from ${from} to ${now}`)
    }
    const stood = await rested()
    const level = await lens('a')
    // Looking is not standing still: the body faces its heading again.
    off = await hold(parent, 0, 1, '#look')
    await drawn('a', 1)
    await tv.waitForFunction(() => Math.abs(Number(document.querySelector('#view').dataset.faces.split(' ')[0])) < 0.3)
    await tv.waitForTimeout(700)
    await off()
    // Held longer than it takes, it has stopped at the top, and stays there.
    assert.equal(await gaze('a'), 1)
    assert.deepEqual(await still('a'), turned)
    assert.equal(await gaze('a'), 1)
    const lookedUp = await lens('a')
    assert.ok(lookedUp > level + 0.15 && lookedUp < level + 0.3, 'looked up ' + (lookedUp - level))
    await unmoved(stood)
    assert.equal(await gaze('b'), 0)
    off = await hold(parent, 0, -1, '#look')
    await drawn('a', -1)
    await tv.waitForTimeout(700)
    await off()
    assert.equal(await gaze('a'), -1)
    const lookedDown = await lens('a')
    assert.ok(lookedDown < level - 0.15 && lookedDown > level - 0.3, 'looked down ' + (level - lookedDown))
    await unmoved(stood)
    assert.deepEqual(await still('a'), turned)
    // A sideways push that wanders a little up turns and leaves the gaze alone.
    off = await hold(parent, 1, 0.1, '#look')
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) !== h, turned[2])
    await off()
    await still('a')
    assert.equal(await gaze('a'), -1)
    // Through their own eyes the same stick tips the view further.
    await tv.keyboard.press('v')
    await tv.waitForTimeout(900)
    const eyesDown = await lens('a')
    off = await hold(parent, 0, 1, '#look')
    await drawn('a', 1)
    await off()
    await tv.waitForTimeout(300)
    const eyesUp = await lens('a')
    assert.ok(eyesUp - eyesDown > 1 && eyesUp - eyesDown < 1.3, 'eyes tipped ' + (eyesUp - eyesDown))
    await tv.keyboard.press('v')
    // Stood somewhere afresh, as at a new round, both look level again.
    const degrees = ([x, z, heading]) => [x, z, (heading * 180) / Math.PI]
    await stand(code, degrees(turned), degrees(await still('b')))
    await drawn('a', 0)

    // Baby faces east and pushes the stick 30 degrees right of straight up:
    // the crawl goes 30 degrees south of east, still facing east.
    b = await still('b')
    off = await hold(baby, 0.5, 0.866)
    await tv.waitForFunction(x => Number(document.querySelector('#tv').dataset.b.split(',')[0]) > x + 0.6, b[0])
    await off()
    let slid = await still('b')
    assert.equal(slid[2], b[2])
    const slope = (slid[1] - b[1]) / (slid[0] - b[0])
    assert.ok(Math.abs(slope - Math.tan(Math.PI / 6)) < 0.06, 'slope ' + slope)
    // Sideways only: a sidestep north, no turn and no creep east.
    off = await hold(baby, -1, 0)
    await tv.waitForFunction(z => Number(document.querySelector('#tv').dataset.b.split(',')[1]) < z - 0.4, slid[1])
    await off()
    b = await still('b')
    assert.equal(b[2], slid[2])
    assert.ok(Math.abs(b[0] - slid[0]) < 0.02, 'crept ' + b[0] + ' from ' + slid[0])

    // Two thumbs at once, as real touches: Parent walks and looks together.
    await stand(code, [8.6, 9.2, 180], [25, 3, 0])
    const hands = await thumbs(parent)
    a = await pose('a')
    await hands.press(1, '#stick', 0, 1)
    await hands.press(2, '#look', 1, 0)
    await tv.waitForFunction(
      ([x, z, heading]) => {
        const [nx, nz, now] = document.querySelector('#tv').dataset.a.split(',').map(Number)
        return Math.hypot(nx - x, nz - z) > 0.4 && now < heading - 0.3
      },
      a
    )
    // Sliding one thumb leaves the other's push alone.
    await hands.press(2, '#look', -1, 0)
    let mid = await pose('a')
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) > h + 0.2, mid[2])
    // Lifting the looking thumb stops the turn only: the walk goes on.
    await hands.lift(2)
    await tv.waitForTimeout(500)
    mid = await pose('a')
    await tv.waitForFunction(
      ([x, z]) => {
        const [nx, nz] = document.querySelector('#tv').dataset.a.split(',').map(Number)
        return Math.hypot(nx - x, nz - z) > 0.3
      },
      mid
    )
    assert.equal((await pose('a'))[2], mid[2])
    // The other way round: lifting the walking thumb leaves the turn going.
    await hands.press(2, '#look', 1, 0)
    await tv.waitForTimeout(300)
    await hands.lift(1)
    await tv.waitForTimeout(500)
    mid = await pose('a')
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) !== h, mid[2])
    assert.deepEqual((await pose('a')).slice(0, 2), mid.slice(0, 2))
    // A touch the phone takes away, as for a call, stops that stick too.
    await hands.cancel()
    a = await still('a')
    await tv.waitForTimeout(500)
    assert.deepEqual(await pose('a'), a)

    // A wall stops Parent: the west wall of the warehouse, 10 cm thick here.
    await stand(code, [1.2, 15.1, -90], [25, 3, 0])
    off = await hold(parent, 0, 1)
    // Observe movement toward the wall before checking that the pose settles.
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[0]) < 0.5)
    a = await still('a')
    await off()
    assert.ok(Math.abs(a[0] - 0.4) < 0.02 && Math.abs(a[1] - 15.1) < 0.02, 'wall ' + a)

    // Furniture stops Parent: the living room sofa. The cross walks here.
    await stand(code, [4.6, 7.4, 0], [25, 3, 0])
    await parent.mouse.move(...up)
    await parent.mouse.down()
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[1]) > 7.6)
    a = await still('a')
    await parent.mouse.up()
    assert.ok(a[1] > 7.6 && a[1] < 8.45 && Math.abs(a[0] - 4.6) < 0.02, 'sofa ' + a)
    // The cross backs away and sidesteps, and keys walk, sidestep and look.
    await parent.mouse.move(...down)
    await parent.mouse.down()
    await tv.waitForFunction(z => Number(document.querySelector('#tv').dataset.a.split(',')[1]) < z - 0.2, a[1])
    await parent.mouse.up()
    a = await still('a')
    // Facing south, a step right is a step west, still facing south.
    await parent.mouse.move(...right)
    await parent.mouse.down()
    await tv.waitForFunction(x => Number(document.querySelector('#tv').dataset.a.split(',')[0]) < x - 0.2, a[0])
    await parent.mouse.up()
    let stepped = await still('a')
    assert.equal(stepped[2], a[2])
    await parent.mouse.move(...left)
    await parent.mouse.down()
    await tv.waitForFunction(x => Number(document.querySelector('#tv').dataset.a.split(',')[0]) > x + 0.1, stepped[0])
    await parent.mouse.up()
    await parent.keyboard.down('d')
    await tv.waitForTimeout(400)
    await parent.keyboard.up('d')
    a = await still('a')
    assert.equal(a[2], stepped[2])
    await parent.keyboard.down('ArrowRight')
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) < h - 0.2, a[2])
    await parent.keyboard.up('ArrowRight')
    assert.deepEqual((await still('a')).slice(0, 2), a.slice(0, 2))

    // Baby crawls through the hole from the kitchens to the kids' rooms.
    await stand(code, [27.3, 4.75, 0], [21.85, 9.2, 0])
    off = await hold(baby, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.b.split(',')[1]) > 11.3)
    await off()
    b = await still('b')
    assert.ok(Math.abs(b[0] - 21.85) < 0.05, 'hole ' + b)
    // Resting in the open Baby sits up. Stopped inside the hole, where there
    // is no room to sit, Baby stays on hands and knees.
    await tv.locator('#view[data-baby="sit"]').waitFor()
    await stand(code, [27.3, 4.75, 0], [21.85, 10.0, 0])
    await tv.waitForTimeout(1500)
    assert.equal(await tv.locator('#view').getAttribute('data-baby'), 'drive')
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/hole.png' })
    // Parent tries the same hole and stays in the kitchens.
    await stand(code, [21.85, 9.2, 0], [21.85, 11.6, 0])
    off = await hold(parent, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[1]) > 9.5)
    a = await still('a')
    await off()
    assert.ok(Math.abs(a[1] - 9.6) < 0.02, 'hole ' + a)
    assert.equal(await tv.getByText('Found each other!').isVisible(), false)

    // A key looks while the stick walks, and letting go of the key leaves the walk.
    await stand(code, [8.6, 9.0, 180], [25, 3, 0])
    off = await hold(parent, 0, 1)
    await parent.keyboard.down('ArrowLeft')
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[2]) < 3)
    await parent.keyboard.up('ArrowLeft')
    a = await pose('a')
    await tv.waitForFunction(
      ([x, z]) => {
        const [nx, nz] = document.querySelector('#tv').dataset.a.split(',').map(Number)
        return Math.hypot(nx - x, nz - z) > 0.5
      },
      a
    )
    await off()
    await still('a')

    // Baby crawls under the dining table and the plates on it come down.
    // Every screen shows the same bill.
    const shows = text =>
      Promise.all([tv, parent, baby].map(page => page.locator('#damage').filter({ hasText: text }).waitFor()))
    // Parent may have clipped something on the walks above, which is allowed
    // now. Stand it back up, so the bill starts from nothing here.
    await (await mf.getD1Database('DB')).prepare('UPDATE games SET broke=NULL WHERE code=?').bind(code).run()
    await tv.locator('#tv[data-broke=""]').waitFor({ state: 'attached' })
    await tv.waitForTimeout(3600)
    for (const page of [tv, parent, baby])
      await page.evaluate(() => {
        for (const key of ['sound', 'sounds', 'heard']) delete document.documentElement.dataset[key]
      })
    assert.equal(await tv.locator('#damage').isVisible(), false)
    if (process.env.PREVIEW) {
      await stand(code, [22.6, 8.3, 125], [7.9, 6.6, 0])
      await tv.waitForTimeout(1500)
      await tv.screenshot({ path: base + '/tv-standing.png' })
    }
    await stand(code, [27.3, 4.75, 0], [24.6, 6.2, 0])
    for (const page of [tv, parent, baby]) await watch(page)
    // The TV notes how far each view turns aside, as it draws.
    await tv.evaluate(() => {
      window.aside = [0, 0]
      const look = () => {
        document.querySelector('#view').dataset.peek.split(' ').forEach((turn, i) => (window.aside[i] = Math.max(window.aside[i], Math.abs(turn))))
        requestAnimationFrame(look)
      }
      look()
    })
    off = await hold(baby, 0, 1)
    await tv.locator('#tv[data-broke="plates"]').waitFor({ state: 'attached' })
    await off()
    await shows('$96')
    // On a phone the bill sits by the player's name, on top of no control and
    // nothing in the footer, however small the phone.
    for (const [width, height] of [[375, 548], [320, 568], [664, 390], [390, 844]]) {
      await baby.setViewportSize({ width, height })
      const pill = await baby.locator('#damage').boundingBox()
      assert.ok(pill.x >= 0 && pill.x + pill.width <= width && pill.y >= 0, 'the bill runs off at ' + width)
      for (const part of ['#look', '#stick', '#pad', '#change-playing', '#reload', '#version', '#who h2']) {
        const at = await baby.locator(part).boundingBox()
        assert.ok(
          pill.x + pill.width <= at.x || at.x + at.width <= pill.x || pill.y + pill.height <= at.y || at.y + at.height <= pill.y,
          `the bill covers ${part} at ${width} by ${height}`
        )
      }
    }
    if (process.env.PREVIEW) await baby.screenshot({ path: base + '/phone-bill.png' })
    await heard(tv, 'fell', 'Baby · Stack of dinner plates +$96')
    // The fall is named in Baby's half of the TV, where it happened, clear of
    // the bill at the top, and on Baby's own phone. Parent's phone, who did
    // nothing, only has the bill.
    let { at: place, bill: pill } = await heard(tv, 'notices', 'b Stack of dinner plates +$96')
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/tv-fall-baby.png' })
    assert.ok(place.y >= pill.y + pill.height, 'the words sit on the bill')
    assert.ok(place.x >= 720 && place.x + place.width <= 1440 && place.y > 0 && place.y + place.height < 900, 'the words sit at ' + JSON.stringify(place))
    await heard(baby, 'status', 'Baby · Stack of dinner plates +$96')
    assert.deepEqual(await parent.evaluate(() => window.said.status), [])
    // The plates are off to Baby's side: the view glances at them and comes back.
    // Parent's view, who did nothing, never turns.
    await tv.waitForFunction(() => window.aside[1] > 0.2)
    await tv.waitForFunction(() => document.querySelector('#view').dataset.peek === '0.00 0.00')
    assert.equal(await tv.evaluate(() => window.aside[0]), 0)
    await tv.locator('.fall').waitFor({ state: 'detached' })
    // Each screen that says it also asks for the sound. Before a first tap or
    // key a browser stays silent, and the page carries on.
    const sound = page => page.evaluate(() => ({ ...document.documentElement.dataset }))
    assert.equal((await sound(tv)).sound, 'oops')
    assert.equal((await sound(baby)).sound, 'oops')
    assert.equal((await sound(parent)).sound, undefined)
    if (process.env.PREVIEW) {
      await stand(code, [22.6, 8.3, 125], [24.6, 6.4, 0])
      await tv.waitForTimeout(1500)
      await tv.screenshot({ path: base + '/tv-plates.png' })
    }
    // Staying there, or coming back, does not charge twice.
    off = await hold(baby, 0, -1)
    await tv.waitForTimeout(700)
    await off()
    await still('b')
    assert.equal(await tv.locator('#bill').innerText(), '$96')
    // Parent brushes past the floor lamp and over it goes. The fall is
    // Parent's: named in Parent's half and on Parent's phone, on one shared bill.
    await stand(code, [7.9, 7.0, 0], [25, 3, 0])
    off = await hold(parent, 0, 1)
    await tv.locator('#tv[data-broke="plates lamp"]').waitFor({ state: 'attached' })
    await off()
    assert.equal(await tv.locator('#tv').getAttribute('data-by'), 'b a')
    await heard(tv, 'fell', 'Parent · Floor lamp +$129')
    ;({ at: place } = await heard(tv, 'notices', 'a Floor lamp +$129'))
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/tv-fall-parent.png' })
    assert.ok(place.x >= 0 && place.x + place.width <= 720, 'the words sit at ' + JSON.stringify(place))
    await heard(parent, 'status', 'Parent · Floor lamp +$129')
    assert.ok(!(await baby.evaluate(() => window.said.status)).some(line => line.includes('lamp')))
    assert.equal((await sound(parent)).sound, 'oops')
    assert.equal((await sound(baby)).sounds, '1')
    // Baby crawling over the same spot afterwards is charged nothing more.
    await stand(code, [27.3, 4.75, 0], [7.9, 7.0, 0])
    off = await hold(baby, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.b.split(',')[1]) > 8.0)
    await off()
    assert.equal(await tv.locator('#tv').getAttribute('data-broke'), 'plates lamp')
    await shows('$225')
    // A reloaded TV still knows the bill.
    await tv.getByRole('button', { name: 'Reload' }).click()
    await tv.locator('#damage').filter({ hasText: '$225' }).waitFor()
    await tv.locator('.where').first().filter({ hasText: /\w/ }).waitFor({ timeout: 60000 })

    // Losing focus lets go of a held stick.
    await stand(code, [8.6, 9.0, 180], [8.6, 5.2, 0])
    off = await hold(parent, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[1]) < 8.8)
    await parent.evaluate(() => window.dispatchEvent(new Event('blur')))
    a = await still('a')
    assert.ok(a[1] > 6.5, 'blur ' + a)
    await off()

    // The Reload buttons keep the room, the URL and the roles.
    const token = page =>
      page.evaluate(code => localStorage.getItem('player-' + code), code)
    const tokens = [await token(parent), await token(baby)]
    await parent.getByRole('button', { name: 'Reload' }).tap()
    await parent.getByText('You’re Parent').waitFor()
    assert.equal(parent.url(), link)
    await tv.getByRole('button', { name: 'Reload' }).click()
    await tv.locator('.where').first().filter({ hasText: /\w/ }).waitFor({ timeout: 60000 })
    assert.deepEqual((await pose('a')).slice(0, 2), a.slice(0, 2))
    assert.equal(tv.url(), url + '/?tv=' + code)

    // They walk toward each other and all three screens celebrate.
    const meet = [await hold(parent, 0, 1), await hold(baby, 0, 1)]
    await found('visible')
    for (const up of meet) await up()
    // The TV shows the two of them in one picture, with the banner in the
    // lower part of the screen, clear of their faces.
    await tv.locator('#view[data-shot="reunion"]').waitFor()
    // The banner carries the bill.
    for (const page of [tv, parent, baby])
      await page.locator('#tab').filter({ hasText: 'Damage: $225' }).waitFor()
    // Hearts float up and confetti falls, and nobody is looking about.
    await tv.waitForFunction(() => {
      const [hearts, paper] = document.querySelector('#view').dataset.party.split(',').map(Number)
      return hearts > 2 && paper > 20
    })
    assert.ok(Math.abs((await faces())[0]) < 0.2, 'Parent faces the baby')
    // The bill's own pill is away, so it covers nobody's head in the hug.
    assert.equal(await tv.locator('#damage').isVisible(), false)
    const banner = await tv.locator('#win div').boundingBox()
    assert.ok(banner.y > 900 * 0.6, 'the banner starts at ' + banner.y)
    assert.equal(await tv.locator('section').first().isVisible(), false)
    if (process.env.PREVIEW)
      for (const wait of [600, 1200, 2500]) {
        await tv.waitForTimeout(wait)
        await tv.screenshot({ path: base + '/tv-found-' + wait + '.png' })
      }
    a = await still('a')
    b = await still('b')
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < reach, `they hug out of reach: parent ${a}, baby ${b}`)
    // Nobody walks during the hug.
    off = await hold(parent, 0, -1)
    await tv.waitForTimeout(700)
    await off()
    assert.deepEqual(await pose('a'), a)

    // Another screen that only knows the room code cannot start a round.
    const stranger = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
    const reply = () =>
      new Promise(resolve =>
        stranger.addEventListener('message', e => resolve(JSON.parse(e.data)), {
          once: true
        })
      )
    await new Promise(resolve => stranger.addEventListener('open', resolve))
    for (const text of ['tv', 'again', 'tv ' + crypto.randomUUID(), 'again', 'm 1 1']) {
      stranger.send(text)
      const seen = await reply()
      assert.deepEqual([seen.round, seen.won], [0, true])
    }
    stranger.close()

    // Baby is level on the floor until Parent lifts it, then leans in the arms.
    const tilt = async () => Number(await tv.locator('#view').getAttribute('data-tilt'))
    await tv.waitForFunction(() => Number(document.querySelector('#view').dataset.tilt) > 0.5)

    // Play again after the whole hug, from a phone: new starts, the same
    // phones and roles.
    await tv.waitForTimeout(5500)
    await baby.getByRole('button', { name: 'Play again' }).tap()
    await tv.locator('#tv[data-round="1"]').waitFor({ state: 'attached' })
    await found('hidden')
    await tv.locator('#view[data-shot="split"]').waitFor()
    // The party is over and swept up.
    await tv.locator('#view[data-party="0,0"]').waitFor()
    // Set down for the new round, Baby is level again and stays level.
    await tv.locator('#view[data-tilt="0.00"]').waitFor()
    await tv.waitForTimeout(800)
    assert.equal(await tilt(), 0)
    // A new round starts with everything standing and nothing owed.
    assert.equal(await tv.locator('#tv').getAttribute('data-broke'), '')
    for (const page of [tv, parent, baby])
      assert.equal(await page.locator('#damage').isVisible(), false)
    assert.equal(await tv.locator('section').first().isVisible(), true)
    const second = starts(code, 1)
    assert.deepEqual(await pose('a'), second[0])
    assert.deepEqual(await pose('b'), second[1])
    assert.notDeepEqual(second, first)
    await parent.getByText('You’re Parent').waitFor()
    await baby.getByText('You’re Baby').waitFor()
    assert.deepEqual([await token(parent), await token(baby)], tokens)
    // The new round plays, and the TV that opened the room can start a third.
    if (process.env.PREVIEW) {
      await stand(code, [8.6, 9.2, 180], [8.6, 6.0, 0])
      await tv.waitForTimeout(1200)
      await tv.screenshot({ path: base + '/tv-after-hug.png' })
    }
    await stand(code, [8.6, 8.0, 180], [8.6, 6.6, 0])
    off = await hold(baby, 0, 1)
    await found('visible')
    await off()
    // Play again early, in the middle of the twirl: level again all the same.
    await tv.waitForFunction(() => Number(document.querySelector('#view').dataset.tilt) > 0.5)
    await tv.waitForTimeout(1000)
    await tv.getByRole('button', { name: 'Play again' }).click()
    await tv.locator('#tv[data-round="2"]').waitFor({ state: 'attached' })
    await found('hidden')
    await tv.locator('#view[data-tilt="0.00"]').waitFor()
    await tv.waitForTimeout(800)
    assert.equal(await tilt(), 0)

    assert.deepEqual(outside, [], 'requests left the Site')
    assert.deepEqual(errors, [])
  }
)

test(
  'old phone pages and an old Worker still walk and look, and an old bill is dropped',
  { timeout: 120000 },
  async t => {
    const { mf, url, browser, hold } = await party(t)
    const { code } = await (await fetch(url + '/rooms', { method: 'POST' })).json()
    const old = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
    t.after(() => old.close())
    const say = text =>
      new Promise(resolve => {
        old.addEventListener('message', e => resolve(JSON.parse(e.data)), { once: true })
        old.send(text)
      })
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
    await new Promise(resolve => old.addEventListener('open', resolve))
    const joined = await say(crypto.randomUUID())
    assert.equal(joined.role, 'a')
    const [x, z, heading] = joined.p[0]
    // The 0.6.0 page sends turn and forward only: it walks straight ahead.
    await say('m 0 1')
    await wait(400)
    let now = (await say('m 0 0')).p[0]
    const far = Math.hypot(now[0] - x, now[1] - z)
    assert.ok(far > 0.5 && far < 2.7 * 0.6, 'walked ' + far)
    assert.equal(now[2], heading)
    // It never looks up or down: the gaze stays level.
    assert.deepEqual(now.slice(7), [0, 0])
    // It turns in place, at the Worker's rate and no faster.
    let before = now
    await say('m 1 0')
    await wait(400)
    now = (await say('m 0 0')).p[0]
    assert.deepEqual(now.slice(0, 2), before.slice(0, 2))
    const swung = Math.atan2(Math.sin(now[2] - before[2]), Math.cos(now[2] - before[2]))
    assert.ok(swung > 0.4 && swung < 1.6 * 0.6, 'turned ' + swung)
    // The same socket may send the new push: a sidestep, facing the same way.
    before = now
    const held = (await say('m 0 0 -1')).p[0]
    assert.equal(held[6], -1)
    await wait(400)
    now = (await say('m 0 0 0')).p[0]
    assert.ok(Math.hypot(now[0] - before[0], now[1] - before[1]) > 0.3)
    assert.equal(now[2], before[2])
    assert.deepEqual(now.slice(7), [0, 0])
    // And the 0.8.0 push: looking up, which moves and turns nobody, stops at
    // the top however long it is held, and stays there.
    before = now
    assert.equal((await say('m 0 0 0 1')).p[0][8], 1)
    await wait(300)
    now = (await say('m 0 0 0 0')).p[0]
    assert.ok(now[7] > 0.3 && now[7] < 1, 'looked up ' + now[7])
    assert.deepEqual(now.slice(0, 3), before.slice(0, 3))
    for (let i = 0; i < 3; i++) {
      await say('m 0 0 0 1')
      await wait(350)
    }
    now = (await say('m 0 0 0 0')).p[0]
    assert.equal(now[7], 1)
    await wait(300)
    assert.equal((await say('sync')).p[0][7], 1)
    // An old push from here on walks and keeps the gaze where it was left.
    await say('m 0 1')
    await wait(200)
    now = (await say('m 0 0')).p[0]
    assert.equal(now[7], 1)
    for (let i = 0; i < 4; i++) {
      await say('m 0 0 0 -1')
      await wait(350)
    }
    now = (await say('m 0 0 0 0')).p[0]
    assert.equal(now[7], -1)
    // Anything else is no push at all.
    for (const text of ['m 0 0 2', 'm 0 0 1 2', 'm 0 0 0 0 1', 'm 0 0 x']) {
      await say(text)
      await wait(200)
      assert.deepEqual((await say('sync')).p[0].slice(0, 3), now.slice(0, 3), text)
    }

    // The bill belongs to its round. A list another round left behind, as
    // when an older Worker handles Play again, counts for nothing, and so
    // does a missing list.
    const db = await mf.getD1Database('DB')
    const owe = async broke => {
      await db.prepare('UPDATE games SET broke=? WHERE code=?').bind(broke, code).run()
      const { broke: list, cost } = await say('sync')
      return [list, cost]
    }
    assert.deepEqual(await owe('["0:plates"]'), [['plates'], 96])
    assert.deepEqual(await owe('["7:lamp","0:plates"]'), [['plates'], 96])
    assert.deepEqual(await owe('["plates"]'), [[], 0])
    assert.deepEqual(await owe(null), [[], 0])
    await db.prepare('UPDATE games SET broke=?, round=1 WHERE code=?').bind('["0:plates"]', code).run()
    const next = await say('sync')
    assert.deepEqual([next.round, next.broke, next.cost], [1, [], 0])

    // The other way round: today's page with a Worker from 0.7.0, which
    // answers with seven numbers a player and refuses a push of four. The
    // page sends it three, so walking and turning still work.
    const page = await browser.newPage(phone)
    const sent = []
    await page.routeWebSocket(/\/ws\//, ws => {
      const server = ws.connectToServer()
      ws.onMessage(text => {
        if (text.startsWith('m ')) sent.push(text)
        if (!/^m( \S+){4}$/.test(text)) server.send(text)
      })
      server.onMessage(text => {
        const state = JSON.parse(text)
        if (state.p) state.p = state.p.map(player => player.slice(0, 7))
        ws.send(JSON.stringify(state))
      })
    })
    await page.goto(url + '/?join=' + code)
    await page.getByText('You’re Baby').waitFor()
    const started = (await say('sync')).p[1]
    let off = await hold(page, 0.7, 0.7, '#look')
    await wait(500)
    await off()
    off = await hold(page, 0, 1)
    await wait(500)
    await off()
    await wait(300)
    const ended = (await say('sync')).p[1]
    assert.ok(sent.length > 2 && sent.every(text => /^m( -?[\d.]+){3}$/.test(text)), sent.join(', '))
    assert.ok(Math.hypot(ended[0] - started[0], ended[1] - started[1]) > 0.3, 'the baby stood still')
    assert.notEqual(ended[2], started[2])
    assert.equal(ended[7], 0)
  }
)

test(
  'every screen keeps itself awake while it is in a room',
  { timeout: 120000 },
  async t => {
    const { mf, url, tv, parent, baby, errors, stand, hold, found } = await party(t)
    // A stand-in for the browser's wake lock that counts what is asked of it.
    const mock = refuse => {
      const wake = (window.wake = { asked: 0, held: 0, refuse })
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          async request(kind) {
            wake.asked++
            if (kind !== 'screen' || wake.refuse) throw new DOMException('refused', 'NotAllowedError')
            wake.held++
            const lock = new EventTarget()
            lock.release = async () => {
              wake.held--
              lock.dispatchEvent(new Event('release'))
            }
            return (wake.last = lock)
          }
        }
      })
    }
    await tv.addInitScript(mock, false)
    await parent.addInitScript(mock, false)
    // Baby's phone refuses at first, as an iPhone in low power mode does.
    await baby.addInitScript(mock, true)
    await baby.addInitScript(() => {
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args)
          window.roomSocket = this
          // Simulate a 0.4.0 Worker during the first connection. It sends
          // six fields per player, no bill, and understands two-axis pushes.
          if (!window.reconnected) {
            window.reconnected = true
            this.addEventListener('message', event => {
              const state = JSON.parse(event.data)
              delete state.broke
              delete state.cost
              state.p = state.p.map(p => p.slice(0, 6))
              Object.defineProperty(event, 'data', { value: JSON.stringify(state) })
            })
            this.send = data => {
              if (data.startsWith('m ')) window.oldPush = data
              super.send(data)
            }
          }
        }
      }
    })
    const wake = page => page.evaluate(() => ({ asked: window.wake.asked, held: window.wake.held }))
    const holds = (page, n) => page.waitForFunction(n => window.wake.held === n, n)
    await tv.goto(url)
    await tv.locator('#code').filter({ hasText: /^\d{6}$/ }).waitFor()
    const code = await tv.locator('#code').innerText()
    // Nothing is asked for before a phone is in a room.
    await parent.goto(url)
    await parent.getByLabel('Enter the TV code').waitFor()
    assert.deepEqual(await wake(parent), { asked: 0, held: 0 })
    await parent.goto(url + '/?join=' + code)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url + '/?join=' + code)
    await baby.getByText('You’re Baby').waitFor()
    await holds(tv, 1)
    await holds(parent, 1)
    // Refused: the game plays on, and the first touch asks again.
    assert.ok((await wake(baby)).asked >= 1)
    assert.equal((await wake(baby)).held, 0)
    await baby.evaluate(() => (window.wake.refuse = false))
    await baby.locator('#who h2').tap()
    await holds(baby, 1)
    const release = await hold(baby, 0, 1)
    await baby.waitForFunction(() => /^m 0 0\.\d+$/.test(window.oldPush))
    await release()
    await baby.waitForFunction(() => window.oldPush === 'm 0 0')
    // The browser lets go when the page is hidden. Coming back asks again.
    await parent.evaluate(() => window.wake.last.release())
    await holds(parent, 0)
    await parent.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await holds(parent, 1)
    // A dropped connection that comes back asks again too.
    await baby.evaluate(() => window.wake.last.release())
    await holds(baby, 0)
    await baby.evaluate(() => window.roomSocket.close())
    await baby.getByText('Reconnecting…').waitFor()
    await holds(baby, 1)
    // Still held on the win screen, and into the next round.
    await tv.locator('#load:empty').waitFor({ state: 'attached' })
    await stand(code, [8.6, 8.0, 180], [8.6, 6.6, 0])
    const off = await hold(baby, 0, 1)
    await found('visible')
    await off()
    await tv.waitForTimeout(1200)
    for (const page of [tv, parent, baby]) assert.equal((await wake(page)).held, 1)
    await parent.getByRole('button', { name: 'Play again' }).tap()
    await found('hidden')
    for (const page of [tv, parent, baby]) assert.equal((await wake(page)).held, 1)
    // Never more than one at a time.
    for (const page of [tv, parent, baby]) assert.ok((await wake(page)).asked <= 4)
    // The room closes: the phone is out of it and lets the screen sleep.
    const db = await mf.getD1Database('DB')
    await db.prepare('DELETE FROM games WHERE code=?').bind(code).run()
    await parent.getByLabel('Enter the TV code').waitFor()
    await holds(parent, 0)
    await holds(tv, 0)
    assert.deepEqual(errors, [])
  }
)

test(
  'a room from 0.2.0 moves into the showroom with its seats',
  { timeout: 120000 },
  async t => {
    const { mf, url, tv, parent, baby, errors, pose, hold, found } = await party(t)
    // The live table and a half-played room exactly as 0.2.0 wrote them.
    const db = await mf.getD1Database('DB')
    await db.exec(
      'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0, maze TEXT, w INTEGER, round INTEGER DEFAULT 0, host TEXT)'
    )
    const keys = [crypto.randomUUID(), crypto.randomUUID()]
    await db
      .prepare(
        'INSERT INTO games(code,expires,a,b,akey,bkey,round) VALUES(?,?,?,?,?,?,?)'
      )
      .bind('123456', Date.now() + 3000000, 42, 44, ...keys, 3)
      .run()
    // A phone still on the 0.2.0 page is told to reload.
    const old = new WebSocket(url.replace('http', 'ws') + '/ws/123456')
    t.after(() => old.close())
    const say = text =>
      new Promise(resolve => {
        old.addEventListener('message', e => resolve(JSON.parse(e.data)), {
          once: true
        })
        old.send(text)
      })
    await new Promise(resolve => old.addEventListener('open', resolve))
    assert.equal((await say(keys[0])).role, 'a')
    assert.deepEqual(await say('up'), { error: 'New version. Press Reload.' })
    const seat = (page, key) =>
      page.addInitScript(
        key => localStorage.setItem('player-123456', key),
        key
      )
    await seat(parent, keys[0])
    await seat(baby, keys[1])
    // This phone's browser has no wake lock at all, and plays all the same.
    await baby.addInitScript(() =>
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
    )
    await tv.goto(url + '/?tv=123456')
    await baby.goto(url + '/?join=123456')
    await baby.getByText('You’re Baby').waitFor()
    await parent.goto(url + '/?join=123456')
    await parent.getByText('You’re Parent').waitFor()
    await tv.locator('#tv[data-round="3"]').waitFor({ state: 'attached' })
    assert.deepEqual([await pose('a'), await pose('b')], starts('123456', 3))
    const off = await hold(baby, 0, 1)
    await tv.waitForFunction(
      x => Number(document.querySelector('#tv').dataset.b.split(',')[0]) !== x,
      (await pose('b'))[0]
    )
    await off()
    await found('hidden')
    assert.deepEqual(errors, [])
  }
)

test(
  'a joined phone can change TV rooms without moving or reconnecting to the old room',
  { timeout: 120000 },
  async t => {
    const { browser, mf, url, tv, parent, baby, errors } = await party(t)
    const tvB = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    await legacyTV(tvB, url)
    const parentB = await browser.newPage(phone)
    const babyB = await browser.newPage(phone)
    for (const page of [tvB, parentB, babyB]) {
      page.on('pageerror', e => errors.push(e.message))
      page.setDefaultTimeout(15000)
    }
    async function openRoom(page) {
      await page.goto(url + '/?tv')
      const code = page.locator('#code').filter({ hasText: /^\d{6}$/ })
      await code.waitFor()
      return code.innerText()
    }
    const a = await openRoom(tv), b = await openRoom(tvB)
    assert.notEqual(a, b)
    const { code: expired } = await (await fetch(url + '/rooms', { method: 'POST' })).json()
    const db = await mf.getD1Database('DB')
    await db.prepare('UPDATE games SET expires=0 WHERE code=?').bind(expired).run()
    const row = code => db.prepare('SELECT * FROM games WHERE code=?').bind(code).first()
    const sockets = []
    parent.on('websocket', ws => sockets.push(ws))
    const qr = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    await parent.goto(jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height).data)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url + '/?join')
    await baby.getByLabel('Enter the TV code').fill(a)
    await baby.getByRole('button', { name: 'Join game' }).tap()
    await baby.getByText('You’re Baby').waitFor()
    await parentB.goto(url + '/?join=' + b)
    await parentB.getByText('You’re Parent').waitFor()
    await babyB.goto(url + '/?join=' + b)
    await babyB.getByText('You’re Baby').waitFor()
    const old = sockets.find(ws => ws.url().endsWith('/ws/' + a))
    const original = await row(a)
    const occupied = await row(b)
    const change = parent.getByRole('button', { name: 'Change room', exact: true })
    const dialog = parent.getByRole('dialog', { name: 'Change room' })
    const code = dialog.getByLabel('Enter the new six-digit TV code')
    const join = dialog.getByRole('button', { name: 'Join room' })
    const cancel = dialog.getByRole('button', { name: 'Cancel' })
    const stillInA = async () => {
      assert.equal(parent.url(), url + '/?join=' + a)
      assert.equal(old.isClosed(), false)
      assert.equal(sockets.filter(ws => ws.url().endsWith('/ws/' + a)).length, 1)
      const current = await row(a)
      assert.deepEqual([current.akey, current.bkey], [original.akey, original.bkey])
    }

    await change.tap()
    await code.fill('123')
    await join.tap()
    assert.equal(await code.evaluate(input => input.validity.patternMismatch), true)
    assert.equal(sockets.length, 1)
    for (const [attempt, message] of [
      ['000000', 'Room not found or expired. Check the TV code.'],
      [expired, 'Room not found or expired. Check the TV code.'],
      [b, 'Both phones are connected. Try another room.']
    ]) {
      await code.fill(attempt)
      await join.tap()
      await dialog.getByRole('status').filter({ hasText: message }).waitFor()
      await stillInA()
    }
    await cancel.tap()
    await dialog.waitFor({ state: 'hidden' })
    await parent.getByText('You’re Parent').waitFor()

    // Cancel while there's an unanswered handshake. Both the candidate
    // socket and any automatic retry must go away.
    const handshake = Promise.withResolvers()
    const pendingClose = Promise.withResolvers()
    let stall = true
    let attempts = 0
    await parent.routeWebSocket('**/ws/' + b, ws => {
      attempts++
      if (!stall) return ws.connectToServer()
      ws.onMessage(handshake.resolve)
      ws.onClose(pendingClose.resolve)
    })
    await change.tap()
    await code.fill(b)
    await join.tap()
    assert.match(await handshake.promise, /^choose [a-f0-9-]{36}$/)
    await cancel.tap()
    await pendingClose.promise
    await stillInA()
    assert.equal(attempts, 1)
    assert.deepEqual([(await row(b)).akey, (await row(b)).bkey], [occupied.akey, occupied.bkey])
    stall = false

    // Change room stays available on the win screen and after replay.
    await db.prepare('UPDATE games SET won=1 WHERE code=?').bind(a).run()
    await parent.locator('#win').waitFor()
    await parent.locator('#win').getByRole('button', { name: 'Change room' }).tap()
    await cancel.tap()
    await parent.getByRole('button', { name: 'Play again' }).tap()
    await parent.locator('#win').waitFor({ state: 'hidden' })

    // Free Baby in B while its other phone remains connected.
    await babyB.context().close()
    await db.prepare('UPDATE games SET btime=0 WHERE code=?').bind(b).run()
    await tv.locator('#tv[data-round="1"]').waitFor({ state: 'attached' })
    const heading = (await tv.locator('#tv').getAttribute('data-a')).split(',')[2]
    await parent.keyboard.down('q')
    await tv.waitForFunction(before =>
      document.querySelector('#tv').dataset.a.split(',')[2] !== before, heading)
    const oldClosed = old.waitForEvent('close')
    await change.tap()
    await code.fill(b)
    await stillInA()
    await join.tap()
    await parent.getByText('You’re Baby').waitFor()
    await oldClosed
    await parent.keyboard.up('q')
    assert.equal(parent.url(), url + '/?join=' + b)
    const stopped = await row(a)
    assert.equal(JSON.parse(stopped.ap)[3], 0)
    const seated = await row(b)
    assert.equal(seated.akey, occupied.akey)
    assert.notEqual(seated.bkey, occupied.bkey)
    assert.notEqual(seated.bkey, original.akey)
    assert.equal(JSON.parse(seated.bp)[3], 0)
    const bBaby = (await tvB.locator('#tv').getAttribute('data-b')).split(',')[2]
    await parent.keyboard.down('q')
    await tvB.waitForFunction(before =>
      document.querySelector('#tv').dataset.b.split(',')[2] !== before, bBaby)
    await parent.keyboard.up('q')

    const aBaby = JSON.parse(stopped.bp)[2]
    await baby.keyboard.down('q')
    await tv.waitForFunction(heading =>
      Number(document.querySelector('#tv').dataset.b?.split(',')[2]) !== heading, aBaby)
    await baby.keyboard.up('q')
    // Leave the original page running past the 650 ms reconnect delay.
    await parent.waitForTimeout(850)
    assert.equal(sockets.filter(ws => ws.url().endsWith('/ws/' + a)).length, 1)
    await parent.reload()
    await parent.getByText('You’re Baby').waitFor()
    await change.waitFor()
    assert.equal(parent.url(), url + '/?join=' + b)
    assert.equal((await row(b)).bkey, seated.bkey)
    assert.equal((await row(b)).round, occupied.round)
    assert.equal(attempts, 3)
    const finalA = await row(a)
    assert.equal(finalA.atime, stopped.atime)
    assert.equal(finalA.ap, stopped.ap)
    assert.equal(finalA.round, 1)
    assert.equal(finalA.bkey, original.bkey)
    assert.equal(await tv.locator('#code').innerText(), a)
    assert.equal(await tvB.locator('#code').innerText(), b)
    assert.equal(sockets.filter(ws => ws.url().endsWith('/ws/' + a)).length, 1)
    assert.deepEqual(errors, [])
  }
)

test(
  'the classic tile store still plays beside the showroom',
  { timeout: 120000 },
  async t => {
    const { url, tv, parent, baby, errors } = await party(t)
    await tv.goto(url)
    await tv.getByRole('link', { name: 'Classic store' }).click()
    await tv.locator('#code').filter({ hasText: /^\d{6}$/ }).waitFor()
    const code = await tv.locator('#code').innerText()
    assert.equal(tv.url(), url + '/classic/?tv=' + code)
    const png = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    const link = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
      .data
    assert.equal(link, url + '/classic/?join=' + code)
    await parent.goto(link)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url + '/classic/')
    await baby.getByLabel('Enter the TV code').fill(code)
    await baby.getByText('Join game').tap()
    await baby.getByText('You’re Baby').waitFor()
    await tv.locator('#goal').waitFor()
    // An arrow button steps Parent one tile along an aisle.
    const board = tv.locator('section canvas').first()
    const w = Number(await tv.locator('#tv').getAttribute('data-w'))
    const cells = await tv.locator('#tv').getAttribute('data-maze')
    const from = Number(await board.getAttribute('data-tile'))
    const [name, to] = [
      ['up', from - w],
      ['down', from + w],
      ['left', from - 1],
      ['right', from + 1]
    ].find(([, tile]) => cells[tile] === '.')
    await parent.getByRole('button', { name, exact: true }).tap()
    await tv.locator(`section:first-child canvas[data-tile="${to}"]`).waitFor()
    // The way back to the showroom.
    await tv.getByRole('link', { name: 'Back to the showroom' }).click()
    await tv.locator('#view').waitFor()
    assert.deepEqual(errors, [])
  }
)

test('showroom phones choose roles, agree to swap and choose again after Change room',
  { timeout: 120000 },
  async t => {
    const { browser, mf, url, tv, parent, baby, errors } = await party(t, { roles: true })
    const tvB = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const open = async page => {
      await page.goto(url + '/?tv')
      const code = page.locator('#code').filter({ hasText: /^\d{6}$/ })
      await code.waitFor()
      return code.innerText()
    }
    const a = await open(tv), b = await open(tvB)
    const db = await mf.getD1Database('DB')
    const room = code => db.prepare('SELECT * FROM games WHERE code=?').bind(code).first()
    const joined = page => page.locator('#role-picker')
    const pick = (menu, name) => menu.getByRole('button', { name, exact: true }).tap()
    const link = url + '/?join=' + a

    await baby.goto(link)
    await pick(joined(baby), 'Baby')
    await joined(baby).getByRole('status').filter({ hasText: 'You picked Baby' }).waitFor()
    await tv.locator('#b').filter({ hasText: 'Picked' }).waitFor()
    assert.equal((await room(a)).bkey, null)
    await baby.reload()
    await joined(baby).getByRole('status').filter({ hasText: 'You picked Baby' }).waitFor()

    await parent.goto(url + '/?join')
    await parent.getByLabel('Enter the TV code').fill(a)
    await parent.getByRole('button', { name: 'Join game' }).tap()
    assert.equal(await joined(parent).getByRole('button', { name: 'Baby · Taken' }).isDisabled(), true)
    await pick(joined(parent), 'Random · Coin toss')
    await parent.getByRole('heading', { name: 'You’re Parent' }).waitFor()
    await baby.getByRole('heading', { name: 'You’re Baby' }).waitFor()
    const seats = await room(a)

    await db.prepare('UPDATE games SET won=1 WHERE code=?').bind(a).run()
    const replay = page => page.getByRole('region', { name: 'Choose roles for the next round' })
    await pick(replay(parent), 'Swap roles')
    await pick(replay(baby), 'Keep roles')
    assert.equal((await room(a)).round, 0)
    await pick(replay(baby), 'Swap roles')
    await parent.getByRole('heading', { name: 'You’re Baby' }).waitFor()
    await baby.getByRole('heading', { name: 'You’re Parent' }).waitFor()
    const swapped = await room(a)
    assert.deepEqual([swapped.akey, swapped.bkey, swapped.round], [seats.bkey, seats.akey, 1])
    await baby.reload()
    await baby.getByRole('heading', { name: 'You’re Parent' }).waitFor()

    const change = parent.getByRole('button', { name: 'Change room', exact: true })
    const dialog = parent.getByRole('dialog', { name: 'Change room' })
    async function enterB() {
      await change.tap()
      await dialog.getByLabel('Enter the new six-digit TV code').fill(b)
      await pick(dialog, 'Join room')
      await dialog.getByRole('heading', { name: 'Choose a role' }).waitFor()
    }
    await enterB()
    assert.equal(parent.url(), link)
    await pick(dialog, 'Cancel')
    assert.equal((await room(b)).roles, '[]')
    await enterB()
    await pick(dialog, 'Baby')
    await joined(parent).getByRole('status').filter({ hasText: 'You picked Baby' }).waitFor()
    assert.equal(parent.url(), url + '/?join=' + b)
    assert.equal((await room(a)).akey, swapped.akey)
    await baby.getByRole('heading', { name: 'You’re Parent' }).waitFor()
    assert.deepEqual(errors, [])
  }
)

test('simultaneous role claims, random and replay are atomic across sockets',
  { timeout: 60000 },
  async t => {
    const { url, mf } = await party(t)
    const db = await mf.getD1Database('DB')
    async function room() {
      const { code } = await (await fetch(url + '/rooms?roles', { method: 'POST' })).json()
      return {
        code,
        read: () => db.prepare('SELECT * FROM games WHERE code=?').bind(code).first(),
        win: () => db.prepare('UPDATE games SET won=1 WHERE code=?').bind(code).run()
      }
    }
    async function phone(code, key = crypto.randomUUID(), legacy = false) {
      const ws = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
      t.after(() => ws.close())
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true })
        ws.addEventListener('error', reject, { once: true })
      })
      const say = data => new Promise(resolve => {
        ws.addEventListener('message', e => resolve(JSON.parse(e.data)), { once: true })
        ws.send(data)
      })
      return { key, say, state: await say(legacy ? key : 'choose ' + key) }
    }

    const explicit = await room()
    const [one, two] = await Promise.all([phone(explicit.code), phone(explicit.code)])
    const results = await Promise.all([one.say('pick a'), two.say('pick a')])
    const winner = results.findIndex(state => state.lobby.selected === 'a')
    assert.ok(winner === 0 || winner === 1)
    assert.deepEqual(results[1 - winner].lobby.busy, ['a'])
    const seats = winner === 0 ? [one, two] : [two, one]
    assert.equal((await seats[1].say('pick b')).role, 'b')
    assert.equal((await seats[0].say('sync')).role, 'a')
    assert.deepEqual([(await explicit.read()).akey, (await explicit.read()).bkey], seats.map(p => p.key))
    assert.match((await phone(explicit.code)).state.error, /Both phones/)

    const random = await room()
    const [first, second] = await Promise.all([phone(random.code), phone(random.code)])
    await Promise.all([first.say('pick random'), second.say('pick random')])
    const before = await random.read()
    assert.deepEqual(new Set([before.akey, before.bkey]), new Set([first.key, second.key]))
    assert.equal((await phone(random.code, first.key)).state.role, before.akey === first.key ? 'a' : 'b')

    for (const [round, choice] of [[0, 'keep'], [1, 'random']]) {
      await random.win()
      await Promise.all([first.say(`replay ${round} ${choice}`), second.say(`replay ${round} ${choice}`)])
      const now = await random.read()
      assert.equal(now.round, round + 1)
      assert.equal(now.won, 0)
      assert.deepEqual(new Set([now.akey, now.bkey]), new Set([first.key, second.key]))
      if (choice === 'keep') assert.equal(now.akey, before.akey)
      await first.say(`move ${round} 1 1 0 0`)
      const stale = await random.read()
      assert.equal(stale.ap, now.ap)
      assert.equal(stale.bp, now.bp)
      const moved = await first.say(`move ${round + 1} 1 0 0 0`)
      assert.equal(moved.p[moved.role === 'a' ? 0 : 1][3], 1)
    }

    const mixed = await room()
    const modern = await phone(mixed.code)
    assert.equal((await modern.say('pick b')).lobby.selected, 'b')
    const old = await phone(mixed.code, crypto.randomUUID(), true)
    assert.equal(old.state.role, 'a')
    assert.equal((await modern.say('sync')).role, 'b')
    assert.equal((await mixed.read()).roles, null)
    assert.equal((await old.say('m 1 0')).p[0][3], 1)
  }
)

test('a replay vote compares both seat keys even when a replacement leaves identical votes',
  { timeout: 30000 },
  async t => {
    const { url, mf } = await party(t)
    const db = await mf.getD1Database('DB')
    const { code } = await (await fetch(url + '/rooms?roles', { method: 'POST' })).json()
    const read = () => db.prepare('SELECT * FROM games WHERE code=?').bind(code).first()
    const now = Date.now()
    const hour = 3600000
    const [parent, baby, replacement] = Array.from({ length: 3 }, () => crypto.randomUUID())
    const place = JSON.stringify([1, 1, 0, 0, 0, now])
    const ready = (count, roles) => db.prepare(
      'UPDATE games SET akey=?, bkey=?, roles=?, round=?, won=1 WHERE code=?'
    ).bind(parent, baby, roles, count, code).run()

    // Use real D1 writes, with a replacement injected just before the first
    // compare-and-set. This makes both races deterministic.
    function replacing(seat, roles) {
      let once = true
      return { prepare(sql) {
        return { bind(...args) {
          return { async first() {
            if (once) {
              once = false
              await db.prepare(`UPDATE games SET ${seat}key=?, roles=? WHERE code=?`)
                .bind(replacement, roles, code).run()
            }
            return db.prepare(sql).bind(...args).first()
          } }
        } }
      } }
    }
    const replay = (shim, round) => voteReplay({
      db: shim, code, key: parent, data: `replay ${round} swap`, now, hour, read,
      placed: () => [place, place]
    })

    await ready(0, '[]')
    await replay(replacing('a', '[]'), 0)
    let row = await read()
    assert.deepEqual([row.akey, row.bkey, row.roles, row.round, row.won], [replacement, baby, '[]', 0, 1])

    await ready(1, '[null,"swap"]')
    // The new Baby has independently voted for Swap. The retry may apply
    // both current votes, but must never bring back the departing Baby.
    await replay(replacing('b', '[null,"swap"]'), 1)
    row = await read()
    assert.deepEqual([row.akey, row.bkey, row.roles, row.round, row.won], [replacement, parent, '[]', 2, 0])
  }
)
