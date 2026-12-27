import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare } from 'miniflare'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { best, framing, stand as cameraAt, roof } from '../src/showroom/camera.js'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, reach, reunited, starts } from '../src/showroom/sim.js'
import { ROUTE, SHORTCUTS, STARTS, blocked, BABY } from '../src/showroom/kit.js'
import { bill, breakables, bumped } from '../src/showroom/breakables.js'
import { nickname, version } from '../src/version.js'

const label = version + ' · ' + nickname
const base = homedir() + '/.cache/lost-in-the-store/third-person'
const phone = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true
}

// The actual Worker with local D1, a TV and two phones in separate contexts.
async function party(t) {
  await mkdir(base, { recursive: true })
  const scratch = await mkdtemp(base + '/play-')
  process.env.TMPDIR = scratch
  t.after(() => rm(scratch, { recursive: true, force: true }))
  const mf = new Miniflare({
    modules: true,
    scriptPath: 'site/dist/server/index.js',
    d1Databases: ['DB'],
    host: '127.0.0.1',
    compatibilityDate: '2026-06-01'
  })
  t.after(() => mf.dispose())
  const url = (await mf.ready).origin
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const tv = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const parent = await browser.newPage(phone),
    baby = await browser.newPage(phone)
  const errors = []
  for (const page of [tv, parent, baby]) {
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => errors.push(e.message))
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
  // The top stick, '#look', only reads x.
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
  const found = state =>
    Promise.all(
      [tv, parent, baby].map(page =>
        page.getByText('Found each other!').waitFor({ state })
      )
    )
  return { browser, mf, url, tv, parent, baby, errors, pose, stand, hold, thumbs, still, found }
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

test('the baby can reach every breakable thing and bumps each once', () => {
  assert.ok(breakables.length >= 5)
  for (const { id, price, near: [x0, z0, x1, z1] } of breakables) {
    assert.ok(price > 0 && Number.isInteger(price))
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
  for (let round = 0; round < STARTS.length; round++)
    assert.deepEqual(bumped(...starts('123456', round)[1].slice(0, 2), []), [])
  assert.equal(bill(['plates', 'lamp']), 225)
  assert.equal(bill([]), 0)
})

test(
  'TV and two phones walk the showroom to a reunion and play again',
  { timeout: 240000 },
  async t => {
    const { url, tv, parent, baby, errors, pose, stand, hold, thumbs, still, found } =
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
    assert.equal(label, '0.7.0 · Two Thumbs')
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
      const parts = ['#look', '#stick', '#pad', '#reload', '#version', '#who']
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
    for (const until = Date.now() + 1500; Date.now() < until; ) {
      for (const who of ['a', 'b']) {
        const now = await pose(who)
        const step = Math.hypot(now[0] - before[who][0], now[1] - before[who][1])
        assert.ok(step < 1.3, who + ' jumped ' + step)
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
    assert.ok(!Number.isInteger(a[1]) && !Number.isInteger(b[0]))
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
    off = await hold(parent, 0.2, 0, '#look')
    await tv.waitForTimeout(500)
    await off()
    off = await hold(parent, 0.1, 0.1)
    await tv.waitForTimeout(500)
    await off()
    assert.deepEqual(await still('a'), turned)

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
    await tv.waitForTimeout(900)
    a = await still('a')
    await off()
    assert.ok(Math.abs(a[0] - 0.4) < 0.02 && Math.abs(a[1] - 15.1) < 0.02, 'wall ' + a)

    // Furniture stops Parent: the living room sofa. The cross walks here.
    await stand(code, [4.6, 7.4, 0], [25, 3, 0])
    await parent.mouse.move(...up)
    await parent.mouse.down()
    await tv.waitForTimeout(900)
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
    await tv.waitForTimeout(900)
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
    assert.equal(await tv.locator('#damage').isVisible(), false)
    if (process.env.PREVIEW) {
      await stand(code, [22.6, 8.3, 125], [7.9, 6.6, 0])
      await tv.waitForTimeout(1500)
      await tv.screenshot({ path: base + '/tv-standing.png' })
    }
    await stand(code, [27.3, 4.75, 0], [24.6, 6.2, 0])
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
      for (const part of ['#look', '#stick', '#pad', '#reload', '#version', '#who h2']) {
        const at = await baby.locator(part).boundingBox()
        assert.ok(
          pill.x + pill.width <= at.x || at.x + at.width <= pill.x || pill.y + pill.height <= at.y || at.y + at.height <= pill.y,
          `the bill covers ${part} at ${width} by ${height}`
        )
      }
    }
    if (process.env.PREVIEW) await baby.screenshot({ path: base + '/phone-bill.png' })
    await tv.locator('#fell').filter({ hasText: 'Stack of dinner plates +$96' }).waitFor()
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
    // Parent walking into the floor lamp leaves it standing. Baby topples it,
    // and the bill adds up.
    await stand(code, [7.9, 7.0, 0], [25, 3, 0])
    off = await hold(parent, 0, 1)
    await tv.waitForFunction(() => Number(document.querySelector('#tv').dataset.a.split(',')[1]) > 8.2)
    await off()
    assert.equal(await tv.locator('#tv').getAttribute('data-broke'), 'plates')
    await stand(code, [27.3, 4.75, 0], [7.9, 7.0, 0])
    off = await hold(baby, 0, 1)
    await tv.locator('#tv[data-broke="plates lamp"]').waitFor({ state: 'attached' })
    await off()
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
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < reach)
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
  'a phone page from before 0.7.0 still walks and looks, and an old bill is dropped',
  { timeout: 120000 },
  async t => {
    const { mf, url } = await party(t)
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
    assert.equal(now.length, 7)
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
    // Anything else is no push at all.
    for (const text of ['m 0 0 2', 'm 0 0 1 1', 'm 0 0 x']) {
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
