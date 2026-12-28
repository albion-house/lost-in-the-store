import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { layout } from '../src/showroom/layout.js'
import { advance, bodies, refugeReach, reunited } from '../src/showroom/sim.js'
import { floor, rescue, stamp, stuck } from '../src/showroom/rescue.js'
import { landing, traps } from '../src/showroom/traps.js'
import { blocked, roomAt, PARENT, ROUTE, SHORTCUTS, STARTS, STORE } from '../src/showroom/kit.js'

const { colliders } = layout()
// The two places issue 62 names, and a third inside a plain box: Baby behind
// the office couch, Parent beside the console table, Parent inside a
// warehouse rack with Baby in the middle of the couch itself.
const behindCouch = [19.6, 13.5],
  besideTable = [9.3, 9.6],
  inRack = [5, 13.6],
  inCouch = [19.15, 13.6]
const open = { a: [15, 4.2], b: [13, 13.2] }
const on = ([x, z]) => floor(colliders).some(([fx, fz]) => fx === x && fz === z)
// A place Parent can walk to from which this Baby is caught.
const catcher = baby =>
  floor(colliders).find(place => reunited(colliders, place, baby))

test('the two reported places and a plain box hold a player fast, and open floor does not', () => {
  assert.ok(stuck(colliders, bodies.b, behindCouch))
  for (const z of [12.7, 14.5]) for (const x of [19.55, 19.7])
    assert.ok(stuck(colliders, bodies.b, [x, z]), 'Baby is free at ' + x + ', ' + z)
  for (const x of [9.15, 9.3, 9.6])
    assert.ok(stuck(colliders, bodies.a, [x, 9.6]), 'Parent is free at ' + x)
  assert.ok(stuck(colliders, bodies.a, inRack))
  assert.ok(stuck(colliders, bodies.b, inCouch))
  // Baby crawls under the rack that holds Parent.
  assert.equal(stuck(colliders, bodies.b, inRack), false)
  assert.ok(stuck(colliders, bodies.a, [-1, 5]))
  assert.ok(stuck(colliders, bodies.a, [NaN, 5]))
  // Nobody who can move is called stuck: every start, the route, both ends
  // and the middle of every shortcut, and the floor Parent walks.
  for (const { parent, baby } of STARTS) {
    assert.equal(stuck(colliders, bodies.a, parent), false)
    assert.equal(stuck(colliders, bodies.b, baby), false)
  }
  for (const [x, z] of ROUTE)
    for (const who of ['a', 'b'])
      assert.equal(stuck(colliders, bodies[who], [x, z]), false, who + ' on the route at ' + x + ', ' + z)
  for (const { name, path: [x, z, tx, tz] } of SHORTCUTS)
    for (let i = 0; i <= 10; i++)
      assert.equal(
        stuck(colliders, bodies.b, [x + (tx - x) * i / 10, z + (tz - z) * i / 10]),
        false,
        'Baby in ' + name + ' at ' + i / 10
      )
  const places = floor(colliders)
  assert.ok(places.length > 30000, 'only ' + places.length + ' places')
  for (let i = 0; i < places.length; i += 7)
    for (const who of ['a', 'b'])
      assert.equal(stuck(colliders, bodies[who], places[i]), false, who + ' at ' + places[i])
})

test('a player pressed against a wall or a table is not stuck', () => {
  // Walk each from every start in sixteen directions until something stops
  // them. The Worker stores that place rounded, a hair inside what they touch.
  for (const { parent, baby } of STARTS)
    for (const [who, [x, z]] of [['a', parent], ['b', baby]])
      for (let i = 0; i < 16; i++) {
        const stopped = advance(colliders, bodies[who], [x, z, i * Math.PI / 8], [0, 1, 0], 6)
        assert.equal(stuck(colliders, bodies[who], stopped), false, who + ' at ' + stopped)
        const [same] = who === 'a'
          ? rescue(colliders, bodies, stopped, open.b)
          : rescue(colliders, bodies, open.a, stopped).slice(1)
        assert.equal(same, stopped)
      }
})

test('a stuck player is set down on the nearest open floor, out of reach, and can be caught there', () => {
  const rest = [1.2, 0.5, 0.25, 123, -0.5, 0.4, 0.75]
  for (const [a, b] of [
    [open.a, behindCouch],
    [besideTable, open.b],
    [inRack, inCouch],
    // Both stuck side by side: neither lands in the other's arms.
    [[19.6, 13.2], [19.6, 13.9]],
    // The other player stands on the nearest floor: land further off.
    [[19.3, 14.9], behindCouch]
  ]) {
    const was = [[...a, ...rest], [...b, ...rest]]
    const now = rescue(colliders, bodies, ...was)
    for (const [i, who] of [[0, 'a'], [1, 'b']]) {
      const moved = stuck(colliders, bodies[who], was[i])
      assert.equal(now[i] === was[i], !moved, who + ' from ' + was[i].slice(0, 2))
      if (!moved) continue
      // Only x and z change: the heading, the push held and the gaze stay.
      assert.deepEqual(now[i].slice(2), rest)
      assert.ok(on(now[i]), who + ' is off the floor at ' + now[i].slice(0, 2))
      assert.equal(stuck(colliders, bodies[who], now[i]), false)
      // In the room they were in, and no nearer place there would have done.
      assert.equal(roomAt(...now[i]), roomAt(...was[i]))
      const far = Math.hypot(now[i][0] - was[i][0], now[i][1] - was[i][1])
      const other = now[1 - i]
      assert.ok(Math.hypot(now[i][0] - other[0], now[i][1] - other[1]) >= refugeReach)
      for (const [x, z] of floor(colliders))
        assert.ok(
          Math.hypot(x - was[i][0], z - was[i][1]) >= far - 1e-9 ||
            roomAt(x, z) !== roomAt(...was[i]) ||
            Math.hypot(x - other[0], z - other[1]) < refugeReach,
          who + ' could have landed nearer, at ' + x + ', ' + z
        )
    }
    assert.equal(reunited(colliders, now[0], now[1]), false)
    assert.ok(catcher(now[1]), 'Baby cannot be caught at ' + now[1].slice(0, 2))
  }
  // A rescue is the same every time, and leaves what it was given alone.
  const given = [[...besideTable, 0], [...behindCouch, 0]]
  assert.deepEqual(rescue(colliders, bodies, ...given), rescue(colliders, bodies, ...given))
  assert.deepEqual(given, [[...besideTable, 0], [...behindCouch, 0]])
})

test('the name of the geometry changes when a box or a body does', () => {
  assert.match(stamp(colliders), /^[0-9a-z]{1,7}$/)
  assert.equal(stamp(colliders), stamp(structuredClone(colliders)))
  const nudged = structuredClone(colliders)
  nudged[40].x1 += 0.001
  assert.notEqual(stamp(nudged), stamp(colliders))
  assert.notEqual(stamp(colliders.slice(1)), stamp(colliders))
  // The floor is worked out once for each set of boxes.
  assert.equal(floor(colliders), floor(colliders))
  assert.ok(floor(colliders).every(([x, z]) => !blocked(colliders, PARENT, x, z)))
  assert.ok(floor(colliders).every(([x, z]) => x > 0 && x < STORE.w && z > 0 && z < STORE.d))
})

// The actual Worker with local D1 and three plain sockets: a TV and the two
// phones. No browser.
async function room(t) {
  const base = homedir() + '/.cache/lost-in-the-store/rescue'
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
  const db = await mf.getD1Database('DB')
  const { code } = await (await fetch(url + '/rooms', { method: 'POST' })).json()
  const join = async hello => {
    const socket = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
    t.after(() => socket.close())
    await new Promise(resolve => socket.addEventListener('open', resolve))
    const say = text =>
      new Promise(resolve => {
        socket.addEventListener('message', e => resolve(JSON.parse(e.data)), { once: true })
        socket.send(text)
      })
    return [say, await say(hello)]
  }
  const [tv] = await join('tv')
  const [a, first] = await join(crypto.randomUUID())
  const [b, second] = await join(crypto.randomUUID())
  assert.deepEqual([first.role, second.role], ['a', 'b'])
  const row = () => db.prepare('SELECT * FROM games WHERE code=?').bind(code).first()
  // The row as 0.8.0 wrote it, and every release since: x, z, heading, turn, forward, time, strafe,
  // gaze, lift. geo is what the room was last checked under; before 0.11.0 there was none.
  // flew is the ride Baby is on, as 0.10.0 wrote it.
  const save = (ap, bp, geo, won = 0, flew = null) =>
    db
      .prepare('UPDATE games SET ap=?, bp=?, geo=?, won=?, flew=? WHERE code=?')
      .bind(JSON.stringify(ap), JSON.stringify(bp), geo, won, flew && JSON.stringify(flew), code)
      .run()
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  // Push one way after another until the player has gone somewhere.
  const walks = async (say, i) => {
    const from = (await say('sync')).p[i]
    for (const push of ['m 0 1', 'm 0 -1', 'm 0 0 1', 'm 0 0 -1']) {
      await say(push)
      await wait(300)
      const to = (await say('m 0 0')).p[i]
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.2) return true
    }
    return false
  }
  return { tv, a, b, row, save, walks }
}

for (const [name, ap, bp] of [
  ['Baby behind the office couch', open.a, behindCouch],
  ['Parent beside the console table', besideTable, open.b],
  ['Parent in a rack and Baby in a couch', inRack, inCouch]
])
  test('a room saved before 0.11.0 with ' + name + ' plays on to a reunion', { timeout: 60000 }, async t => {
    const { tv, a, b, row, save, walks } = await room(t)
    const was = [[...ap, 0.5, 0, 0, Date.now(), 0, 0.25, 0], [...bp, -1, 0, 0, Date.now(), 0, -0.5, 0]]
    await save(...was, null)
    const { p, won } = await tv('sync')
    assert.equal(won, false)
    const saved = await row()
    assert.equal(saved.geo, stamp(colliders))
    for (const [i, who] of [[0, 'a'], [1, 'b']]) {
      const moved = stuck(colliders, bodies[who], was[i])
      const text = saved[who + 'p']
      if (!moved) {
        assert.equal(text, JSON.stringify(was[i]))
        continue
      }
      // Set down on open floor, with the heading and the gaze it had.
      assert.deepEqual(JSON.parse(text).slice(2), was[i].slice(2))
      assert.deepEqual(p[i].slice(0, 3), JSON.parse(text).slice(0, 3))
      assert.equal(p[i][7], was[i][7])
      assert.ok(on(p[i]), who + ' is off the floor at ' + p[i].slice(0, 2))
      assert.equal(roomAt(...p[i]), roomAt(...was[i]))
    }
    assert.ok(stuck(colliders, bodies.a, was[0]) || stuck(colliders, bodies.b, was[1]))
    // Checked once: the next look moves nobody.
    assert.deepEqual((await tv('sync')).p, p)
    assert.deepEqual(await row(), saved)
    // Both walk away, each on a page of a different age: Parent's sends
    // turn and forward only, as 0.6.0 did.
    assert.ok(await walks(a, 0), 'Parent cannot move')
    assert.ok(await walks(b, 1), 'Baby cannot move')
    // Parent walks up to Baby, and the Worker calls it a reunion.
    const now = (await tv('sync')).p
    const beside = catcher(now[1])
    assert.ok(beside, 'nowhere to catch Baby at ' + now[1].slice(0, 2))
    await save([...beside, 0, 0, 0, Date.now()], JSON.parse((await row()).bp), stamp(colliders))
    assert.equal((await tv('sync')).won, true)
    assert.equal((await a('again')).won, false)
    assert.ok(await walks(a, 0), 'Parent cannot move in the next round')
  })

test('a room with nobody stuck is left as it was, byte for byte', { timeout: 60000 }, async t => {
  const { tv, row, save } = await room(t)
  // Parent pressed against the wall it walked into, still pushing; Baby
  // under the dining table. Neither is stuck.
  const pressed = advance(colliders, bodies.a, [15, 4.2, 0], [0, 1, 0], 6)
  const rows = [[...pressed, 0, 1, Date.now(), 0.5, 0.25, 1], [24.6, 7, 1.5708, 0, 0, Date.now() - 5000]]
  await save(...rows, null)
  const before = await row()
  assert.equal(before.geo, null)
  await tv('sync')
  const after = await row()
  assert.equal(after.geo, stamp(colliders))
  assert.deepEqual({ ...after, geo: null }, before)
  assert.equal(after.ap, JSON.stringify(rows[0]))
  assert.equal(after.bp, JSON.stringify(rows[1]))
  // A room already checked under these boxes is never changed, whatever it
  // holds, so nothing moves in a room on the same geometry.
  await save([...besideTable, 0, 0, 0, 1], [...behindCouch, 0, 0, 0, 1], stamp(colliders))
  const held = await row()
  assert.deepEqual((await tv('sync')).p.map(pose => pose.slice(0, 2)), [besideTable, behindCouch])
  assert.deepEqual(await row(), held)
  // A finished round under old boxes keeps its hug: Play again starts it
  // from places of its own.
  await save([...besideTable, 0, 0, 0, 1], [...behindCouch, 0, 0, 0, 1], 'old', 1)
  const hug = await row()
  assert.deepEqual((await tv('sync')).p.map(pose => pose.slice(0, 2)), [besideTable, behindCouch])
  assert.deepEqual({ ...(await row()), geo: 'old' }, hug)
  assert.equal((await row()).geo, stamp(colliders))
})

test('a Baby in the air keeps its ride, and comes down on open floor if its landing is now in a box', { timeout: 60000 }, async t => {
  // Every piece throws Baby somewhere it can crawl away from.
  for (const trap of traps) {
    const to = landing(trap, (x, z) => !blocked(colliders, PARENT, x, z))
    assert.ok(to, trap.id + ' has nowhere to throw to')
    assert.equal(stuck(colliders, bodies.b, to), false, trap.id + ' throws into a trap')
  }
  const { tv, b, row, save } = await room(t)
  const pouf = traps.find(trap => trap.id === 'pouf')
  const ride = () => [0, 'pouf', 23.6, 13.2, Date.now(), ['pouf']]
  const parent = [...open.a, 0, 0, 0, Date.now()]
  // Mid-ride over a good landing: nothing in the row changes but geo.
  await save(parent, [...pouf.lands[0], 0, 0, 0, Date.now(), 0, 0, 0], null, 0, ride())
  let before = await row()
  let said = await tv('sync')
  assert.equal(said.fly[0], 'pouf')
  assert.deepEqual(said.p[1].slice(0, 2), pouf.lands[0])
  assert.deepEqual({ ...(await row()), geo: null }, before)
  // Mid-ride towards a place the new boxes cover: the ride goes on, and
  // ends on open floor in the same room.
  await save(parent, [...behindCouch, 0, 0, 0, Date.now(), 0, 0, 0], null, 0, ride())
  before = await row()
  said = await tv('sync')
  const after = await row()
  assert.equal(after.flew, before.flew)
  assert.equal(after.ap, before.ap)
  assert.equal(said.fly[0], 'pouf')
  assert.deepEqual(said.sprung, ['pouf'])
  assert.ok(on(said.p[1]), 'Baby comes down off the floor at ' + said.p[1].slice(0, 2))
  assert.equal(roomAt(...said.p[1]), roomAt(...behindCouch))
  assert.deepEqual(JSON.parse(after.bp).slice(0, 2), said.p[1].slice(0, 2))
  // Baby's phone moves nothing while the ride lasts, as before, and the
  // landing stays put.
  await b('m 0 1')
  await new Promise(resolve => setTimeout(resolve, 300))
  const later = await b('m 0 0')
  assert.deepEqual(later.p[1].slice(0, 2), said.p[1].slice(0, 2))
  assert.equal(later.fly[0], 'pouf')
  assert.equal((await row()).flew, before.flew)
})
