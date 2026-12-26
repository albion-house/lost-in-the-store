import qr from 'qrcode-generator'
import { draw, person } from './art.js'
import { starts } from './map.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const tv =
  params.has('tv') ||
  (!params.has('join') &&
    !matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1000px)')
      .matches)
const status = $('#status')
let socket,
  repeat,
  timer,
  retry,
  last,
  won = false
const send = data => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(data)
}
function stop() {
  clearInterval(repeat)
}
function render({ a, b, online, role }) {
  if (tv) {
    const players = [a, b]
    if (last !== players.join()) {
      document
        .querySelectorAll('section canvas')
        .forEach((canvas, i) => draw(canvas, players, i))
      last = players.join()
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
  if (a === b) {
    won = true
    $('#win').hidden = false
    stop()
    clearInterval(timer)
    socket.close()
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
    send(tv ? 'tv' : localStorage.getItem(id))
    timer = setInterval(() => {
      if (Date.now() - received > 8000) ws.close()
      else send('sync')
    }, tv ? 150 : 1500)
  }
  ws.onmessage = e => {
    received = Date.now()
    const state = JSON.parse(e.data)
    status.textContent = state.error || ''
    if (!state.error) return render(state)
    failed = true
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
    if (!failed && !won) {
      status.textContent = 'Reconnecting…'
      retry = setTimeout(() => connect(code), 650)
    }
  }
}
async function host() {
  $('#tv').hidden = false
  document
    .querySelectorAll('section canvas')
    .forEach((canvas, i) => draw(canvas, starts, i))
  let code = params.get('tv')
  if (!/^\d{6}$/.test(code)) {
    try {
      const response = await fetch('/rooms', { method: 'POST' })
      code = (await response.json()).code
      history.replaceState(null, '', '/?tv=' + code)
    } catch {
      status.textContent = 'Opening the store…'
      return setTimeout(host, 1800)
    }
  }
  $('#code').textContent = code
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
  for (const button of document.querySelectorAll('#pad button')) {
    const move = () => send(button.ariaLabel)
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      stop()
      move()
      repeat = setInterval(move, 225)
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = stop
    button.onclick = e => {
      if (!e.detail) move()
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  window.onblur = stop
  document.onvisibilitychange = stop
}
