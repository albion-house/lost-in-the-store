import html from './index.html'
import css from './style.css'
import changelog from './changelog.html'
import { directions, generate, legacy } from './map.js'
import { nickname, version } from './version.js'

const label = version + ' · ' + nickname
const assets = {
  '/': [
    html.replaceAll('{{version}}', version).replaceAll('{{label}}', label),
    'text/html'
  ],
  '/changelog': [changelog, 'text/html'],
  '/game.js': [CLIENT, 'text/javascript'],
  '/style.css': [css, 'text/css']
}
const lease = 12000
const hour = 3600000
// Rooms from 0.1.0 can reconnect before anyone creates a new room, so every
// request path waits for the columns 0.2.0 added.
const added = ['maze TEXT', 'w INTEGER', 'round INTEGER DEFAULT 0', 'host TEXT']
let ready
const upgrade = db =>
  (ready ??= (async () => {
    await db.exec(
      'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0, ' +
        added.join(', ') +
        ')'
    )
    const check = () => db.prepare('SELECT maze, w, round, host FROM games').first()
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
  const store = generate()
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
        'INSERT OR IGNORE INTO games(code,expires,a,b,maze,w,host) VALUES(?,?,?,?,?,?,?)'
      )
      .bind(code, now + hour, ...store.starts, store.cells, store.w, host)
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
    sent,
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
      const first = sql =>
        db
          .prepare(sql)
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
      if (role && data === 'again') {
        // Only a finished round resets, so a second press changes nothing.
        // The phones keep their keys, so they keep their roles. A TV that
        // only knows the room code cannot reset it.
        const store = generate()
        await db
          .prepare(
            `UPDATE games SET maze=?, w=?, a=?, b=?, round=COALESCE(round,0)+1, expires=?
          WHERE code=? AND expires>? AND a=b AND ${
            role === 'tv' ? 'host' : role + 'key'
          }=?`
          )
          .bind(
            store.cells,
            store.w,
            ...store.starts,
            now + hour,
            code,
            now,
            key
          )
          .run()
      }
      if (role === 'tv') {
        row = await first('SELECT * FROM games WHERE code=? AND expires>?')
      } else if (!role) {
        const exists = await first(
          'SELECT code FROM games WHERE code=? AND expires>?'
        )
        return send({
          error: exists ? 'Both phones are connected' : 'Check the room code'
        })
      } else if (!row) {
        // Check the wall and terminal state in the same write as the step.
        // The row's own width sets the step, so a reset cannot race a move.
        const delta = `(CASE ? WHEN 'up' THEN -COALESCE(w,${legacy.w}) WHEN 'down' THEN COALESCE(w,${legacy.w}) WHEN 'left' THEN -1 WHEN 'right' THEN 1 ELSE 0 END)`
        const dir = directions.includes(data) ? data : ''
        row = await db
          .prepare(
            `UPDATE games SET ${role}time=?,
          ${role}=CASE WHEN a!=b AND substr(COALESCE(maze,?),${role}+${delta}+1,1)='.' THEN ${role}+${delta} ELSE ${role} END
          WHERE code=? AND expires>? AND ${role}key=? RETURNING *`
          )
          .bind(now, legacy.cells, dir, dir, code, now, key)
          .first()
      }
      if (!row) return send({ error: 'Room closed. Join again.' })
      const round = row.round || 0
      // The store goes out once per connection and again when a round starts.
      const store =
        sent === round
          ? {}
          : { w: row.w || legacy.w, maze: row.maze || legacy.cells }
      sent = round
      send({
        role,
        a: row.a,
        b: row.b,
        online: [row.atime, row.btime].map(t => now - t < lease),
        round,
        ...store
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
          'Cache-Control': 'no-store'
        }
      })
    }
    return new Response(null, { status: 404 })
  }
}
