import html from './index.html'
import css from './style.css'
import { aisles, starts, steps } from './map.js'

const assets = {
  '/': [html, 'text/html'],
  '/game.js': [CLIENT, 'text/javascript'],
  '/style.css': [css, 'text/css']
}
const lease = 12000
async function create(db) {
  await db.exec(
    'CREATE TABLE IF NOT EXISTS games(code TEXT PRIMARY KEY, expires INTEGER, a INTEGER, b INTEGER, akey TEXT, bkey TEXT, atime INTEGER DEFAULT 0, btime INTEGER DEFAULT 0)'
  )
  const now = Date.now()
  await db
    .prepare('DELETE FROM games WHERE expires < ?')
    .bind(now)
    .run()
  for (let i = 0; i < 5; i++) {
    const code = String(
      100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000
    )
    const result = await db
      .prepare('INSERT OR IGNORE INTO games(code,expires,a,b) VALUES(?,?,?,?)')
      .bind(code, now + 3600000, ...starts)
      .run()
    if (result.meta.changes) return Response.json({ code })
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
      const now = Date.now()
      const first = sql =>
        db
          .prepare(sql)
          .bind(code, now)
          .first()
      let row
      if (!role) {
        if (data === 'tv') role = 'tv'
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
        const delta = Object.hasOwn(steps, data) ? steps[data] : 0
        row = await db
          .prepare(
            `UPDATE games SET ${role}time=?,
          ${role}=CASE WHEN a!=b AND substr(?,${role}+?+1,1)='.' THEN ${role}+? ELSE ${role} END
          WHERE code=? AND expires>? AND ${role}key=? RETURNING *`
          )
          .bind(now, aisles.join(''), delta, delta, code, now, key)
          .first()
      }
      if (!row) return send({ error: 'Room closed. Join again.' })
      send({
        role,
        a: row.a,
        b: row.b,
        online: [row.atime, row.btime].map(t => now - t < lease)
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
