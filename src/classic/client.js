import qr from 'qrcode-generator'
import { draw, person } from './art.js'
import { directions } from './map.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const tv =
  params.has('tv') ||
  (!params.has('join') &&
    !matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1000px)')
      .matches)
const status = $('#status')
const pace = 225
let socket,
  repeat,
  timer,
  retry,
  last,
  store,
  heading,
  moved = 0,
  won = false
const send = data => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(data)
}
// One heading moves at one pace, whether it comes from the stick, a button
// or a key. A button or key steps at once, so no tap is lost. A dragged stick
// waits out the pace since the last step, so wiggling it is no faster than holding it.
function steer(dir, tap) {
  if (dir === heading) return
  heading = dir
  clearInterval(repeat)
  if (!dir || won) return
  const go = () => {
    moved = Date.now()
    send(heading)
  }
  const wait = tap ? 0 : moved + pace - Date.now()
  const start = () => {
    go()
    repeat = setInterval(go, pace)
  }
  if (wait > 0) repeat = setTimeout(start, wait)
  else start()
}
function stop() {
  steer()
  $('#stick').style.cssText = ''
}
function render({ a, b, online, role, round, w, maze }) {
  if (maze) store = { w, cells: maze }
  if (tv) {
    const players = [a, b]
    if (last !== players.join() + round && store) {
      document.querySelectorAll('section canvas').forEach((canvas, i) => {
        draw(canvas, players, i, store)
        canvas.dataset.round = round
      })
      Object.assign($('#tv').dataset, { w: store.w, maze: store.cells })
      last = players.join() + round
    }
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
      baby ? 'var(--pink)' : 'var(--mint)'
    )
    const c = $('#controls canvas').getContext('2d')
    c.setTransform(1, 0, 0, 1, 65, 65)
    c.clearRect(-65, -65, 130, 130)
    person(c, baby)
    last = role
  }
  // Everyone stays connected after a win, so Play again reaches all three.
  if (won !== (a === b)) {
    won = a === b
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
      '/classic/ws/' +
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
      history.replaceState(null, '', '/classic/?tv')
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
  let code = params.get('tv')
  if (!/^\d{6}$/.test(code)) {
    try {
      const response = await fetch('/classic/rooms', { method: 'POST' })
      const room = await response.json()
      code = room.code
      localStorage.setItem('host-' + code, room.host)
      history.replaceState(null, '', '/classic/?tv=' + code)
    } catch {
      status.textContent = 'Opening the store…'
      return setTimeout(host, 1800)
    }
  }
  $('#code').textContent = code
  const image = qr(0, 'M')
  image.addData(location.origin + '/classic/?join=' + code)
  image.make()
  $('#qr').innerHTML = image.createSvgTag(6, 24)
  connect(code)
}
function join(code) {
  history.replaceState(null, '', '/classic/?join=' + code)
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
    // The longer axis wins. A small dead zone keeps a resting thumb still.
    steer(
      size < 0.22
        ? undefined
        : Math.abs(x) > Math.abs(y)
        ? x > 0
          ? 'right'
          : 'left'
        : y > 0
        ? 'down'
        : 'up'
    )
  }
  stick.onpointerdown = e => {
    stick.setPointerCapture(e.pointerId)
    aim(e)
  }
  stick.onpointermove = e => {
    if (stick.hasPointerCapture(e.pointerId)) aim(e)
  }
  stick.onlostpointercapture = stick.onpointercancel = stick.onpointerup = stop
  stick.oncontextmenu = e => e.preventDefault()
  for (const button of document.querySelectorAll('#pad button')) {
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      steer(button.ariaLabel, true)
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = stop
    // A screen reader or the Enter key clicks without a pointer.
    button.onclick = e => {
      if (!e.detail) send(button.ariaLabel)
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  const arrow = e => directions.find(dir => e.key.toLowerCase() === 'arrow' + dir)
  window.onkeydown = e => {
    if (!arrow(e) || $('#controls').hidden) return
    e.preventDefault()
    steer(arrow(e), true)
  }
  window.onkeyup = e => {
    if (arrow(e) === heading) stop()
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
