import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare } from 'miniflare'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { directions, distances, generate, legacy, step } from '../src/map.js'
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
  // SITE=https://… plays a new room on a published Site instead.
  const site = process.env.SITE
  const mf =
    !site &&
    new Miniflare({
      modules: true,
      scriptPath: 'site/dist/server/index.js',
      d1Databases: ['DB'],
      host: '127.0.0.1',
      compatibilityDate: '2026-06-01'
    })
  if (mf) t.after(() => mf.dispose())
  const url = site || (await mf.ready).origin
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const tv = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const parent = await browser.newPage(phone),
    baby = await browser.newPage(phone)
  const errors = []
  for (const page of [tv, parent, baby]) {
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('websocket', ws =>
      assert.ok(ws.url().startsWith(url.replace('http', 'ws') + '/ws/'))
    )
    page.on('console', m => {
      if (m.type() === 'error') console.log(m.text())
    })
  }
  const board = index => tv.locator('section canvas').nth(index)
  const at = (index, tile, round) =>
    tv
      .locator('section')
      .nth(index)
      .locator(
        `canvas[data-tile="${tile}"]` +
          (round === undefined ? '' : `[data-round="${round}"]`)
      )
      .waitFor()
  const tile = async index =>
    Number(await board(index).getAttribute('data-tile'))
  const store = async () => ({
    w: Number(await tv.locator('#tv').getAttribute('data-w')),
    cells: await tv.locator('#tv').getAttribute('data-maze')
  })
  const tap = (page, name) =>
    page.getByRole('button', { name, exact: true }).tap()
  // The next tile and button on a shortest way to the goal.
  const toward = ({ w, cells }, from, goal) => {
    const far = distances(cells, w, goal)
    const dir = directions.find(
      dir => far.get(from + step(dir, w)) === far.get(from) - 1
    )
    return [dir, from + step(dir, w)]
  }
  // Parent walks with the arrow buttons until both stand on one tile.
  const reunite = async () => {
    const map = await store()
    const goal = await tile(1)
    for (let from = await tile(0); from !== goal; ) {
      const [dir, next] = toward(map, from, goal)
      await tap(parent, dir)
      await at(0, next)
      from = next
    }
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor()
  }
  return { browser, mf, url, tv, parent, baby, errors, at, tile, store, tap, toward, reunite }
}

test('every generated store connects and starts far apart', () => {
  for (let i = 0; i < 300; i++) {
    const { w, cells, starts } = generate()
    assert.equal(w, 21)
    assert.equal(cells.length, 21 * 15)
    assert.ok(w * 15 > legacy.cells.length * 2)
    const aisles = [...cells].filter(cell => cell === '.').length
    const reach = distances(cells, w, starts[0])
    assert.equal(reach.size, aisles)
    assert.ok(reach.get(starts[1]) >= w + 15, 'starts ' + reach.get(starts[1]))
    for (let tile = 0; tile < cells.length; tile++)
      if (tile < w || tile >= cells.length - w || tile % w % (w - 1) === 0)
        assert.equal(cells[tile], '#')
  }
})

test(
  'TV and two phones: joystick, reload, reunion and two more rounds',
  { timeout: 120000 },
  async t => {
    const { url, tv, parent, baby, errors, at, tile, store, tap, toward, reunite } =
      await party(t)
    await tv.goto(url)
    const png = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    const link = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
      .data
    const code = await tv.locator('#code').innerText()
    assert.match(code, /^\d{6}$/)
    assert.equal(link, url + '/?join=' + code)
    if (process.env.PREVIEW) await tv.screenshot({ path: base + '/tv.png' })
    await parent.goto(link)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(url)
    await baby.getByLabel('Enter the TV code').fill(code)
    await baby.getByText('Join game').tap()
    await baby.getByText('You’re Baby').waitFor()
    await tv.locator('#goal').waitFor()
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
    // The changelog lists the newest release first. Back returns to the seat.
    await baby.getByRole('link', { name: label }).tap()
    await baby.waitForURL(url + '/changelog#' + version)
    const entries = await baby.locator('article h2').allInnerTexts()
    assert.ok(entries[0].startsWith(label), entries[0])
    assert.ok(entries.at(-1).startsWith('0.1.0'))
    await baby.locator('[id="' + version + '"]').waitFor()
    await baby.locator('#' + nickname.toLowerCase()).waitFor()
    await baby.getByRole('link', { name: 'Back to the game' }).tap()
    await baby.getByText('You’re Baby').waitFor()
    assert.equal(
      JSON.parse(await readFile('package.json', 'utf8')).version,
      version
    )
    assert.ok(nickname.length <= 15 && nickname.split(' ').length <= 2)

    // The TV fills the screen and comes back.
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

    // A generated store, bigger than the first release's, with distant starts.
    let map = await store()
    assert.equal(map.w, 21)
    assert.equal(map.cells.length, 315)
    const starts = [await tile(0), await tile(1)]
    assert.ok(distances(map.cells, map.w, starts[0]).get(starts[1]) >= 36)

    // A shelf stops the arrow buttons. A start at a crossing has none beside it.
    const wall = directions.find(
      dir => map.cells[starts[0] + step(dir, map.w)] === '#'
    )
    if (wall) {
      await tap(parent, wall)
      await tv.waitForTimeout(350)
      await at(0, starts[0])
    }

    // Hold the joystick toward the baby. Parent keeps walking until release.
    const stick = await parent.locator('#stick').boundingBox()
    const centre = [stick.x + stick.width / 2, stick.y + stick.height / 2]
    const push = async dir => {
      const [x, y] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
      await parent.mouse.move(
        centre[0] + x * stick.width * 0.4,
        centre[1] + y * stick.width * 0.4
      )
    }
    // After the stick stops, Parent stands still, somewhere straight along dir.
    const settled = async (from, dir, knob = '') => {
      await tv.waitForTimeout(400)
      const now = await tile(0)
      await tv.waitForTimeout(600)
      assert.equal(await tile(0), now, 'still moving after the stick stopped')
      const steps = (now - from) / step(dir, map.w)
      assert.ok(Number.isInteger(steps) && steps > 0, from + ' ' + dir + ' ' + now)
      if (knob !== null)
        assert.equal(
          await parent.locator('#stick').evaluate(e => e.style.cssText),
          knob
        )
      return now
    }
    const leaves = from =>
      tv.locator(`section:first-child canvas:not([data-tile="${from}"])`).waitFor()
    let from = starts[0]
    let [dir, next] = toward(map, from, starts[1])
    await parent.mouse.move(...centre)
    await parent.mouse.down()
    await tv.waitForTimeout(300)
    await at(0, from)
    await push(dir)
    await leaves(from)
    // Back to the middle stops Parent without lifting the thumb.
    await parent.mouse.move(...centre)
    from = await settled(from, dir, null)
    // Dragging to a new heading walks again, and letting go stops.
    ;[dir] = toward(map, from, starts[1])
    await push(dir)
    await leaves(from)
    await parent.mouse.up()
    from = await settled(from, dir)

    // Losing focus stops a held stick too.
    ;[dir] = toward(map, from, starts[1])
    await parent.mouse.move(...centre)
    await parent.mouse.down()
    await push(dir)
    await leaves(from)
    await parent.evaluate(() => window.dispatchEvent(new Event('blur')))
    from = await settled(from, dir)
    await parent.mouse.up()

    // Arrow keys move the baby.
    ;[dir, next] = toward(map, starts[1], from)
    await baby.keyboard.press('Arrow' + dir[0].toUpperCase() + dir.slice(1))
    await at(1, next)

    // The Reload buttons keep the room, the URL and the roles.
    const token = page =>
      page.evaluate(code => localStorage.getItem('player-' + code), code)
    const tokens = [await token(parent), await token(baby)]
    await parent.getByRole('button', { name: 'Reload' }).tap()
    await parent.getByText('You’re Parent').waitFor()
    assert.equal(parent.url(), link)
    await tv.getByRole('button', { name: 'Reload' }).click()
    await at(0, from)
    await at(1, next)
    assert.equal(tv.url(), url + '/?tv=' + code)

    await reunite()

    // Play again from a phone: a new store, the same phones and roles.
    for (const [round, presser, button] of [
      [1, baby, b => b.tap()],
      [2, tv, b => b.click()]
    ]) {
      const before = map
      // Another screen that only knows the room code cannot start the round.
      const stranger = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
      const reply = () =>
        new Promise(resolve =>
          stranger.addEventListener('message', e => resolve(JSON.parse(e.data)), {
            once: true
          })
        )
      await new Promise(resolve => stranger.addEventListener('open', resolve))
      for (const text of ['tv', 'again', 'tv ' + crypto.randomUUID(), 'again']) {
        stranger.send(text)
        const seen = await reply()
        assert.deepEqual([seen.round, seen.a], [round - 1, seen.b])
      }
      stranger.close()
      await button(presser.getByRole('button', { name: 'Play again' }))
      await tv.locator(`canvas[data-round="${round}"]`).first().waitFor()
      for (const page of [tv, parent, baby])
        await page.getByText('Found each other!').waitFor({ state: 'hidden' })
      map = await store()
      assert.notEqual(map.cells, before.cells)
      const a = await tile(0),
        b = await tile(1)
      assert.ok(distances(map.cells, map.w, a).get(b) >= 36)
      await parent.getByText('You’re Parent').waitFor()
      await baby.getByText('You’re Baby').waitFor()
      assert.deepEqual([await token(parent), await token(baby)], tokens)
      assert.equal(tv.url(), url + '/?tv=' + code)
      assert.equal(parent.url(), link)

      // Reloading after the reset lands in the new round with the same seat.
      await baby.getByRole('button', { name: 'Reload' }).tap()
      await baby.getByText('You’re Baby').waitFor()
      await tv.getByRole('button', { name: 'Reload' }).click()
      await at(0, a, round)
      await at(1, b, round)
      ;[dir, next] = toward(map, b, a)
      await tap(baby, dir)
      await at(1, next, round)
      await reunite()
    }
    assert.deepEqual(errors, [])
  }
)

test(
  'a room from 0.1.0 keeps its store and seats, then plays again',
  { timeout: 60000 },
  async t => {
    const { browser, mf, url, tv, parent, baby, errors, at, store, tap } =
      await party(t)
    // The live table and a half-played room exactly as 0.1.0 wrote them.
    const db = await mf.getD1Database('DB')
    await db.exec(
      'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0)'
    )
    const keys = [crypto.randomUUID(), crypto.randomUUID()]
    await db
      .prepare(
        'INSERT INTO games(code,expires,a,b,akey,bkey) VALUES(?,?,?,?,?,?)'
      )
      .bind('123456', Date.now() + 3000000, 42, 44, ...keys)
      .run()
    const seat = (page, key) =>
      page.addInitScript(
        key => localStorage.setItem('player-123456', key),
        key
      )
    await seat(parent, keys[0])
    await seat(baby, keys[1])
    // The TV and phones reconnect before anyone creates a new room.
    await tv.goto(url + '/?tv=123456')
    await at(0, 42, 0)
    await at(1, 44, 0)
    assert.deepEqual(await store(), legacy)
    await baby.goto(url + '/?join=123456')
    await baby.getByText('You’re Baby').waitFor()
    await parent.goto(url + '/?join=123456')
    await parent.getByText('You’re Parent').waitFor()
    await tap(parent, 'left')
    await tv.waitForTimeout(350)
    await at(0, 42)
    await tap(parent, 'right')
    await at(0, 43)
    await tap(baby, 'left')
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor()
    // This TV never held a host key, so only the seated phones offer a reset.
    assert.equal(await tv.getByRole('button', { name: 'Play again' }).count(), 0)
    await parent.getByRole('button', { name: 'Play again' }).tap()
    await tv.locator('canvas[data-round="1"]').first().waitFor()
    assert.equal((await store()).w, 21)
    await parent.getByText('You’re Parent').waitFor()
    await baby.getByText('You’re Baby').waitFor()
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor({ state: 'hidden' })
    // New rooms still open beside the upgraded one.
    const fresh = await browser.newPage()
    await fresh.goto(url)
    await fresh.locator('#code').filter({ hasText: /^\d{6}$/ }).waitFor()
    assert.deepEqual(errors, [])
  }
)

test('a 0.1.0 page still plays its room over the same messages', async t => {
  const { mf, url } = await party(t)
  const db = await mf.getD1Database('DB')
  await db.exec(
    'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0)'
  )
  await db
    .prepare('INSERT INTO games(code,expires,a,b) VALUES(?,?,?,?)')
    .bind('654321', Date.now() + 3000000, 14, 102)
    .run()
  // The only messages 0.1.0 sends: tv, a seat key, sync and a direction.
  const talk = async first => {
    const ws = new WebSocket(url.replace('http', 'ws') + '/ws/654321')
    t.after(() => ws.close())
    const say = text =>
      new Promise(resolve => {
        ws.addEventListener('message', e => resolve(JSON.parse(e.data)), {
          once: true
        })
        ws.send(text)
      })
    await new Promise(resolve => ws.addEventListener('open', resolve))
    return [say, await say(first)]
  }
  const [tv, seen] = await talk('tv')
  assert.deepEqual([seen.role, seen.a, seen.b], ['tv', 14, 102])
  const [phone, joined] = await talk(crypto.randomUUID())
  assert.deepEqual([joined.role, joined.a], ['a', 14])
  assert.equal((await phone('left')).a, 14)
  assert.equal((await phone('right')).a, 15)
  assert.equal((await phone('down')).a, 15)
  assert.equal((await phone('sync')).a, 15)
  const after = await tv('sync')
  assert.deepEqual([after.a, after.b, after.online], [15, 102, [true, false]])
  // Nobody can restart a round that is still being played.
  assert.equal((await tv('again')).round, 0)
})
