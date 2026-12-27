import qr from 'qrcode-generator'
import { person } from './art.js'
import { version } from './version.js'
import { breakables } from './showroom/breakables.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const tv =
  params.has('tv') ||
  (!params.has('join') &&
    !matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1000px)')
      .matches)
const status = $('#status')
// A held push goes out again this often, and a changing one no faster than
// the gap. The Worker stops a player whose phone goes quiet.
const beat = 250,
  gap = 120
let socket,
  timer,
  retry,
  last,
  scene,
  beating,
  sent = 0,
  push = [0, 0],
  told = '0 0',
  won = false
const send = data => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(data)
}
// Tell the Worker the push now held: turn and forward, each from -1 to 1.
function tell() {
  clearTimeout(beating)
  const now = Date.now(),
    text = push.map(n => Math.round(n * 100) / 100).join(' ')
  const still = text === '0 0'
  if (still && told === text) return
  // Stopping goes out at once. Everything else waits out the gap.
  const wait = still ? 0 : sent + (text === told ? beat : gap) - now
  if (wait > 0) return (beating = setTimeout(tell, wait))
  sent = now
  told = text
  send('m ' + text)
  if (!still) beating = setTimeout(tell, beat)
}
// The stick, the cross and the keys each hold their own push. The one moved
// last leads; letting go of it hands back to whichever is still held.
// Left and right turn. Up walks forward and down backs away.
const holds = new Map()
function steer(source, turn = 0, forward = 0) {
  holds.delete(source)
  if (turn || forward) holds.set(source, [turn, forward])
  if (won) holds.clear()
  push = [...holds.values()].pop() ?? [0, 0]
  tell()
}
// Let go of everything.
function stop() {
  holds.clear()
  steer()
  $('#stick').style.cssText = ''
}
const pads = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }
// What has fallen, as last heard, so each new fall is announced once.
let fallen, hush
function damage(broke, cost) {
  $('#damage').hidden = !cost
  $('#bill').textContent = '$' + cost
  $('#tab').textContent = cost ? 'Damage: $' + cost : ''
  const fresh = fallen ? broke.filter(id => !fallen.includes(id)) : []
  fallen = broke
  if (!fresh.length) return
  const { name, price } = breakables.find(b => b.id === fresh.at(-1))
  $('#fell').textContent = `${name} +$${price}`
  clearTimeout(hush)
  hush = setTimeout(() => ($('#fell').textContent = ''), 3500)
}
function render({ p, online, role, round, won: found, broke, cost }) {
  damage(broke, cost)
  if (tv) {
    scene?.hear(p, found, broke)
    // One shared picture while they hug, and two again for the next round.
    document.body.classList.toggle('found', found)
    // The Worker's last answer, for anyone reading the page.
    Object.assign($('#tv').dataset, {
      a: p[0].slice(0, 3).join(),
      b: p[1].slice(0, 3).join(),
      broke: broke.join(' '),
      round
    })
    const ready = online.every(Boolean)
    $('#ticket').hidden = ready
    $('#goal').hidden = !ready
    $('#switch').hidden = ready
    online.forEach(
      (connected, i) =>
        ($(i ? '#b' : '#a').textContent = connected ? 'Ready!' : 'Waiting')
    )
  } else if (role !== last) {
    const baby = role === 'b'
    $('#controls').hidden = false
    $('#controls h2').textContent = baby ? 'You’re Baby' : 'You’re Parent'
    $('#controls').style.setProperty(
      '--accent',
      baby ? 'var(--moss)' : 'var(--clay)'
    )
    const c = $('#controls canvas').getContext('2d')
    c.setTransform(1, 0, 0, 1, 65, 65)
    c.clearRect(-65, -65, 130, 130)
    person(c, baby)
    last = role
  }
  // Everyone stays connected after a win, so Play again reaches all three.
  if (won !== found) {
    won = found
    $('#win').hidden = !won
    stop()
    // A thumb still on the stick must not start the next round by accident.
    $('#again').disabled = true
    if (won)
      setTimeout(() => {
        $('#again').disabled = false
        if (!$('#again').hidden) $('#again').focus()
      }, 1000)
  }
}
function connect(code) {
  clearTimeout(retry)
  $('form').hidden = true
  status.textContent = 'Connecting…'
  const ws = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/ws/' +
      code
  ))
  let received = Date.now(),
    failed = false
  ws.onopen = () => {
    const id = 'player-' + code
    if (!tv && !localStorage.getItem(id))
      localStorage.setItem(id, crypto.randomUUID())
    const host = localStorage.getItem('host-' + code)
    // Only the TV that opened the room may start a new round.
    $('#again').hidden = tv && !host
    send(tv ? (host ? 'tv ' + host : 'tv') : localStorage.getItem(id))
    let asked = 0
    timer = setInterval(() => {
      if (Date.now() - received > 8000) ws.close()
      // The TV follows play closely. Everyone watches a win screen for a reset.
      else if (Date.now() - asked >= (won ? 600 : tv ? 0 : 1500)) {
        asked = Date.now()
        send('sync')
      }
    }, 150)
  }
  ws.onmessage = e => {
    received = Date.now()
    const state = JSON.parse(e.data)
    status.textContent = state.error || ''
    if (!state.error) return render(state)
    failed = true
    won = false
    $('#win').hidden = true
    ws.close()
    if (tv) {
      history.replaceState(null, '', '/?tv')
      status.textContent = 'Room closed. Refresh for a new code.'
    } else {
      last = null
      $('#controls').hidden = true
      $('form').hidden = false
    }
  }
  ws.onclose = () => {
    clearInterval(timer)
    stop()
    if (!failed) {
      status.textContent = 'Reconnecting…'
      retry = setTimeout(() => connect(code), 650)
    }
  }
}
async function host() {
  $('#tv').hidden = false
  document.body.classList.add('tv')
  let code = params.get('tv')
  if (!/^\d{6}$/.test(code)) {
    try {
      const response = await fetch('/rooms', { method: 'POST' })
      const room = await response.json()
      code = room.code
      localStorage.setItem('host-' + code, room.host)
      history.replaceState(null, '', '/?tv=' + code)
    } catch {
      status.textContent = 'Opening the store…'
      return setTimeout(host, 1800)
    }
  }
  $('#code').textContent = code
  // The 3D store loads beside the room, so phones can join while it does.
  if (!scene) {
    const fresh = '?v=' + version
    import('/showroom.js' + fresh)
      .then(({ open }) =>
        open({
          canvas: $('#view'),
          pack: '/kit.pack' + fresh,
          where: [...document.querySelectorAll('.where')],
          marks: [...document.querySelectorAll('.mark')],
          progress: (n, of) =>
            ($('#load').textContent =
              n < of ? `Unpacking furniture… ${n} of ${of}` : '')
        })
      )
      .then(opened => {
        scene = opened
        last = null
        send('sync')
      })
      .catch(error => {
        console.error(error)
        $('#load').textContent = 'This browser could not draw the store. Try the classic store.'
      })
  }
  const image = qr(0, 'M')
  image.addData(location.origin + '/?join=' + code)
  image.make()
  $('#qr').innerHTML = image.createSvgTag(6, 24)
  connect(code)
}
function join(code) {
  history.replaceState(null, '', '/?join=' + code)
  connect(code)
}
if (tv) host()
else {
  $('#phone').hidden = false
  $('form').onsubmit = e => {
    e.preventDefault()
    join($('#room').value)
  }
  if (/^\d{6}$/.test(params.get('join'))) join(params.get('join'))
  const stick = $('#stick')
  const aim = e => {
    const box = stick.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width * 2 - 1,
      y = (e.clientY - box.top) / box.height * 2 - 1
    const size = Math.hypot(x, y),
      reach = Math.min(1, size) / (size || 1)
    stick.style.setProperty('--x', x * reach)
    stick.style.setProperty('--y', y * reach)
    // A small dead zone keeps a resting thumb still. Past it, how far the
    // thumb is from the middle sets how fast.
    if (size < 0.22) steer('stick')
    else steer('stick', -x * reach, -y * reach)
  }
  stick.onpointerdown = e => {
    stick.setPointerCapture(e.pointerId)
    aim(e)
  }
  stick.onpointermove = e => {
    if (stick.hasPointerCapture(e.pointerId)) aim(e)
  }
  stick.onlostpointercapture = stick.onpointercancel = stick.onpointerup = () => {
    steer('stick')
    stick.style.cssText = ''
  }
  stick.oncontextmenu = e => e.preventDefault()
  for (const button of document.querySelectorAll('#pad button')) {
    const way = pads[button.ariaLabel]
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      steer('pad', ...way)
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = () =>
      steer('pad')
    // A screen reader or the Enter key clicks without a pointer: one short step.
    button.onclick = e => {
      if (e.detail) return
      steer('pad', ...way)
      setTimeout(() => steer('pad'), 300)
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  const arrow = e => pads[e.key.toLowerCase().replace('arrow', '')]
  let key
  window.onkeydown = e => {
    if (!arrow(e) || $('#controls').hidden) return
    e.preventDefault()
    key = e.key
    steer('key', ...arrow(e))
  }
  window.onkeyup = e => {
    if (e.key === key) steer('key')
  }
  window.onblur = window.onpagehide = document.onvisibilitychange = stop
}
$('#again').onclick = () => send('again')
$('#reload').onclick = () => location.reload()
const root = document.documentElement
const enter = root.requestFullscreen || root.webkitRequestFullscreen
const active = () => document.fullscreenElement || document.webkitFullscreenElement
if (tv && enter) {
  const full = $('#full')
  full.hidden = false
  full.onclick = () =>
    active()
      ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      : enter.call(root)
  document.onfullscreenchange = document.onwebkitfullscreenchange = () =>
    (full.textContent = active() ? 'Exit fullscreen' : 'Fullscreen')
}
