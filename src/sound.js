// Short effects made in the page, with no files. A browser stays silent until
// its first tap or key, so a sound asked for before then is simply skipped.
let context
const wake = () => {
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)()
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {}
}
addEventListener('pointerdown', wake)
addEventListener('keydown', wake)

// One note: a wave gliding from one pitch to another, fading out.
function note(wave, from, to, start, length, loud = 0.16) {
  const at = context.currentTime + start
  const voice = context.createOscillator(),
    level = context.createGain()
  voice.type = wave
  voice.frequency.setValueAtTime(from, at)
  voice.frequency.exponentialRampToValueAtTime(to, at + length)
  level.gain.setValueAtTime(0.0001, at)
  level.gain.exponentialRampToValueAtTime(loud, at + 0.012)
  level.gain.exponentialRampToValueAtTime(0.0001, at + length)
  voice.connect(level).connect(context.destination)
  voice.start(at)
  voice.stop(at + length + 0.02)
}
const sounds = {
  // The latch clicks, then the sides spring down.
  gate() {
    note('triangle', 1200, 380, 0, 0.065, 0.11)
    note('sine', 320, 950, 0.09, 0.26, 0.14)
  },
  // A questioning squeak for Parent alone.
  puzzled() {
    note('sine', 480, 790, 0, 0.16, 0.15)
    note('triangle', 720, 230, 0.15, 0.35, 0.12)
  },
  // Something toppling: three bright taps going down, then a soft thud.
  oops() {
    note('triangle', 988, 940, 0, 0.09)
    note('triangle', 784, 740, 0.1, 0.09)
    note('triangle', 587, 540, 0.2, 0.11)
    note('sine', 150, 70, 0.31, 0.2, 0.22)
  }
}
// Plays a sound if the page may. The page records what it asked for and
// whether it could be heard, for anyone reading it.
export function play(name) {
  const said = document.documentElement.dataset
  said.sound = name
  said.sounds = Number(said.sounds || 0) + 1
  try {
    if (context?.state !== 'running') return (said.heard = 'no')
    sounds[name]()
    said.heard = 'yes'
  } catch {
    said.heard = 'no'
  }
}
