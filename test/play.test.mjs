import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare } from 'miniflare'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, reach, reunited, starts } from '../src/showroom/sim.js'
import { ROUTE, SHORTCUTS, STARTS, blocked, BABY } from '../src/showroom/kit.js'
import { bill, breakables, bumped } from '../src/showroom/breakables.js'
import { nickname, version } from '../src/version.js'

const label = version + ' · ' + nickname
const base = homedir() + '/.cache/lost-in-the-store'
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
  const hold = async (page, x, y) => {
    const stick = await page.locator('#stick').boundingBox()
    const centre = [stick.x + stick.width / 2, stick.y + stick.height / 2]
    await page.mouse.move(...centre)
    await page.mouse.down()
    await page.mouse.move(
      centre[0] + x * stick.width * 0.45,
      centre[1] - y * stick.width * 0.45
    )
    return () => page.mouse.up()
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
  return { browser, mf, url, tv, parent, baby, errors, pose, stand, hold, still, found }
}

const { colliders } = layout()

test('the Worker walks the route and keeps the shortcuts for the baby', () => {
  // Hold forward along a straight line for as long as it should take.
  const walk = (who, [x, z, tx, tz], spare = 0.3) => {
    const far = Math.hypot(tx - x, tz - z)
    const [ex, ez] = advance(
      colliders,
      bodies[who],
      [x, z, Math.atan2(tx - x, tz - z)],
      0,
      1,
      far / bodies[who].speed + spare
    )
    return Math.hypot(ex - x, ez - z) / far
  }
  assert.equal(SHORTCUTS.length, 9)
  for (const { name, path } of SHORTCUTS) {
    assert.ok(walk('b', path, 0) > 0.97, 'the baby is stopped at the ' + name)
    assert.ok(walk('a', path) < 0.9, 'the parent gets through the ' + name)
  }
  for (let i = 1; i < ROUTE.length; i++)
    assert.ok(
      walk('a', [...ROUTE[i - 1], ...ROUTE[i]], 0) > 0.97,
      'the parent is stopped on route leg ' + i
    )
  // Every round starts both players in the open and out of reach.
  for (let round = 0; round < STARTS.length; round++) {
    const [a, b] = starts('123456', round)
    assert.deepEqual(advance(colliders, bodies.a, a, 0, 0.01, 0.02).slice(0, 2).map(Math.round), a.slice(0, 2).map(Math.round))
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 8)
    assert.equal(reunited(colliders, a, b), false)
  }
  // Arm's reach does not pass through a wall, and does pass under a table.
  assert.equal(reunited(colliders, [9.6, 5], [10.4, 5]), false)
  assert.equal(reunited(colliders, [8.2, 5], [8.9, 5]), true)
  assert.equal(reunited(colliders, [24.6, 6.0], [24.6, 6.8]), true)
  // A turn with no push spins in place.
  assert.deepEqual(advance(colliders, bodies.b, [5, 5, 0], 1, 0, 0.2), [5, 5, 0.5])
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
    const { url, tv, parent, baby, errors, pose, stand, hold, still, found } =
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
    assert.equal(label, '0.6.0 · Oops')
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

    // The phone's cross: up above down, left and right on their own sides,
    // all of it under the joystick.
    const spot = async name => {
      const box = await parent
        .getByRole('button', { name, exact: true })
        .boundingBox()
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const [up, down, left, right] = await Promise.all(
      ['up', 'down', 'left', 'right'].map(spot)
    )
    const stick = await parent.locator('#stick').boundingBox()
    assert.ok(up[1] > stick.y + stick.height, 'the cross is under the stick')
    assert.ok(up[1] < left[1] && left[1] < down[1])
    assert.equal(Math.round(left[1]), Math.round(right[1]))
    assert.ok(left[0] < up[0] && up[0] < right[0])
    assert.equal(Math.round(up[0]), Math.round(down[0]))
    assert.ok(down[1] < 844 - 40, 'the cross fits above the footer')

    // On its side the phone still shows the whole cross, with buttons big
    // enough for a thumb, beside the joystick.
    await parent.setViewportSize({ width: 664, height: 390 })
    for (const name of ['up', 'down', 'left', 'right']) {
      const box = await parent.getByRole('button', { name, exact: true }).boundingBox()
      assert.ok(box.width >= 44 && box.height >= 44, name + ' ' + box.width)
      assert.ok(box.y + box.height < 390 - 36, name + ' runs under the footer')
      assert.ok(box.y > 60)
    }
    const side = await parent.locator('#stick').boundingBox()
    assert.ok(side.x + side.width < 332 && side.y + side.height < 390 - 36)
    await parent.setViewportSize({ width: 390, height: 844 })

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

    // The stick turns: left is counter-clockwise from above, by the amount held.
    let off = await hold(parent, -1, 0)
    await tv.waitForFunction(h => Number(document.querySelector('#tv').dataset.a.split(',')[2]) !== h, a[2])
    await off()
    const turned = await still('a')
    assert.deepEqual(turned.slice(0, 2), a.slice(0, 2))
    assert.notEqual(turned[2], a[2])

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
    // The cross backs away and turns, and arrow keys do the same.
    await parent.mouse.move(...down)
    await parent.mouse.down()
    await tv.waitForFunction(z => Number(document.querySelector('#tv').dataset.a.split(',')[1]) < z - 0.2, a[1])
    await parent.mouse.up()
    a = await still('a')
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
    // Parent tries the same hole and stays in the kitchens.
    await stand(code, [21.85, 9.2, 0], [21.85, 11.6, 0])
    off = await hold(parent, 0, 1)
    await tv.waitForTimeout(900)
    a = await still('a')
    await off()
    assert.ok(Math.abs(a[1] - 9.6) < 0.02, 'hole ' + a)
    assert.equal(await tv.getByText('Found each other!').isVisible(), false)

    // Letting go of a key hands back to the stick that is still held.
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
