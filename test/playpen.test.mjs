import test from 'node:test'
import assert from 'node:assert/strict'
import { Miniflare } from 'miniflare'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { layout } from '../src/showroom/layout.js'
import { floor } from '../src/showroom/rescue.js'
import { blocked, BABY, PARENT } from '../src/showroom/kit.js'
import { atGate, count, crawl, duration, mistake, pickup, safePaths } from '../src/showroom/playpen.js'

const { colliders } = layout()

test('every playmate stays on connected floor, including during a pickup', () => {
  assert.equal(count, 3)
  assert.ok(atGate(12, 15.45))
  assert.ok(!atGate(9.75, 15.45))
  assert.ok(safePaths(colliders))
  const places = new Set(floor(colliders).map(([x,z]) => [x,z].join()))
  for (let id = 0; id < count; id++) {
    for (let frame = 0; frame <= duration * 60; frame++) {
      const { x, z, speed } = crawl(id, frame / 60)
      assert.ok(speed <= 1.55)
      assert.ok(!blocked(colliders, PARENT, x, z) && !blocked(colliders, BABY, x, z))
      assert.ok(places.has([x,z].map(n => Math.round(n * 10) / 10).join()))
    }
    const at = 1.1
    const stopped = crawl(id, at, at)
    assert.deepEqual(crawl(id, at + pickup - 0.01, at), stopped)
    assert.equal(stopped.speed, 0)
    assert.ok(crawl(id, at + pickup + 0.01, at).speed > 0)
  }
  const obstruction = { x0: 11.9, x1: 12, z0: 13.4, z1: 14, y0: 0, y1: 2 }
  assert.equal(safePaths([...colliders, obstruction]), false)
})

test('no pickup through a wall, at opening, on cooldown, twice, or near expiry', () => {
  const at = 2, parent = [12.4, 12.9]
  const wall = { x0: 12, x1: 13, z0: 13.2, z1: 13.3, y0: 0, y1: 3 }
  const pick = mistake(colliders, parent, at, [])
  assert.deepEqual(pick, { id: 0, at })
  assert.equal(mistake(colliders, parent, at, [], [12.4, 13.1]), undefined)
  assert.equal(mistake([...colliders, wall], parent, at, []), undefined)
  assert.equal(mistake(colliders, [11, 14.9], 0.1, []), undefined)
  assert.equal(mistake(colliders, [13.2, 15.45], 2.8, [pick]), undefined)
  const pos = crawl(0, 8)
  assert.equal(mistake(colliders, [pos.x, pos.z], 8, [pick]), undefined)
  assert.equal(mistake(colliders, [10.8, 13.5], duration - 0.1, []), undefined)
})

test('only Baby opens the gate, only Parent pauses, only the real catch wins', { timeout: 30000 }, async t => {
  const scratch = await mkdtemp(tmpdir() + '/playpen-')
  process.env.TMPDIR = scratch
  t.after(() => rm(scratch, { recursive: true, force: true }))
  const mf = new Miniflare({
    modules: true, scriptPath: 'site/dist/server/index.js', d1Databases: ['DB'],
    host: '127.0.0.1', compatibilityDate: '2026-06-01'
  })
  t.after(() => mf.dispose())
  const url = (await mf.ready).origin
  const db = await mf.getD1Database('DB')
  const { code } = await (await fetch(url + '/rooms', { method: 'POST' })).json()
  async function join(hello, role) {
    const ws = new WebSocket(url.replace('http', 'ws') + '/ws/' + code)
    t.after(() => ws.close())
    await new Promise(resolve => ws.addEventListener('open', resolve))
    const say = command => new Promise(resolve => {
      ws.addEventListener('message', event => resolve(JSON.parse(event.data)), { once: true })
      ws.send(command)
    })
    assert.equal((await say(hello)).role, role)
    return say
  }
  const tv = await join('tv', 'tv')
  const a = await join(crypto.randomUUID(), 'a')
  const b = await join(crypto.randomUUID(), 'b')
  const save = (pa, pb) => db.prepare('UPDATE games SET ap=?,bp=? WHERE code=?')
    .bind(JSON.stringify(pa), JSON.stringify(pb), code).run()
  const move = (x, z) => [x, z, 0, 0, 1, Date.now() - 200]
  const still = (x, z) => [x, z, 0, 0, 0, Date.now()]
  const stop = 'm 0 0'
  await save(move(11.9, 15), still(13, 13))
  assert.equal((await a(stop)).pen, null)
  await save(still(12.4, 12.5), move(12, 15))
  assert.deepEqual((await b(stop)).pen.picks, [])
  const elapsed = ms => db.prepare("UPDATE games SET pen=json_set(pen,'$.opened',?) WHERE code=?")
    .bind(Date.now() - ms, code).run()
  await elapsed(1700)
  await save(move(12.4, 12.6), move(12, 16))
  const caught = await a('m 0 1')
  assert.equal(caught.won, false)
  assert.equal(caught.pen.picks[0].id, 0)
  assert.equal(caught.p[0][5], 0)
  assert.ok((await b('m 0 1')).p[1][5] > 0)
  await new Promise(resolve => setTimeout(resolve, 240))
  const during = await tv('sync')
  assert.equal(during.won, false)
  assert.deepEqual(during.p[0], caught.p[0])
  assert.ok(during.p[1][1] > caught.p[1][1] + 0.15)
  assert.deepEqual(during.pen.picks, caught.pen.picks)
  assert.equal(during.cost, 0)
  await elapsed(4200)
  assert.ok((await a('m 0 1')).p[0][5] > 0)
  await elapsed(duration * 1000 + 1)
  await save(still(12.4, 12.5), move(12, 15))
  assert.ok((await b(stop)).pen.age >= duration)
  await save(still(12.4, 13.5), still(12.4, 13.9))
  const found = await tv('sync')
  assert.equal(found.won, true)
  assert.ok(found.pen.age >= duration)
  const next = await b('again')
  assert.equal(next.pen, null)
  assert.equal(next.won, false)
  assert.equal(next.role, 'b')
  assert.equal((await a('sync')).role, 'a')
})
