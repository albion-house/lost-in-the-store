// Things in the showroom the baby can knock over. The Worker decides what
// broke; the TV only draws it. None of them stops anyone walking.
// at is [x, y, z] where the thing stands, in metres. near is the patch of
// floor [x0, z0, x1, z1] where a crawling baby bumps it or what it stands on.
export const breakables = [
  {
    id: 'plates',
    name: 'Stack of dinner plates',
    price: 96,
    at: [24.05, 0.86, 6.95],
    near: [23.7, 6.5, 25.5, 7.5]
  },
  {
    id: 'vase',
    name: 'Tall vase',
    price: 72,
    at: [4.6, 0.29, 6.5],
    near: [3.69, 5.85, 5.51, 7.15]
  },
  {
    id: 'lamp',
    name: 'Floor lamp',
    price: 129,
    at: [7.9, 0, 7.9],
    near: [7.5, 7.5, 8.3, 8.3]
  },
  {
    id: 'plant',
    name: 'Potted fig',
    price: 48,
    at: [12.3, 0, 3.4],
    near: [11.9, 3.0, 12.7, 3.8]
  },
  {
    id: 'blocks',
    name: 'Tower of blocks',
    price: 24,
    at: [26.2, 0, 13.4],
    near: [25.85, 13.05, 26.55, 13.75]
  }
]

// The ids of what a baby at x, z has just knocked over, given what already fell.
export const bumped = (x, z, broke) =>
  breakables
    .filter(
      ({ id, near: [x0, z0, x1, z1] }) =>
        !broke.includes(id) && x > x0 && x < x1 && z > z0 && z < z1
    )
    .map(({ id }) => id)

// Dollars for a list of ids.
export const bill = broke =>
  breakables.reduce((sum, b) => sum + (broke.includes(b.id) ? b.price : 0), 0)
