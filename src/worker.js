import html from './index.html'
import css from './style.css'
import changelog from './changelog.html'
import { advance, bodies, coast, raise, reunited, starts } from './showroom/sim.js'
import { bill, bumped } from './showroom/breakables.js'
import classic from './classic/worker.js'
import pack from 'kit:pack'
import colliders from 'kit:colliders'
import { nickname, version } from './version.js'

const label = version + ' · ' + nickname
const assets = {
  '/': [
    html.replaceAll('{{version}}', version).replaceAll('{{label}}', label),
    'text/html'
  ],
  '/changelog': [changelog, 'text/html'],
  '/game.js': [CLIENT, 'text/javascript'],
  // The TV's 3D scene and the furniture it draws. Phones never ask for them.
  '/showroom.js': [SCENE, 'text/javascript'],
  '/kit.pack': [pack, 'application/octet-stream'],
  '/style.css': [css, 'text/css']
}
const lease = 12000
const hour = 3600000
// Rooms from an earlier release can reconnect before anyone creates a new
// room, so every request path waits for the columns added since 0.1.0.
// ap and bp hold Parent and Baby as [x, z, heading, turn, forward, time,
// strafe]: where they stood at that time and the push their phone held from
// then on. Strafe came last, in 0.7.0, so an older row reads as no strafe.
const added = [
  'maze TEXT',
  'w INTEGER',
  'round INTEGER DEFAULT 0',
  'host TEXT',
  'ap TEXT',
  'bp TEXT',
  'won INTEGER DEFAULT 0',
  // What the baby has knocked over: a JSON list of "round:id", so a list left
  // behind by a round that is over counts for nothing.
  'broke TEXT'
]
const placed = (code, round, now) =>
  starts(code, round).map(pose => JSON.stringify([...pose, 0, 0, now]))
let ready
const upgrade = db =>
  (ready ??= (async () => {
    await db.exec(
      'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0, ' +
        added.join(', ') +
        ')'
    )
    const check = () => db.prepare('SELECT maze, w, round, host, ap, bp, won, broke FROM games').first()
    try {
      await check()
    } catch {
      for (const column of added)
        try {
          await db.exec('ALTER TABLE games ADD COLUMN ' + column)
        } catch {
          // Another isolate added it first. The check below decides.
        }
      await check()
    }
  })().catch(error => {
    ready = null
    throw error
  }))
async function create(db) {
  await upgrade(db)
  const now = Date.now()
  // Only the TV that opened the room, or a seated phone, may start a round.
  const host = crypto.randomUUID()
  await db
    .prepare('DELETE FROM games WHERE expires < ?')
    .bind(now)
    .run()
  for (let i = 0; i < 5; i++) {
    const code = String(
      100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000
    )
    const result = await db
      .prepare(
        'INSERT OR IGNORE INTO games(code,expires,ap,bp,host) VALUES(?,?,?,?,?)'
      )
      .bind(code, now + hour, ...placed(code, 0, now), host)
      .run()
    if (result.meta.changes) return Response.json({ code, host })
  }
  return new Response('Try again', { status: 503 })
}

// Each command runs on the primary. No room depends on an isolate staying alive.
function connect(db, code) {
  const [client, ws] = Object.values(new WebSocketPair())
  ws.accept()
  let role,
    key,
    queue = Promise.resolve(),
    depth = 0
  const send = data => ws.send(JSON.stringify(data))
  ws.addEventListener('message', ({ data }) => {
    if (depth >= 8 || typeof data !== 'string' || data.length > 100) return
    if (depth && data === 'sync') return
    depth++
    queue = queue.then(() => handle(data))
  })
  async function handle(data) {
    try {
      await upgrade(db)
      const now = Date.now()
      const read = () =>
        db
          .prepare('SELECT * FROM games WHERE code=? AND expires>?')
          .bind(code, now)
          .first()
      let row
      if (!role) {
        if (/^tv( [a-f0-9-]{36})?$/.test(data)) {
          role = 'tv'
          key = data.slice(3)
        }
        else if (/^[a-f0-9-]{36}$/.test(data)) {
          key = data
          // Renew the same seat first, including after both leases have expired.
          for (const seat of ['a', 'b']) {
            const other = seat === 'a' ? 'b' : 'a'
            row = await db
              .prepare(
                `UPDATE games SET ${seat}key=?, ${seat}time=?
              WHERE code=? AND expires>? AND (${seat}key=? OR
              (${seat}time<? AND ${other}key IS NOT ?)) RETURNING *`
              )
              .bind(key, now, code, now, key, now - lease, key)
              .first()
            if (row) {
              role = seat
              break
            }
          }
        }
      }
      if (!role) {
        return send({
          error: (await read()) ? 'Both phones are connected' : 'Check the room code'
        })
      }
      // A page from 0.2.0 or earlier steps by tile. It has to load this release.
      if (/^(up|down|left|right)$/.test(data))
        return send({ error: 'New version. Press Reload.' })
      const seat = role === 'tv' ? null : role
      row ??= await read()
      if (!row || (seat && row[seat + 'key'] !== key))
        return send({ error: 'Room closed. Join again.' })
      // A room an earlier release opened moves into the showroom, seats kept.
      if (!row.ap) {
        await db
          .prepare(
            'UPDATE games SET ap=?, bp=?, won=0 WHERE code=? AND ap IS NULL'
          )
          .bind(...placed(code, row.round || 0, now), code)
          .run()
        row = await read()
      }
      if (data === 'again' && row.won) {
        // Only a finished round resets, so a second press changes nothing.
        // The phones keep their keys, so they keep their roles. A TV that
        // only knows the room code cannot reset it.
        await db
          .prepare(
            `UPDATE games SET ap=?, bp=?, won=0, broke=NULL, round=COALESCE(round,0)+1, expires=?
          WHERE code=? AND expires>? AND won=1 AND ${
            seat ? seat + 'key' : 'host'
          }=?`
          )
          .bind(
            ...placed(code, (row.round || 0) + 1, now),
            now + hour,
            code,
            now,
            key
          )
          .run()
        row = await read()
      }
      if (!row) return send({ error: 'Room closed. Join again.' })
      const round = row.round || 0
      // Where both stand now: each held its last push since its last message,
      // for no longer than the coast, around whatever was in the way.
      const held = { a: JSON.parse(row.ap), b: JSON.parse(row.bp) }
      const stand = {},
        left = {},
        gaze = {}
      // Only the baby's own phone records a fall, as it reports each stretch
      // of crawling, so nothing is missed and nothing is recorded twice.
      const broke = JSON.parse(row.broke || '[]')
        .map(String)
        .filter(entry => entry.startsWith(round + ':'))
        .map(entry => entry.slice(entry.indexOf(':') + 1))
      const fell = []
      for (const who of ['a', 'b']) {
        // The gaze and the push up or down came last, in 0.8.0: an older row
        // reads as looking level.
        const [x, z, heading, turn, forward, since, strafe = 0, looked = 0, lift = 0] = held[who]
        const moving = !row.won && (turn || forward || strafe || lift)
        const seconds = moving ? Math.min((now - since) / 1000, coast) : 0
        stand[who] = advance(
          colliders,
          bodies[who],
          [x, z, heading],
          [turn, forward, strafe],
          seconds,
          who === 'b' && seat === 'b'
            ? (x, z) => fell.push(...bumped(x, z, [...broke, ...fell]))
            : undefined
        )
        gaze[who] = raise(looked, lift, seconds)
        left[who] = moving ? coast - seconds : 0
      }
      // m turn forward strafe lift. Pages from before 0.7.0 send no strafe,
      // and pages from before 0.8.0 no lift.
      const push = /^m (-?[01](?:\.\d\d?)?) (-?[01](?:\.\d\d?)?)(?: (-?[01](?:\.\d\d?)?))?(?: (-?[01](?:\.\d\d?)?))?$/.exec(data)
      let won = Boolean(row.won)
      if (!won && reunited(colliders, stand.a, stand.b)) {
        // Both stop where they met. If either moved since the read, the next
        // message from any screen decides again.
        const stopped = ['a', 'b'].map(who =>
          JSON.stringify([...stand[who], 0, 0, now])
        )
        const { meta } = await db
          .prepare(
            `UPDATE games SET ap=?, bp=?, won=1 WHERE code=? AND expires>?
          AND COALESCE(round,0)=? AND won=0 AND ap=? AND bp=?`
          )
          .bind(...stopped, code, now, round, row.ap, row.bp)
          .run()
        if (meta.changes) {
          won = true
          for (const who of ['a', 'b']) held[who] = [...stand[who], 0, 0, now]
          left.a = left.b = 0
        }
      }
      if (fell.length) {
        // Its own write, so a fall never waits on a move or on the reunion.
        broke.push(...fell)
        await db
          .prepare(
            `UPDATE games SET broke=? WHERE code=? AND bkey=? AND COALESCE(round,0)=?`
          )
          .bind(JSON.stringify(broke.map(id => round + ':' + id)), code, key, round)
          .run()
      }
      if (seat) {
        if (push && !won) {
          // The push a phone sends holds from now until its next message.
          const [turn, forward, strafe, lift] = [push[1], push[2], push[3] ?? 0, push[4] ?? 0].map(n =>
            Math.max(-1, Math.min(1, Number(n)))
          )
          held[seat] = [...stand[seat], turn, forward, now, strafe, gaze[seat], lift]
          left[seat] = turn || forward || strafe || lift ? coast : 0
          const { meta } = await db
            .prepare(
              `UPDATE games SET ${seat}time=?, ${seat}p=? WHERE code=? AND expires>?
            AND ${seat}key=? AND COALESCE(round,0)=? AND won=0`
            )
            .bind(now, JSON.stringify(held[seat]), code, now, key, round)
            .run()
          if (!meta.changes) return send({ error: 'Room closed. Join again.' })
        } else
          await db
            .prepare(
              `UPDATE games SET ${seat}time=? WHERE code=? AND ${seat}key=?`
            )
            .bind(now, code, key)
            .run()
        row[seat + 'time'] = now
      }
      send({
        role,
        // x, z, heading now, then the push still held (turn, forward), the
        // seconds it has left, its strafe, the gaze now and the push up or
        // down still held.
        p: ['a', 'b'].map(who => [
          ...stand[who],
          left[who] ? held[who][3] : 0,
          left[who] ? held[who][4] : 0,
          Math.round(left[who] * 1000) / 1000,
          left[who] ? held[who][6] ?? 0 : 0,
          gaze[who],
          left[who] ? held[who][8] ?? 0 : 0
        ]),
        online: [row.atime, row.btime].map(t => now - t < lease),
        round,
        won,
        // What has fallen this round, and the bill for it in dollars.
        broke,
        cost: bill(broke)
      })
    } catch {
      ws.close(1011, 'Retry')
    } finally {
      depth--
    }
  }
  return new Response(null, { status: 101, webSocket: client })
}

export default {
  async fetch(req, { DB }) {
    const url = new URL(req.url)
    if (req.headers.has('Origin') && req.headers.get('Origin') !== url.origin)
      return new Response(null, { status: 403 })
    // The tile store from 0.2.0, kept whole as a second way to play.
    if (/^\/classic(\/|$)/.test(url.pathname)) {
      url.pathname = url.pathname.slice(8) || '/'
      return classic.fetch(new Request(url, req), { DB })
    }
    if (url.pathname === '/rooms' && req.method === 'POST') return create(DB)
    if (
      /^\/ws\/\d{6}$/.test(url.pathname) &&
      req.headers.get('Upgrade') === 'websocket'
    )
      return connect(DB, url.pathname.slice(-6))
    if (Object.hasOwn(assets, url.pathname)) {
      const [body, type] = assets[url.pathname]
      return new Response(body, {
        headers: {
          'Content-Type': type + '; charset=utf-8',
          // The page names the big files by release, so a browser keeps them.
          'Cache-Control':
            url.searchParams.get('v') === version
              ? 'private, max-age=604800, immutable'
              : 'no-store'
        }
      })
    }
    return new Response(null, { status: 404 })
  }
}
