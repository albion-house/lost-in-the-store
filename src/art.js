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

