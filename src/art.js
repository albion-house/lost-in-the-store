const ink = '#382743',
  skin = '#f7b77f',
  hair = '#603346'
function oval(c, x, y, w, h, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  c.fill()
}
function box(c, x, y, w, h, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
export function person(c, baby) {
  const dot = (...args) => oval(c, ...args)
  const color = baby ? '#ff6f9a' : '#13bca0'
  dot(0, 33, 42, 13, '#612e5340')
  if (baby) {
    dot(-16, -32, 9, 13, skin)
    dot(16, -32, 9, 13, skin)
    dot(0, -24, 25, 19, '#c3e5ef')
    dot(0, -27, 24, 14, 'white')
    dot(0, -5, 23, 19, skin)
    for (const side of [-1, 1]) dot(side * 25, 30, 10, 9, skin)
    c.translate(0, 13)
  } else {
    dot(0, -39, 19, 16, hair)
    dot(0, -13, 39, 35, hair)
    for (const side of [-1, 1]) {
      dot(side * 14, 34, 11, 9, ink)
      dot(side * 29, 18, 8, 10, skin)
    }
    box(c, -27, 0, 54, 36, 15, color)
    box(c, -19, 22, 38, 5, 2, '#a5ffdb')
    c.translate(0, -10)
  }
  for (const side of [-1, 1]) dot(side * 31, 4, 8, 9, skin)
  dot(0, 4, 33, 29, '#c9795b')
  dot(0, 0, 33, 29, skin)
  dot(-16, -15, 7, 4, '#ffd299')
  if (baby) {
    dot(0, -24, 7, 6, hair)
    dot(5, -29, 5, 5, hair)
    dot(8, -32, 4, 3, hair)
  } else {
    dot(-16, -21, 21, 12, hair)
    dot(19, -19, 16, 10, hair)
  }
  for (const side of [-1, 1]) {
    dot(side * 13, 2, 4, 6, ink)
    dot(side * 13 + 1, 0, 1.5, 2, 'white')
    dot(side * 21, 11, 7, 4, '#ef7f75')
  }
  dot(0, 13, 7, 6, ink)
  dot(0, 16, 5, 3, '#ff808e')
  if (baby) {
    dot(0, 14, 12, 8, color)
    dot(0, 16, 7, 7, 'white')
    dot(0, 16, 4, 4, color)
  }
}

function shelf(c, x, y) {
  const colors = ['#ff846f', '#26bdb7', '#8f7add', '#ffa82e']
  const kind = (Math.floor(x / 4) + Math.floor(y / 3)) % 4
  box(c, 4, 18, 99, 88, 9, '#6c3e513d')
  box(c, 2, 12, 96, 87, 8, '#784156')
  box(c, 6, 70, 88, 25, 5, '#c37353')
  box(c, 9, 84, 82, 4, 2, '#9e5646')
  c.translate(-5, -13)
  c.scale(1, 0.98)
  box(c, 2, 1, 96, 89, 12, '#704958')
  box(c, 4, 0, 92, 80, 10, '#ffbf7d')
  box(c, 9, 5, 82, 68, 8, '#aa674e')
  for (let i = 0; i < 2; i++) {
    const X = 29 + i * 42,
      color = colors[(i + x + y) % 4]
    if (kind === 0) {
      // teddy bears
      for (const side of [-1, 1]) {
        oval(c, X + side * 13, 24, 7, 8, '#ea9548')
        oval(c, X + side * 11, 59, 9, 8, '#ea9548')
      }
      oval(c, X, 49, 14, 15, '#ffbd64')
      oval(c, X, 34, 18, 16, '#ffbd64')
      for (const side of [-1, 1]) oval(c, X + side * 7, 32, 2, 3, ink)
      oval(c, X, 39, 7, 6, '#fff2bf')
      oval(c, X, 37, 3, 2, ink)
    } else if (kind === 1) {
      box(c, X - 16, 20, 32, 42, 4, color)
      box(c, X - 10, 13, 20, 13, 5, '#fff4db')
      box(c, X - 16, 34, 32, 13, 2, '#fff4db')
      oval(c, X, 40, 5, 5, color)
    } else if (kind === 2) {
      for (let j = 0; j < 3; j++) {
        box(c, X - 18, 11 + j * 19, 36, 17, 5, colors[(i + j + x) % 4])
        box(c, X - 13, 13 + j * 19, 19, 4, 2, '#ffffff88')
      }
    } else {
      box(c, X - 10, 11, 20, 40, 10, '#ffe4af')
      box(c, X - 6, 15, 12, 40, 6, '#aa674e')
      box(c, X - 17, 26, 34, 35, 6, color)
      box(c, X - 13, 30, 26, 4, 2, '#ffffff77')
      oval(c, X, 44, 4, 4, '#ffe4af')
    }
  }
  box(c, 8, 75, 84, 6, 3, '#ffdda4')
  box(c, 37, 78, 26, 9, 2, '#fff8d2')
}

export function draw(canvas, players, focus, { cells, w: width }) {
  const aisles = cells.match(new RegExp('.{' + width + '}', 'g'))
  const c = canvas.getContext('2d')
  const tile = players[focus]
  const left = Math.min(width - 9, Math.max(0, tile % width - 4))
  const top = Math.min(
    aisles.length - 7,
    Math.max(0, Math.floor(tile / width) - 3)
  )
  // Oblique projection keeps the movement axes readable on both cameras.
  c.setTransform(1.11, 0, 0.12, 1, -111 * left - 12 * top - 91.5, -100 * top)
  aisles.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      c.save()
      c.translate(x * 100, y * 100)
      box(c, 0, 0, 100, 100, 0, (x + y) % 2 ? '#ffebbe' : '#fff4d8')
      c.restore()
    })
  )
  aisles.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      if (cell !== '#') return
      c.save()
      c.translate(x * 100, y * 100)
      shelf(c, x, y)
      c.restore()
    })
  )
  players.forEach((p, i) => {
    c.save()
    c.translate((p % width) * 100 + 50, Math.floor(p / width) * 100 + 50)
    c.transform(0.9, 0, -0.108, 1, 0, 0)
    if (i === focus) {
      oval(c, 0, 0, 49, 49, i ? '#ff80a8' : '#37dbbc')
      oval(c, 0, 0, 43, 43, '#fff9de')
    }
    person(c, i === 1)
    c.restore()
  })
  canvas.dataset.tile = tile
}
