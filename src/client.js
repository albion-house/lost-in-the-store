import qr from 'qrcode-generator'
import { person } from './art.js'
import { version } from './version.js'
import { aim } from './stick.js'
import { breakables, tag } from './showroom/breakables.js'
import { traps, windup, flight } from './showroom/traps.js'
import { play } from './sound.js'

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
  retry,
  againDelay,
  revealDelay,
  currentRound,
  roleChoice = false,
  canReplay = !tv,
  last,
  scene,
  beating,
  sent = 0,
  push = [0, 0, 0, 0],
  told = '0 0 0 0',
  // How many numbers the Worker answering takes in a push.
  takes = 4,
  won = false
const send = data => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(data)
}
// Tell the Worker the push now held: turn, forward, strafe and lift (look
// up or down), each from -1 to 1. The Worker sets the speeds, so a phone can ask for no more than full.
function tell() {
  clearTimeout(beating)
  const now = Date.now(),
    text = push.map(n => Math.round(n * 100) / 100 || 0).join(' ')
  const still = text === '0 0 0 0'
  if (still && told === text) return
  // Stopping goes out at once. Everything else waits out the gap.
  const wait = still ? 0 : sent + (text === told ? beat : gap) - now
  if (wait > 0) return (beating = setTimeout(tell, wait))
  sent = now
  told = text
  // Older Workers accept only turn and forward, or those and strafe. Keep
  // those controls usable during a rollout until the room reconnects to a
  // Worker that takes them all.
  const command = roleChoice ? 'move ' + currentRound : 'm'
  send(command + ' ' + text.split(' ').slice(0, takes).join(' '))
  if (!still) beating = setTimeout(tell, beat)
}
// Looking and moving are held apart, so neither ever changes the other. The
// stick, the cross and the keys each hold their own; the one moved last
// leads, and letting go of it hands back to whichever is still held.
const looks = new Map(),
  moves = new Map()
function hold(held, source, ...amount) {
  held.delete(source)
  if (amount.some(Boolean)) held.set(source, amount)
  if (won) looks.clear(), moves.clear()
  const [turn, lift] = [...looks.values()].pop() ?? [0, 0]
  push = [turn, ...([...moves.values()].pop() ?? [0, 0]), lift]
  tell()
}
// A left turn is positive, and so is looking up. Forward and a step to the
// right are positive.
const look = (source, turn = 0, lift = 0) => hold(looks, source, turn, lift)
const move = (source, forward = 0, strafe = 0) => hold(moves, source, forward, strafe)
// A resting thumb inside the dead zone does nothing. Past it the push grows
// from nothing, so there is no jump at the edge.
const past = (size, dead) => Math.max(0, Math.min(1, size) - dead) / (1 - dead)
const rest = { move: 0.18 }
// Let go of everything.
const resets = []
function stop() {
  for (const reset of resets) reset()
  looks.clear()
  moves.clear()
  look()
  for (const id of ['#look', '#stick']) $(id).style.cssText = ''
}
// Keep the screen on while in a room, the win screen included: a phone that
// locks itself drops out of the game. Where the browser has no wake lock or
// refuses one, as in low power mode, play goes on without it, and the next
// touch, reconnection or return to the page asks again.
let lock,
  asking,
  joined = false
async function awake() {
  if (!joined || lock || asking || document.visibilityState !== 'visible') return
  if (!navigator.wakeLock) return
  asking = true
  try {
    const got = await navigator.wakeLock.request('screen')
    got.addEventListener('release', () => {
      if (lock === got) lock = undefined
    })
    lock = got
    if (!joined) sleep()
  } catch {}
  asking = false
}
function sleep() {
  joined = false
  lock?.release().catch(() => {})
  lock = undefined
}
document.addEventListener('visibilitychange', awake)
addEventListener('pointerdown', awake)
// What has fallen, as last heard, so each new fall is announced once: who
// did it, what it was and what it costs. The TV says every one, and a phone
// says its own player's, where the player is looking.
let fallen, hush, said
const names = { a: 'Parent', b: 'Baby', random: 'Random' }
const replayNames = { keep: 'Keep roles', swap: 'Swap roles', random: 'Random again' }

function roleOptions(picker, submit) {
  picker.append($('#role-options').content.cloneNode(true))
  const buttons = [...picker.querySelectorAll('[data-pick]')]
  for (const button of buttons) button.onclick = () => {
    for (const option of buttons) option.disabled = true
    submit(button.dataset.pick)
  }
  return ({ busy = [], selected, notice }) => {
    picker.hidden = false
    picker.querySelector('.role-message').textContent =
      notice || (selected ? `You picked ${names[selected]}. Waiting for the other phone…` : '')
    for (const button of buttons) {
      const pick = button.dataset.pick
      button.disabled = busy.includes(pick) || pick === selected
      if (pick !== 'random')
        button.textContent = names[pick] + (busy.includes(pick) ? ' · Taken' : '')
    }
  }
}
function reveal(text) {
  const el = $('#role-reveal')
  clearTimeout(revealDelay)
  el.textContent = text
  el.hidden = false
  revealDelay = setTimeout(() => { el.hidden = true }, 2500)
}

function damage(broke, by, cost, role) {
  $('#damage').hidden = !cost
  $('#bill').textContent = '$' + cost
  $('#tab').textContent = cost ? 'Damage: $' + cost : ''
  const fresh = fallen ? broke.filter(id => !fallen.includes(id)) : []
  fallen = broke
  const mine = fresh.filter(id => tv || by[broke.indexOf(id)] === role)
  if (!mine.length) return
  const id = mine.at(-1)
  said = `${names[by[broke.indexOf(id)]]} · ${tag(breakables.find(b => b.id === id))}`
  $('#fell').textContent = said
  play('oops')
  clearTimeout(hush)
  hush = setTimeout(() => {
    $('#fell').textContent = ''
    said = ''
  }, 3500)
}
function render({ p, online, role, round, roleChoice: choosing, votes, won: found, broke = [], by = [], cost = 0, fly = null, sprung = [] }) {
  const newRound = currentRound !== round
  currentRound = round
  roleChoice = Boolean(choosing)
  if (newRound && roleChoice) {
    stop()
    reveal(tv ? 'Roles are in! Find each other!' : 'Roles are in! You’re ' + names[role] + '!')
  }
  $('#again').hidden = roleChoice || !canReplay
  const replay = $('#replay-roles')
  replay.hidden = !roleChoice || !found
  if (roleChoice && found) {
    const pick = votes?.[role === 'a' ? 0 : 1]
    $('#replay-message').textContent = tv
      ? 'Both phones choose how to play the next round.'
      : pick
      ? 'You picked ' + replayNames[pick] + '. Waiting for the other phone to agree.'
      : 'Both phones must choose the same option.'
    for (const button of replay.querySelectorAll('[data-replay]')) {
      button.hidden = tv
      button.disabled = button.dataset.replay === pick
    }
  }
  $('#role-picker').hidden = true
  takes = p[0].length < 7 ? 2 : p[0].length < 9 ? 3 : 4
  damage(broke, by, cost, role)
  // Every screen says so while the baby is in the air and just after. A
  // phone also says what its own player just knocked over.
  if (fly && fly[3] < windup + flight + 1.6)
    status.textContent = 'Wheee! The ' + traps.find(t => t.id === fly[0]).name + ' tossed Baby'
  else if (said && !tv) status.textContent = said

  if (tv) {
    scene?.hear(p, found, broke, fly, sprung, by)
    // One shared picture while they hug, and two again for the next round.
    document.body.classList.toggle('found', found)
    // The Worker's last answer, for anyone reading the page.
    Object.assign($('#tv').dataset, {
      a: p[0].slice(0, 3).join(),
      b: p[1].slice(0, 3).join(),
      broke: broke.join(' '),
      by: by.join(' '),
      fly: fly ? fly[0] : '',
      sprung: sprung.join(' '),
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
    $('#win [data-change-room]').hidden = false
  }
  if (!tv) $('#change-playing').hidden = found
  // Everyone stays connected after a win, so Play again reaches all three.
  if (won !== found) {
    won = found
    $('#win').hidden = !won
    stop()
    // A thumb still on the stick must not start the next round by accident.
    $('#again').disabled = true
    clearTimeout(againDelay)
    if (won)
      againDelay = setTimeout(() => {
        $('#again').disabled = false
        if (!$('#again').hidden) $('#again').focus()
      }, 1000)
  }
}
const roomSocket = code =>
  new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') +
      location.host +
      '/ws/' +
      code
  )
function playerKey(code) {
  const id = 'player-' + code
  if (!localStorage.getItem(id)) localStorage.setItem(id, crypto.randomUUID())
  return localStorage.getItem(id)
}
function connect(code, ws = roomSocket(code), accepted) {
  clearTimeout(retry)
  socket = ws
  $('#join').hidden = true
  status.textContent = accepted ? '' : 'Connecting…'
  joined = true
  awake()
  let received = Date.now(),
    timer,
    failed = false
  const watch = () => {
    let asked = 0
    timer = setInterval(() => {
      if (socket !== ws || ws.readyState !== WebSocket.OPEN) return
      if (Date.now() - received > 8000) ws.close()
      // The TV follows play closely. Everyone watches a win screen for a reset.
      else if (Date.now() - asked >= (won ? 600 : tv ? 0 : 1500)) {
        asked = Date.now()
        ws.send('sync')
      }
    }, 150)
  }
  ws.onopen = () => {
    if (socket !== ws) return
    awake()
    const host = localStorage.getItem('host-' + code)
    // Only the TV that opened the room may start a new round.
    canReplay = !tv || Boolean(host)
    ws.send(tv ? (host ? 'tv ' + host : 'tv') : 'choose ' + playerKey(code))
    watch()
  }
  ws.onmessage = e => {
    if (socket !== ws) return
    received = Date.now()
    const state = JSON.parse(e.data)
    status.textContent = state.error || ''
    if (!state.error) return renderRoom(state)
    failed = true
    sleep()
    won = false
    $('#win').hidden = true
    ws.close()
    if (tv) {
      history.replaceState(null, '', '/?tv')
      status.textContent = 'Room closed. Refresh for a new code.'
    } else {
      last = null
      $('#controls').hidden = true
      $('#role-picker').hidden = true
      for (const button of changeButtons) button.hidden = true
      $('#join').hidden = false
    }
  }
  ws.onclose = () => {
    clearInterval(timer)
    if (socket !== ws) return
    stop()
    if (!failed) {
      status.textContent = 'Reconnecting…'
      retry = setTimeout(() => connect(code), 650)
    }
  }
  if (accepted) {
    renderRoom(accepted)
    watch()
  }
}
async function host() {
  $('#tv').hidden = false
  document.body.classList.add('tv')
  let code = params.get('tv')
  if (!/^\d{6}$/.test(code)) {
    try {
      const response = await fetch('/rooms?roles', { method: 'POST' })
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
const changeButtons = document.querySelectorAll('[data-change-room]')
const showRoles = roleOptions($('#role-picker'), pick => send('pick ' + pick))
function renderRoom(state) {
  if (!state.lobby) return render(state)
  const lobby = state.lobby
  if (tv) {
    $('#a').textContent = lobby.selected === 'a' ? 'Picked' : 'Waiting'
    $('#b').textContent = lobby.selected === 'b' ? 'Picked' : 'Waiting'
    status.textContent = lobby.selected === 'random' ? 'One phone picked Random' : ''
    return
  }
  $('#controls').hidden = true
  $('#change-playing').hidden = !lobby.selected
  showRoles(lobby)
}
for (const button of document.querySelectorAll('[data-replay]'))
  button.onclick = () => send('replay ' + currentRound + ' ' + button.dataset.replay)

function changeRooms() {
  const dialog = $('#change-room'),
    input = $('#new-room'),
    submit = $('#join-new'),
    message = $('#change-status')
  const picker = $('#change-roles')
  let candidate, timeout, probe
  const unavailable = 'Couldn’t connect. Try again.'
  const watchCandidate = () => {
    clearTimeout(timeout)
    timeout = setTimeout(() => error(unavailable), 8000)
  }
  const stopProbe = () => {
    clearInterval(probe)
    probe = undefined
  }
  const showChoices = roleOptions(picker, pick => {
    if (!candidate) return
    stopProbe()
    watchCandidate()
    candidate.send('pick ' + pick)
  })
  function discard() {
    const ws = candidate
    candidate = undefined
    stopProbe()
    clearTimeout(timeout)
    return ws
  }
  function cancel() {
    discard()?.close()
    dialog.close()
  }
  function error(text) {
    discard()?.close()
    message.textContent = text
    picker.hidden = true
    submit.disabled = false
    input.disabled = false
    input.focus()
  }
  for (const button of changeButtons) button.onclick = () => {
    stop()
    input.value = ''
    picker.hidden = true
    message.textContent = ''
    submit.disabled = input.disabled = false
    dialog.showModal()
  }
  dialog.oncancel = e => {
    e.preventDefault()
    cancel()
  }
  $('#cancel-change').onclick = cancel
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault()
    if (candidate || !/^\d{6}$/.test(input.value)) return
    const code = input.value
    if (code === new URLSearchParams(location.search).get('join')) {
      error('You’re already in this room.')
      return
    }
    message.textContent = 'Checking room…'
    submit.disabled = input.disabled = true
    const ws = (candidate = roomSocket(code))
    watchCandidate()
    ws.onclose = () => {
      if (candidate === ws) error(unavailable)
    }
    ws.onopen = () => {
      if (candidate === ws) ws.send('choose ' + playerKey(code))
    }
    ws.onmessage = e => {
      if (candidate !== ws) return
      const state = JSON.parse(e.data)
      if (state.error) return error(state.error)
      if (state.lobby && !state.lobby.selected) {
        clearTimeout(timeout)
        message.textContent = ''
        showChoices(state.lobby)
        probe ??= setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('sync')
        }, 1500)
        return
      }
      if (!state.lobby && state.role !== 'a' && state.role !== 'b') return error(unavailable)
      discard()
      // Stop the old room's push before closing its socket. From here on,
      // only the accepted socket can render state or schedule reconnection.
      stop()
      const old = socket
      clearTimeout(againDelay)
      clearTimeout(hush)
      clearTimeout(revealDelay)
      $('#role-reveal').hidden = true
      currentRound = undefined
      roleChoice = false
      won = false
      last = fallen = said = undefined
      $('#win').hidden = true
      $('#fell').textContent = ''
      history.replaceState(null, '', '/?join=' + code)
      connect(code, ws, state)
      old?.close()
      dialog.close()
    }
  }
}
if (tv) host()
else {
  $('#phone').hidden = false
  changeRooms()
  $('#join').onsubmit = e => {
    e.preventDefault()
    join($('#room').value)
  }
  if (/^\d{6}$/.test(params.get('join'))) join(params.get('join'))
  // On a phone the bill sits beside the player's name, clear of every control.
  $('#who').append($('#damage'))
  // Each stick follows the one touch that landed on it, so two thumbs work
  // at once, and losing that touch any way at all stops that stick only.
  function thumb(el, aim, drop) {
    let id
    resets.push(() => { id = undefined })
    el.onpointerdown = e => {
      if (id !== undefined) return
      id = e.pointerId
      el.setPointerCapture(id)
      aim(e, el.getBoundingClientRect())
    }
    el.onpointermove = e => {
      if (e.pointerId === id) aim(e, el.getBoundingClientRect())
    }
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = e => {
      if (e.pointerId !== id) return
      id = undefined
      el.style.cssText = ''
      drop()
    }
    el.oncontextmenu = e => e.preventDefault()
  }
  // The bottom stick walks: up is forward, sideways is a sidestep, and
  // anything between is that direction, no faster than straight ahead.
  thumb(
    $('#stick'),
    (e, box) => {
      const x = ((e.clientX - box.left) / box.width) * 2 - 1,
        y = ((e.clientY - box.top) / box.height) * 2 - 1
      const size = Math.hypot(x, y) || 1,
        shown = Math.min(1, size) / size,
        speed = past(size, rest.move) / size
      $('#stick').style.setProperty('--x', x * shown)
      $('#stick').style.setProperty('--y', y * shown)
      move('stick', -y * speed, x * speed)
    },
    () => move('stick')
  )
  // The top stick looks: sideways turns, and up looks up. stick.js says how
  // much: a small dead zone, then a smooth answer all the way to the rim.
  thumb(
    $('#look'),
    (e, box) => {
      const x = ((e.clientX - box.left) / box.width) * 2 - 1,
        y = ((e.clientY - box.top) / box.height) * 2 - 1
      const size = Math.hypot(x, y) || 1,
        shown = Math.min(1, size) / size
      $('#look').style.setProperty('--x', x * shown)
      $('#look').style.setProperty('--y', y * shown)
      const [right, down] = aim(x, y)
      look('stick', -right, -down)
    },
    () => look('stick')
  )
  const pads = { up: [1, 0], down: [-1, 0], left: [0, -1], right: [0, 1] }
  for (const button of document.querySelectorAll('#pad button')) {
    const way = pads[button.ariaLabel]
    button.onpointerdown = e => {
      button.setPointerCapture(e.pointerId)
      move('pad', ...way)
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = () =>
      move('pad')
    // A screen reader or the Enter key clicks without a pointer: one short step.
    button.onclick = e => {
      if (e.detail) return
      move('pad', ...way)
      setTimeout(() => move('pad'), 300)
    }
    button.oncontextmenu = e => e.preventDefault()
  }
  // Keys, for a desk: W A S D or the up and down arrows walk and sidestep,
  // the left and right arrows or Q and E turn, and R and F look up and down.
  const keys = {
    w: [0, 1, 0, 0],
    arrowup: [0, 1, 0, 0],
    s: [0, -1, 0, 0],
    arrowdown: [0, -1, 0, 0],
    a: [0, 0, -1, 0],
    d: [0, 0, 1, 0],
    arrowleft: [1, 0, 0, 0],
    q: [1, 0, 0, 0],
    arrowright: [-1, 0, 0, 0],
    e: [-1, 0, 0, 0],
    r: [0, 0, 0, 1],
    f: [0, 0, 0, -1]
  }
  const down = new Set()
  const typed = () => {
    const [turn, forward, strafe, lift] = [0, 1, 2, 3].map(i =>
      [...down].reduce((sum, key) => sum + keys[key][i], 0)
    )
    const size = Math.hypot(forward, strafe) || 1
    look('key', turn, lift)
    move('key', forward / size, strafe / size)
  }
  window.onkeydown = e => {
    const key = e.key.toLowerCase()
    if (!keys[key] || $('#controls').hidden || $('#change-room').open || e.target.matches('input')) return
    e.preventDefault()
    if (e.repeat) return
    down.add(key)
    typed()
  }
  window.onkeyup = e => {
    if (down.delete(e.key.toLowerCase())) typed()
  }
  resets.push(() => down.clear())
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
