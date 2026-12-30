import html from './index.html'
import favicon from './favicon-32.png'
import touchIcon from './apple-touch-icon.png'
import { chooseRole, lobbyForTV, seatOf, voteReplay } from './roles.js'
import css from './style.css'
import changelog from './changelog.html'
import { advance, bodies, coast, raise, reunited, starts } from './showroom/sim.js'
import { bill, bumped, clumsy } from './showroom/breakables.js'
import { busy, flight, landing, rearm, sprung, windup } from './showroom/traps.js'
import { blocked, PARENT } from './showroom/kit.js'
import { rescue, stamp } from './showroom/rescue.js'
import classic from './classic/worker.js'
import pack from 'kit:pack'
import colliders from 'kit:colliders'
import { nickname, version } from './version.js'

const label = version + ' · ' + nickname
const assets = {
  '/favicon-32.png': [favicon, 'image/png'],
  '/apple-touch-icon.png': [touchIcon, 'image/png'],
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
// The boxes this build collides with, by name. A room remembers the name it
// was last checked under.
const geometry = stamp(colliders)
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
  // What has been knocked over: a JSON list of "round:id:who", so a list left
  // behind by a round that is over counts for nothing. who is a for Parent
  // and b for Baby; an entry from before 0.8.0 has none and was the baby's.
  'broke TEXT',
  // The baby's last ride on springy furniture: [round, id, from x, from z,
  // time it was set off, ids set off this round].
  'flew TEXT',
  // The boxes the room's stored places were last checked against. A room
  // from 0.10.0 or earlier has none, so it is checked once when it next speaks.
  'geo TEXT',
  'roles TEXT'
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
    const check = () => db.prepare('SELECT maze, w, round, host, ap, bp, won, broke, flew, geo, roles FROM games').first()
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
async function create(db, roles) {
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
        'INSERT OR IGNORE INTO games(code,expires,ap,bp,host,geo,roles) VALUES(?,?,?,?,?,?,?)'
      )
      .bind(code, now + hour, ...placed(code, 0, now), host, geometry, roles ? '[]' : null)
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
    modern = false,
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
      if (!key && !role && /^tv( [a-f0-9-]{36})?$/.test(data)) {
        role = 'tv'
        key = data.slice(3)
      }
      if (!key && !role) {
        const hello = /^(choose )?([a-f0-9-]{36})$/.exec(data)
        if (hello) {
          modern = Boolean(hello[1])
          key = hello[2]
        }
      }
      const expired = 'Room not found or expired. Check the TV code.'
      if (!key && !role) return send({ error: expired })
      if (!role) {
        const choice = await chooseRole({ db, code, key, data, now, lease, read, legacy: !modern })
        if (choice.lobby || choice.error) return send(choice)
        row = choice.row
        if (!row) return send({ error: expired })
        role = seatOf(row, key)
        if (row.roles === null && !role) {
          // Renew the same seat first, including after both leases have expired.
          for (const seat of ['a', 'b']) {
            const other = seat === 'a' ? 'b' : 'a'
            row = await db.prepare(
              `UPDATE games SET ${seat}key=?, ${seat}time=?
              WHERE code=? AND expires>? AND roles IS NULL AND (${seat}key=? OR
              (${seat}time<? AND ${other}key IS NOT ?)) RETURNING *`
            ).bind(key, now, code, now, key, now - lease, key).first()
            if (row) {
              role = seat
              break
            }
          }
        }
        if (!role) return send({ error: 'Both phones are connected. Try another room.' })
      }
      // A page from 0.2.0 or earlier steps by tile. It has to load this release.
      if (/^(up|down|left|right)$/.test(data))
        return send({ error: 'New version. Press Reload.' })
      row ??= await read()
      if (!row) return send({ error: 'Room closed. Join again.' })
      if (row.roles !== null && row.won && role !== 'tv')
        row = await voteReplay({ db, code, key, data, now, hour, read, placed }) ?? row
      const seat = role === 'tv' ? null : seatOf(row, key)
      if (role !== 'tv' && !seat) return send({ error: 'Room closed. Join again.' })
      if (row.roles !== null && !row.akey)
        return send({ lobby: { tv: true, selected: lobbyForTV(row, now, lease) } })
      if (row.roles !== null && modern) {
        const move = /^move (\d+) (.*)$/.exec(data)
        data = move?.[1] === String(row.round) ? 'm ' + move[2] : 'sync'
      }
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
      // A room saved under other boxes is checked once. A player those boxes
      // now hold fast is set down on the nearest open floor; one who can
      // move is left alone, and so is a finished round, which starts again
      // from its own places. If a phone moved meanwhile, the next message
      // checks again.
      if (row.geo !== geometry) {
        // An unmoved player keeps the very text the room held.
        const text = [row.ap, row.bp],
          was = text.map(pose => JSON.parse(pose))
        const [ap, bp] = (row.won ? was : rescue(colliders, bodies, ...was)).map(
          (pose, i) => (pose === was[i] ? text[i] : JSON.stringify(pose))
        )
        await db
          .prepare(
            'UPDATE games SET ap=?, bp=?, geo=? WHERE code=? AND ap=? AND bp=? AND geo IS NOT ?'
          )
          .bind(ap, bp, geometry, code, row.ap, row.bp, geometry)
          .run()
        row = await read()
        if (!row) return send({ error: 'Room closed. Join again.' })
      }
      if (data === 'again' && row.won && row.roles === null) {
        // Only a finished round resets, so a second press changes nothing.
        // The phones keep their keys, so they keep their roles. A TV that
        // only knows the room code cannot reset it.
        await db
          .prepare(
            `UPDATE games SET ap=?, bp=?, won=0, broke=NULL, flew=NULL, round=COALESCE(round,0)+1, expires=?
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
      // A phone records only what its own player knocks over, as it reports
      // each stretch of walking, so nothing is missed or recorded twice.
      const tally = text =>
        JSON.parse(text || '[]')
          .map(entry => String(entry).split(':'))
          .filter(entry => entry[0] === String(round))
      const record = tally(row.broke)
      const broke = record.map(entry => entry[1]),
        by = record.map(entry => (entry[2] === 'a' ? 'a' : 'b'))
      const fell = []
      // A ride belongs to its round, as the bill does. While it lasts the
      // baby's phone moves nothing.
      const rode = JSON.parse(row.flew || 'null')
      const last = rode?.[0] === round ? rode : null
      let fly = last && now - last[4] < busy * 1000 ? last : null
      let launch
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
          who !== seat
            ? undefined
            : who === 'a'
            ? (x, z) => fell.push(...bumped(x, z, [...broke, ...fell], clumsy))
            : (x, z) => {
                // Once thrown, the rest of this stretch of crawling never happened.
                if (launch) return
                fell.push(...bumped(x, z, [...broke, ...fell]))
                const trap = sprung(x, z)
                if (!trap || (last && now - last[4] < rearm * 1000)) return
                const to = landing(trap, (x, z) => !blocked(colliders, PARENT, x, z))
                if (to) launch = { trap, from: [x, z], to }
              }
        )
        gaze[who] = raise(looked, lift, seconds)
        left[who] = moving ? coast - seconds : 0
      }
      if (launch) {
        // The baby is where it will land from this moment. Every screen draws
        // the ride there from the time it was set off.
        const [, , facing] = stand.b
        const next = [
          round,
          launch.trap.id,
          ...launch.from,
          now,
          [...new Set([...(last?.[5] ?? []), launch.trap.id])]
        ]
        // The baby lands still, looking up or down as before.
        const landed = JSON.stringify([...launch.to, facing, 0, 0, now, 0, gaze.b, 0])
        const { meta } = await db
          .prepare(
            `UPDATE games SET bp=?, flew=? WHERE code=? AND bkey=? AND COALESCE(round,0)=? AND won=0 AND bp=?`
          )
          .bind(landed, JSON.stringify(next), code, key, round, row.bp)
          .run()
        // Another message from this phone got there first. It answers.
        if (!meta.changes) return
        fly = next
        row.flew = JSON.stringify(next)
        stand.b = [...launch.to, facing]
        held.b = JSON.parse(landed)
        left.b = 0
        row.bp = landed
      }
      const aloft = fly && now - fly[4] < (windup + flight) * 1000
      // Coming down beside something knocks it over, as crawling into it does.
      if (seat === 'b' && !row.won && !aloft)
        fell.push(...bumped(stand.b[0], stand.b[1], [...broke, ...fell]))
      // m turn forward strafe lift. Pages from before 0.7.0 send no strafe,
      // and pages from before 0.8.0 no lift.
      const push = /^m (-?[01](?:\.\d\d?)?) (-?[01](?:\.\d\d?)?)(?: (-?[01](?:\.\d\d?)?))?(?: (-?[01](?:\.\d\d?)?))?$/.exec(data)
      let won = Boolean(row.won)
      // Nobody is found in mid-air. Once down, a giggling baby can be.
      if (!won && !aloft && reunited(colliders, stand.a, stand.b)) {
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
        // Both phones may record at once: add to the list as it stands now.
        broke.push(...fell)
        by.push(...fell.map(() => seat))
        for (let text = row.broke, tries = 0; tries < 3; tries++) {
          const list = tally(text).map(entry => entry.join(':'))
          for (const id of fell)
            if (!list.some(entry => entry.split(':')[1] === id)) list.push(`${round}:${id}:${seat}`)
          const { meta } = await db
            .prepare(
              `UPDATE games SET broke=? WHERE code=? AND ${seat}key=? AND COALESCE(round,0)=? AND COALESCE(broke,'')=?`
            )
            .bind(JSON.stringify(list), code, key, round, text || '')
            .run()
          if (meta.changes) break
          text = (await read())?.broke
        }
      }
      if (seat) {
        if (push && !won && !(seat === 'b' && fly)) {
          // The push a phone sends holds from now until its next message.
          const [turn, forward, strafe, lift] = [push[1], push[2], push[3] ?? 0, push[4] ?? 0].map(n =>
            Math.max(-1, Math.min(1, Number(n)))
          )
          held[seat] = [...stand[seat], turn, forward, now, strafe, gaze[seat], lift]
          left[seat] = turn || forward || strafe || lift ? coast : 0
          // A push worked out before a ride began must not move the baby
          // back off its landing: it is written only if no ride has started
          // since this message read the room.
          const { meta } = await db
            .prepare(
              `UPDATE games SET ${seat}time=?, ${seat}p=? WHERE code=? AND expires>?
            AND ${seat}key=? AND COALESCE(round,0)=? AND won=0
            AND (?='a' OR COALESCE(flew,'')=?)`
            )
            .bind(now, JSON.stringify(held[seat]), code, now, key, round, seat, row.flew || '')
            .run()
          if (!meta.changes) {
            const fresh = await read()
            if (fresh && seatOf(fresh, key) && (fresh.round !== round || fresh.won)) return
            if (seat !== 'b' || !fresh || (fresh.flew || '') === (row.flew || ''))
              return send({ error: 'Room closed. Join again.' })
            // The ride began meanwhile. Its own message answers.
            return
          }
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
        role: seat ?? 'tv',
        roleChoice: row.roles !== null,
        votes: row.roles !== null && won ? JSON.parse(row.roles) : undefined,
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
        // Who knocked each one over, in the same order: a or b.
        by,
        cost: bill(broke),
        // The ride the baby is on: the piece, where it was set off and the
        // seconds since. The landing is where p says the baby is.
        fly: fly && !won ? [fly[1], fly[2], fly[3], (now - fly[4]) / 1000] : null,
        // Every piece set off this round. They stay sprung, as evidence.
        sprung: last || fly ? (fly ?? last)[5] : []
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
    if (url.pathname === '/rooms' && req.method === 'POST') return create(DB, url.searchParams.has('roles'))
    if (
      /^\/ws\/\d{6}$/.test(url.pathname) &&
      req.headers.get('Upgrade') === 'websocket'
    )
      return connect(DB, url.pathname.slice(-6))
    if (Object.hasOwn(assets, url.pathname)) {
      const [body, type] = assets[url.pathname]
      return new Response(body, {
        headers: {
          'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8',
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
