export const aisles = [
  '#############',
  '#...#...#...#',
  '#.#.#.#.#.#.#',
  '#.#...#...#.#',
  '#.###...###.#',
  '#.#...#...#.#',
  '#.#.#.#.#.#.#',
  '#...#...#...#',
  '#############'
]
export const width = aisles[0].length
export const steps = { up: -width, down: width, left: -1, right: 1 }
export const starts = [width + 1, width * 7 + 11]
