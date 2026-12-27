// The Claude artifact: a page with no server. Its content security policy
// blocks WebSocket and fetch to other hosts, so the room lives in the two
// things an artifact page can share between open views:
//   db    a document store with live snapshots. It keeps the room, who holds
//         each seat and where each player last stood, so a reload or a late
//         TV finds them.
//   room  live events between the views open now. It carries each step, so
//         the TV follows a phone in about 50 ms.
// Nobody is in charge. Each phone checks its own steps against the store's
// walls and reports where it stands. Every view reads the same documents and
// events, so all three agree. Everyone who can open the artifact is trusted,
// which is right for one family and wrong for strangers.
//
// connect() answers the client's messages the way the Site's Worker does, so
// the client does not know which one it is talking to.
import { directions, generate, step } from '../map.js'

const lease = 12000
const hour = 3600000
const seatNames = ['a', 'b']
const sleep = ms => new Promise(done => setTimeout(done, ms))
// Both resolve null where the view cannot use them, such as signed out.
const use = name => self.claude?.use?.(name) ?? null
const shared = Promise.all([use('db'), use('room')])
const channels = {}

// Only a plain #name passes between the artifact's address and the page, so
// the screen and the room ride there: #tv-123456, #join-123456.
let shown = location.hash
export function where() {
  const [, screen, code] = /^#(tv|join)(?:-(\d{6}))?$/.exec(location.hash) || []
  return { tv: screen === 'tv', join: screen === 'join', code }
}
export function show(screen, code) {
  shown = '#' + screen + (code ? '-' + code : '')
  if (location.hash !== shown) location.replace(shown)
}
// "Use as TV" and "Join by code" are links to another hash. The Site loads a
// new page for them, so the artifact reloads too.
addEventListener('hashchange', () => {
  if (location.hash !== shown) location.reload()
})
// The page runs in a frame whose host name starts with the artifact's id.
// The address a phone opens is the artifact's link on the site that frames
// it, which accepts that id and keeps the hash.
export const link = code =>
  (location.ancestorOrigins?.[0] || 'https://claude.ai') +
  '/artifact/' +
  location.hostname.split('.')[0] +
  '#join-' +
  code

async function need() {
  const [db, room] = await shared
  if (!db || !room) throw new Error('This view cannot reach shared data')
  return { db, room }
}
export async function create() {
  const { db } = await need()
  const now = Date.now()
  const rooms = db.collection('rooms')
  // Clear rooms nobody has played for an hour, as the Site does.
  const old = await rooms
    .where('expires', '<', now)
    .limit(20)
    .get()
  for (const snap of old.docs) {
    const ref = rooms.doc(snap.id)
    for (const seat of seatNames)
      await ref
        .collection('seats')
        .doc(seat)
        .delete()
    await ref.delete()
  }
  const store = generate()
  // Only the TV that opened the room, or a seated phone, may start a round.
  const host = crypto.randomUUID()
  for (let i = 0; i < 5; i++) {
    const code = String(
      100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)
    )
    const ref = rooms.doc(code)
    // The store has no create-if-absent write. A short lease keeps two TVs
    // from opening the same six digits.
    const held = await ref.acquire({ holder: host, ttlMs: 5000 })
    if (!held.acquired || (await ref.get()).data()?.maze) continue
    await ref.set({
      expires: now + hour,
      host,
      round: 0,
      id: crypto.randomUUID(),
      w: store.w,
      maze: store.cells,
      starts: store.starts
    })
    return { code, host }
  }
  throw new Error('Try again')
}

export function connect(code) {
  const socket = {
    readyState: 0,
    send(data) {
      if (socket.readyState !== 1 || typeof data !== 'string') return
      queue = queue.then(() => handle(data)).catch(() => socket.close())
    },
    close() {
      if (socket.readyState === 3) return
      socket.readyState = 3
      clearInterval(beat)
      for (const stop of stops) stop()
      setTimeout(() => socket.onclose?.())
    }
  }
  const stops = []
  // The freshest report of where each seat's holder stands, by holder.
  const heard = { a: {}, b: {} }
  const seats = {}
  let db,
    channel,
    ref,
    room,
    role,
    key,
    host,
    sent,
    told,
    pending,
    saving,
    beat,
    stamp = 0,
    queue = Promise.resolve()
  const open = () => socket.readyState === 1
  const fail = () => socket.close()
  const seatRef = seat => ref.collection('seats').doc(seat)

  function note(report) {
    const { seat, key: holder, seq } = report || {}
    if (!seatNames.includes(seat) || typeof holder !== 'string') return
    if (!(seq > (heard[seat][holder]?.seq ?? -1))) return
    heard[seat][holder] = report
    tell()
  }
  // A seat's holder stands where they last said, if they said it this round.
  function tile(seat) {
    const report = heard[seat][seats[seat]?.key]
    return report?.round === room.id && room.maze[report.tile] === '.'
      ? report.tile
      : room.starts[seatNames.indexOf(seat)]
  }
  const found = () => tile('a') === tile('b')
  const alive = () => room && room.expires > Date.now()

  function state() {
    const now = Date.now()
    const store = sent === room.id ? {} : { w: room.w, maze: room.maze }
    sent = room.id
    return {
      role,
      a: tile('a'),
      b: tile('b'),
      online: seatNames.map(
        seat => !!seats[seat]?.key && now - seats[seat].time < lease
      ),
      round: room.round,
      ...store
    }
  }
  const answer = data => socket.onmessage?.({ data: JSON.stringify(data) })
  // Tell the client as soon as anything changes, without waiting for it to ask.
  function tell() {
    if (told || !role) return
    told = true
    queueMicrotask(() => {
      told = false
      if (open() && role && alive()) answer(state())
    })
  }

  // Keep this phone's seat and its tile where a reload or a late TV finds
  // them. One write at a time: the newest waits for the one in flight.
  async function save() {
    if (saving) return (pending = true)
    saving = true
    do {
      pending = false
      const mine = heard[role][key]
      const body = { key, time: Date.now() }
      if (mine) Object.assign(body, mine)
      seats[role] = body
      try {
        await seatRef(role).set(body)
      } catch {
        // The next step or heartbeat writes again.
      }
    } while (pending && open())
    saving = false
  }

  async function claim(offered) {
    // A browser keeps one key for a room, so the same phone gets its seat
    // back. Two tabs of one browser share that key, so the second tab takes
    // a key of its own and can hold the other seat.
    const name = 'player-' + code
    let mine
    try {
      mine = sessionStorage.getItem(name)
    } catch {
      // Storage may be missing in the frame. The key then lasts for this page.
    }
    if (!mine) {
      await sleep(1200)
      const taken = channel
        .peers()
        .some(peer => !peer.sameTab && peer.presence.key === offered)
      mine = taken ? crypto.randomUUID() : offered
      try {
        sessionStorage.setItem(name, mine)
      } catch {
        // See above.
      }
    }
    key = mine
    channel.presence({ key }).catch(() => {})
    // Renew the same seat first, including after both leases have expired.
    for (const seat of seatNames) if (seats[seat]?.key === key) role = seat
    for (const seat of seatNames) {
      if (role) break
      const free = now => !(seats[seat]?.key && now - seats[seat].time < lease)
      if (!free(Date.now())) continue
      // Two phones may reach for one seat at once. The lease lets one through.
      const held = await seatRef(seat).acquire({ holder: key, ttlMs: 3000 })
      if (!held.acquired) continue
      const current = (await seatRef(seat).get()).data()
      seats[seat] = current?.key ? current : undefined
      if (free(Date.now())) role = seat
    }
    if (role) await save()
  }

  async function handle(data) {
    if (!open()) return
    const now = Date.now()
    if (!role) {
      if (/^tv( [a-f0-9-]{36})?$/.test(data)) {
        role = 'tv'
        host = data.slice(3)
      } else if (/^[a-f0-9-]{36}$/.test(data) && alive()) await claim(data)
    }
    if (!open()) return
    if (!role)
      return answer({
        error: alive() ? 'Both phones are connected' : 'Check the room code'
      })
    // A phone that was away for 12 seconds may find its seat taken.
    if (!alive() || (role !== 'tv' && seats[role]?.key !== key))
      return answer({ error: 'Room closed. Join again.' })
    if (data === 'again' && found() && (role !== 'tv' || host === room.host)) {
      // Only a finished round resets, so a second press changes nothing.
      // The phones keep their keys, so they keep their roles.
      const store = generate()
      room = {
        ...room,
        expires: now + hour,
        round: room.round + 1,
        id: crypto.randomUUID(),
        w: store.w,
        maze: store.cells,
        starts: store.starts
      }
      await ref.set(room)
    } else if (role !== 'tv' && directions.includes(data) && !found()) {
      const to = tile(role) + step(data, room.w)
      if (room.maze[to] === '.') {
        stamp = Math.max(now, stamp + 1)
        const report = { seat: role, key, tile: to, round: room.id, seq: stamp }
        note(report)
        channel.emit('step', report).catch(() => {})
        save()
      }
    }
    answer(state())
  }

  ;(async () => {
    const both = await need()
    db = both.db
    channel = await (channels[code] ??= both.room.join('store-' + code))
    if (socket.readyState) return
    ref = db.collection('rooms').doc(code)
    // Wait for what the store holds now, not a copy from an earlier visit.
    let waiting = 3
    const first = new Promise((done, late) => {
      const seen = {}
      const once = (name, snap) => {
        if (snap.metadata.fromCache || seen[name]) return
        seen[name] = true
        if (!--waiting) done()
      }
      stops.push(
        ref.onSnapshot(snap => {
          room = snap.data()?.maze ? snap.data() : undefined
          once('room', snap)
          tell()
        }, fail)
      )
      for (const seat of seatNames)
        stops.push(
          seatRef(seat).onSnapshot(snap => {
            const body = snap.data()
            seats[seat] = body?.key ? body : undefined
            note(body)
            once(seat, snap)
            tell()
          }, fail)
        )
      setTimeout(late, 10000)
    })
    stops.push(channel.on('step', message => note(message.data), fail))
    await first
    if (socket.readyState) return
    socket.readyState = 1
    // Each phone says it is here every few seconds. The TV shows a phone that
    // has been quiet for 12 seconds as waiting, and its seat can be taken.
    beat = setInterval(() => {
      if (role && role !== 'tv' && seats[role]?.key === key) save()
      tell()
    }, 4000)
    socket.onopen?.()
  })().catch(fail)
  return socket
}
