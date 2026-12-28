// An unbiased server coin. The explicit picker keeps its choice when the
// other phone asks for Random.
const randomRole = () => (crypto.getRandomValues(new Uint8Array(1))[0] & 1) ? 'a' : 'b'

function startingRoles(first, second) {
  if (first === 'random') {
    if (second === 'random') return randomRole()
    return second === 'a' ? 'b' : 'a'
  }
  return first === second ? null : first
}

const other = seat => seat === 'a' ? 'b' : 'a'
export const seatOf = (row, key) =>
  key && row.akey === key ? 'a' : key && row.bkey === key ? 'b' : null

const seats = ['a', 'b']
const choices = /^(a|b|random)$/
const replay = /^replay (\d+) (keep|swap|random)$/

// A new showroom's lobby stores one waiting choice. No physical seat is
// assigned until two keys agree on compatible choices. The same column holds
// replay votes once both seats are assigned. A null column means legacy play.
export async function chooseRole({ db, code, key, data, now, lease, read, legacy }) {
  const wanted = /^pick (\w+)$/.exec(data)?.[1]
  const pick = legacy ? 'random' : choices.test(wanted) ? wanted : null
  for (let tries = 0; tries < 8; tries++) {
    const row = await read()
    if (!row || row.roles === null) return { row }
    if (seatOf(row, key)) {
      if (!legacy) return { row }
      // A recognized older page can reconnect. It cannot participate in a
      // generation-tagged swap, so keep the seats and switch to legacy replay.
      const compatible = await db.prepare(
        'UPDATE games SET roles=NULL WHERE code=? AND expires>? AND roles=? AND round=? AND akey=? AND bkey=? RETURNING *'
      ).bind(code, now, row.roles, row.round, row.akey, row.bkey).first()
      if (compatible) return { row: compatible }
      continue
    }

    if (row.akey) {
      const busy = seats.filter(seat => now - row[seat + 'time'] < lease)
      const available = seats.filter(seat => !busy.includes(seat))
      if (!available.length) return { error: 'Both phones are connected. Try another room.' }
      if (!pick) return { lobby: { busy } }
      const seat = pick === 'random' ? available.length === 2 ? randomRole() : available[0] : pick
      if (!available.includes(seat)) return { lobby: { busy, notice: 'That role is taken. Pick another.' } }
      const claimed = await db.prepare(
        `UPDATE games SET ${seat}key=?, ${seat}time=?, roles=?
        WHERE code=? AND expires>? AND roles=? AND akey=? AND bkey=?
        AND ${seat}time<? AND ${other(seat)}key IS NOT ? RETURNING *`
      ).bind(key, now, legacy ? null : '[]', code, now, row.roles, row.akey, row.bkey, now - lease, key).first()
      if (claimed) return { row: claimed }
      continue
    }

    const [owner, first, since] = JSON.parse(row.roles)
    const waiting = owner && now - since < lease
    if (!pick) {
      if (owner !== key)
        return { lobby: { busy: waiting && first !== 'random' ? [first] : [], waiting: Boolean(waiting) } }
      // Keep the pending selection through reload and while this phone stays online.
      const renewed = await db.prepare(
        'UPDATE games SET roles=? WHERE code=? AND expires>? AND roles=? AND akey IS NULL'
      ).bind(JSON.stringify([key, first, now]), code, now, row.roles).run()
      if (renewed.meta.changes) return { lobby: { selected: first, busy: [] } }
      continue
    }
    if (legacy && !waiting) {
      // An old phone can open a fresh room in its original first-come mode.
      const claimed = await db.prepare(
        'UPDATE games SET roles=NULL, akey=?, atime=? WHERE code=? AND expires>? AND roles=? AND akey IS NULL RETURNING *'
      ).bind(key, now, code, now, row.roles).first()
      if (claimed) return { row: claimed }
      continue
    }
    if (!waiting || owner === key) {
      const won = await db.prepare(
        'UPDATE games SET roles=? WHERE code=? AND expires>? AND roles=? AND akey IS NULL'
      ).bind(JSON.stringify([key, pick, now]), code, now, row.roles).run()
      if (won.meta.changes) return { lobby: { selected: pick, busy: [] } }
      continue
    }
    const assigned = startingRoles(first, pick)
    if (!assigned) return { lobby: { busy: [first], waiting: true, notice: 'That role is taken. Pick another.' } }
    const [a, b] = assigned === 'a' ? [owner, key] : [key, owner]
    const paired = await db.prepare(
      'UPDATE games SET roles=?, akey=?, bkey=?, atime=?, btime=? WHERE code=? AND expires>? AND roles=? AND akey IS NULL RETURNING *'
    ).bind(legacy ? null : '[]', a, b, now, now, code, now, row.roles).first()
    if (paired) return { row: paired }
  }
  return { lobby: { busy: [], notice: 'The room is changing. Try your choice again.' } }
}

export function lobbyForTV(row, now, lease) {
  const [owner, pick, since] = JSON.parse(row.roles)
  return owner && now - since < lease ? pick : null
}

export async function voteReplay({ db, code, key, data, now, hour, read, placed }) {
  const vote = replay.exec(data)
  if (!vote) return null
  for (let tries = 0; tries < 8; tries++) {
    const row = await read()
    const seat = row && seatOf(row, key)
    if (!seat || row.roles === null || !row.won || Number(vote[1]) !== row.round) return row
    const votes = JSON.parse(row.roles)
    votes[seat === 'a' ? 0 : 1] = vote[2]
    if (votes[0] !== votes[1]) {
      const voted = await db.prepare(
        `UPDATE games SET roles=? WHERE code=? AND expires>? AND round=? AND won=1
         AND roles=? AND akey=? AND bkey=? RETURNING *`
      ).bind(JSON.stringify(votes), code, now, row.round, row.roles, row.akey, row.bkey).first()
      if (voted) return voted
      continue
    }
    const swap = vote[2] === 'swap' || (vote[2] === 'random' && randomRole() === 'b')
    const next = await db.prepare(
      `UPDATE games SET roles='[]', akey=?, bkey=?, atime=?, btime=?, ap=?, bp=?, won=0,
        broke=NULL, flew=NULL, round=round+1, expires=?
        WHERE code=? AND expires>? AND round=? AND won=1
        AND roles=? AND akey=? AND bkey=? RETURNING *`
    ).bind(
      swap ? row.bkey : row.akey, swap ? row.akey : row.bkey, now, now,
      ...placed(code, row.round + 1, now), now + hour, code, now, row.round, row.roles, row.akey, row.bkey
    ).first()
    if (next) return next
  }
  return read()
}
