// The Site: one Worker serves the page, opens rooms and holds a WebSocket per
// screen. The client reaches its host only through these five functions, so a
// build that names another module here runs the same game somewhere else.

// Which screen this address asks for, and the room it names.
export function where() {
  const params = new URLSearchParams(location.search)
  return {
    tv: params.has('tv'),
    join: params.has('join'),
    code: params.get('tv') ?? params.get('join')
  }
}
// Keep the screen and the room in the address, so a reload returns to them.
export const show = (screen, code) =>
  history.replaceState(null, '', '/?' + screen + (code ? '=' + code : ''))
// The address a phone opens to join.
export const link = code => location.origin + '/?join=' + code
// A new room: its six digits and the key that lets this TV start a round.
export const create = async () =>
  (await fetch('/rooms', { method: 'POST' })).json()
// A connection to one room. It takes the client's short messages and answers
// with the room's state as JSON, through the WebSocket members the client uses.
export const connect = code =>
  new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/ws/' +
      code
  )
