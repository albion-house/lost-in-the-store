// Rooms created by 0.1.0 have no stored store. They keep this one.
export const legacy = {
  w: 13,
  cells: [
    '#############',
    '#...#...#...#',
    '#.#.#.#.#.#.#',
    '#.#...#...#.#',
    '#.###...###.#',
    '#.#...#...#.#',
    '#.#.#.#.#.#.#',
    '#...#...#...#',
    '#############'
  ].join('')
}
export const directions = ['up', 'down', 'left', 'right']
export const step = (dir, w) => ({ up: -w, down: w, left: -1, right: 1 }[dir])

// Steps from one tile to every tile it can reach.
export function distances(cells, w, from) {
  const seen = new Map([[from, 0]])
  for (const tile of seen.keys())
    for (const dir of directions) {
      const next = tile + step(dir, w)
      if (cells[next] === '.' && !seen.has(next))
        seen.set(next, seen.get(tile) + 1)
    }
  return seen
}

// A store of aisles carved between shelves. Carving from one tile keeps every
// aisle connected. Extra gaps add loops, so one wrong turn is not a dead end.
export function generate(random = Math.random, w = 21, h = 15) {
  const pick = n => Math.floor(random() * n)
  let best
  for (let attempt = 0; attempt < 20; attempt++) {
    const cells = Array(w * h).fill('#')
    const first = w + 1
    cells[first] = '.'
    const path = [first]
    while (path.length) {
      const tile = path[path.length - 1]
      const x = tile % w,
        y = Math.floor(tile / w)
      const open = [
        [0, -2],
        [0, 2],
        [-2, 0],
        [2, 0]
      ].filter(
        ([dx, dy]) =>
          x + dx > 0 &&
          x + dx < w - 1 &&
          y + dy > 0 &&
          y + dy < h - 1 &&
          cells[tile + dx + dy * w] === '#'
      )
      if (!open.length) path.pop()
      else {
        const [dx, dy] = open[pick(open.length)]
        cells[tile + dx / 2 + (dy / 2) * w] = '.'
        cells[tile + dx + dy * w] = '.'
        path.push(tile + dx + dy * w)
      }
    }
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const tile = x + y * w
        const between =
          x % 2 !== y % 2 &&
          (y % 2
            ? cells[tile - 1] + cells[tile + 1]
            : cells[tile - w] + cells[tile + w]) === '..'
        if (cells[tile] === '#' && between && random() < 0.2) cells[tile] = '.'
      }
    // The farthest tile from a random tile, then the farthest from that one.
    const far = from =>
      [...distances(cells, w, from)].reduce((a, b) => (b[1] > a[1] ? b : a))
    const tiles = cells.flatMap((cell, i) => (cell === '.' ? [i] : []))
    const [a] = far(tiles[pick(tiles.length)])
    const [b, apart] = far(a)
    if (!best || apart > best.apart)
      best = {
        w,
        cells: cells.join(''),
        starts: random() < 0.5 ? [a, b] : [b, a],
        apart
      }
    if (apart >= w + h) break
  }
  return best
}
