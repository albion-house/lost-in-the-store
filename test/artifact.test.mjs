import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { directions, distances, step } from '../src/map.js'

// The artifact build, dist/claude, played in one browser. claude.ai gives an
// artifact page two shared things: a document store and live events between
// open views. This stands in for both, with the calls src/platform/artifact.js
// makes, so the page under test is the one that gets published. It does not
// stand in for claude.ai itself: sign-in, the frame and its limits are checked
// by hand in Chrome.
const base = 'https://artifact.test/'

// In the page: the same shape as `await claude.use('db')` and `use('room')`.
function runtime() {
  const me = Math.random()
    .toString(36)
    .slice(2)
  const watching = new Map()
  const hearing = new Map()
  const here = {}
  let count = 0
  const snap = (path, body) => ({
    id: path.split('/').pop(),
    exists: !!body,
    data: () => body ?? undefined,
    metadata: { fromCache: false, hasPendingWrites: false }
  })
  const doc = path => ({
    id: path.split('/').pop(),
    path,
    get: async () => snap(path, await self.host('get', path)),
    set: body => self.host('set', path, body),
    delete: () => self.host('set', path, null),
    acquire: ({ holder, ttlMs }) => self.host('acquire', path, holder, ttlMs),
    onSnapshot(next) {
      const id = me + ++count
      watching.set(id, body => next(snap(path, body)))
      self.host('watch', id, path)
      return () => watching.delete(id)
    },
    collection: name => collection(path + '/' + name)
  })
  const collection = path => ({
    doc: id => doc(path + '/' + id),
    where: (field, op, value) => ({
      limit: () => ({
        get: async () => ({
          docs: (await self.host('below', path, field, value)).map(id => ({ id }))
        })
      })
    })
  })
  const room = {
    async join(name) {
      await self.host('join', name, me)
      return {
        on(topic, heard) {
          const all = hearing.get(name + ' ' + topic) ?? new Set()
          hearing.set(name + ' ' + topic, all.add(heard))
          return () => all.delete(heard)
        },
        emit: (topic, data) => self.host('emit', name, topic, data),
        presence: patch => self.host('presence', name, patch),
        peers: () => here[name] ?? []
      }
    }
  }
  self.arrive = {
    doc: (id, body) => watching.get(id)?.(body),
    event: (name, topic, data) =>
      hearing.get(name + ' ' + topic)?.forEach(heard => heard({ topic, data })),
    peers: (name, peers) =>
      (here[name] = peers.map(peer => ({ ...peer, sameTab: peer.peer === me })))
  }
  self.claude = { use: async name => ({ db: { doc, collection }, room }[name] ?? null) }
}

// In the test: what the store and the room hold for every page.
function stage() {
  const docs = new Map(),
    leases = new Map(),
    rooms = new Map()
  let watches = []
  const tell = (page, kind, ...args) =>
    page.isClosed()
      ? undefined
      : page
          .evaluate(([kind, args]) => self.arrive?.[kind](...args), [kind, args])
          .catch(() => {})
  const crowd = name => {
    const peers = [...rooms.get(name).values()]
    for (const page of rooms.get(name).keys()) tell(page, 'peers', name, peers)
  }
  const ops = {
    get: (page, path) => docs.get(path) ?? null,
    set(page, path, body) {
      if (body) docs.set(path, body)
      else docs.delete(path)
      for (const watch of watches)
        if (watch.path === path) tell(watch.page, 'doc', watch.id, body)
    },
    watch(page, id, path) {
      watches = watches.filter(watch => !watch.page.isClosed())
      watches.push({ page, id, path })
      tell(page, 'doc', id, docs.get(path) ?? null)
    },
    acquire(page, path, holder, ttl) {
      const lease = leases.get(path)
      if (lease && lease.until > Date.now() && lease.holder !== holder)
        return { acquired: false }
      leases.set(path, { holder, until: Date.now() + ttl })
      return { acquired: true }
    },
    below: (page, path, field, value) =>
      [...docs]
        .filter(
          ([at, body]) =>
            at.startsWith(path + '/') &&
            !at.slice(path.length + 1).includes('/') &&
            body[field] < value
        )
        .map(([at]) => at.split('/').pop()),
    join(page, name, peer) {
      if (!rooms.has(name)) rooms.set(name, new Map())
      // A reloaded page is a new view. Its old one has left.
      rooms.get(name).set(page, { peer, presence: {} })
      crowd(name)
    },
    presence(page, name, patch) {
      Object.assign(rooms.get(name).get(page).presence, patch)
      crowd(name)
    },
    emit(page, name, topic, data) {
      for (const each of rooms.get(name).keys()) tell(each, 'event', name, topic, data)
    }
  }
  return { docs, host: ({ page }, op, ...args) => ops[op](page, ...args) }
}

test(
  'the artifact build: a TV and two controllers in one browser',
  { timeout: 90000 },
  async t => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    })
    const { docs, host } = stage()
    await context.exposeBinding('host', host)
    await context.addInitScript(runtime)
    // An artifact page may reach only its own files.
    const outside = []
    await context.route('**', route => {
      const url = route.request().url()
      if (!url.startsWith(base)) {
        outside.push(url)
        return route.abort()
      }
      const name = new URL(url).pathname.slice(1) || 'index.html'
      return route.fulfill({ path: 'dist/claude/' + name })
    })
    const errors = []
    const open = async () => {
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      page.on('pageerror', e => errors.push(e.message))
      return page
    }
    const tv = await open(),
      parent = await open(),
      baby = await open()
    const board = index => tv.locator('section canvas').nth(index)
    const tile = async index =>
      Number(await board(index).getAttribute('data-tile'))
    const at = (index, tile, round = 0) =>
      tv
        .locator('section')
        .nth(index)
        .locator(`canvas[data-tile="${tile}"][data-round="${round}"]`)
        .waitFor()
    const store = async () => ({
      w: Number(await tv.locator('#tv').getAttribute('data-w')),
      cells: await tv.locator('#tv').getAttribute('data-maze')
    })
    const press = (page, dir) =>
      page.keyboard.press('Arrow' + dir[0].toUpperCase() + dir.slice(1))

    // The TV opens a room and keeps it in the hash, the only part of an
    // artifact's address that reaches the page.
    await tv.goto(base)
    await tv.locator('#code').filter({ hasText: /^\d{6}$/ }).waitFor()
    const code = await tv.locator('#code').innerText()
    await tv.waitForURL(base + '#tv-' + code)
    const png = PNG.sync.read(await tv.locator('#qr svg').screenshot())
    const link = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
      .data
    assert.equal(link, 'https://claude.ai/artifact/artifact#join-' + code)
    assert.equal(
      await tv.getByRole('link', { name: 'Join by code' }).getAttribute('href'),
      '#join'
    )

    // One phone follows the link. The other types the code. Both are tabs of
    // one browser, so they share a stored key and must still get two seats.
    await parent.goto(base + '#join-' + code)
    await parent.getByText('You’re Parent').waitFor()
    await baby.goto(base + '#join')
    await baby.getByLabel('Enter the TV code').fill(code)
    await baby.getByText('Join game').click()
    await baby.getByText('You’re Baby').waitFor()
    await baby.waitForURL(base + '#join-' + code)
    await tv.locator('#goal').waitFor()
    assert.equal(await tv.locator('#a').innerText(), 'Ready!')
    assert.equal(await tv.locator('#b').innerText(), 'Ready!')
    assert.notEqual(
      docs.get(`rooms/${code}/seats/a`).key,
      docs.get(`rooms/${code}/seats/b`).key
    )

    // Walls hold, and both players move.
    const map = await store()
    const beside = (from, cell) =>
      directions.find(dir => map.cells[from + step(dir, map.w)] === cell)
    for (const [index, page] of [parent, baby].entries()) {
      const from = await tile(index)
      await press(page, beside(from, '#'))
      await press(page, beside(from, '.'))
      // The step into the aisle lands from where the wall left the player.
      await at(index, from + step(beside(from, '.'), map.w))
    }

    // Parent walks to Baby. All three screens celebrate.
    const goal = await tile(1)
    const far = distances(map.cells, map.w, goal)
    for (let from = await tile(0); from !== goal; ) {
      const dir = directions.find(
        dir => far.get(from + step(dir, map.w)) === far.get(from) - 1
      )
      await press(parent, dir)
      from += step(dir, map.w)
      await at(0, from)
    }
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor()

    // A reloaded phone keeps its seat and still sees the reunion.
    await parent.reload()
    await parent.getByText('You’re Parent').waitFor()
    await parent.getByText('Found each other!').waitFor()

    // Play again: a new store on every screen, the same seats.
    await baby.getByRole('button', { name: 'Play again' }).click()
    await board(0).and(tv.locator('[data-round="1"]')).waitFor()
    for (const page of [tv, parent, baby])
      await page.getByText('Found each other!').waitFor({ state: 'hidden' })
    assert.notEqual((await store()).cells, map.cells)
    const start = await tile(1)
    const next = await store()
    const dir = directions.find(
      dir => next.cells[start + step(dir, next.w)] === '.'
    )
    await press(baby, dir)
    await at(1, start + step(dir, next.w), 1)

    // A reloaded TV returns to the same room and round.
    await tv.reload()
    await at(1, start + step(dir, next.w), 1)
    assert.equal(await tv.locator('#code').innerText(), code)

    assert.deepEqual(errors, [])
    assert.deepEqual(outside, [])
  }
)
