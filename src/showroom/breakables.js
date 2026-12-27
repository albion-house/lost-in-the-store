// Things in the showroom the baby, or a careless parent, can knock over. The Worker decides what
// broke; the TV only draws it. None of them stops anyone walking.
// at is [x, y, z] where the thing stands, in metres. near is the patch of
// floor [x0, z0, x1, z1] where a crawling baby bumps it or what it stands on.
export const breakables = [
  {
    id: 'plates',
    name: 'Stack of dinner plates',
    price: 96,
    at: [24.05, 0.86, 6.95],
    near: [23.7, 6.5, 25.5, 7.5],
    // The dining chairs keep a grown-up this far off: bumping one does it.
    far: 0.4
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
    // A toy is for knocking down: it costs nothing.
    price: 0,
    at: [26.2, 0, 13.4],
    near: [25.85, 13.05, 26.55, 13.75]
  }
]

// The ids of what someone at x, z has just knocked over, given what already
// fell. A baby is inside the patch. A grown-up is wider and cannot get under
// a table, so they knock a thing over from this much farther out: brushing
// past it, or bumping what it stands on.
export const clumsy = 0.15
export const bumped = (x, z, broke, wide = 0) =>
  breakables
    .filter(
      ({ id, far = 0, near: [x0, z0, x1, z1] }) => {
        const out = wide && Math.max(wide, far)
        return !broke.includes(id) && x > x0 - out && x < x1 + out && z > z0 - out && z < z1 + out
      }
    )
    .map(({ id }) => id)

// What to call a fall: the thing and what it costs, or that it is free.
export const tag = ({ name, price }) => (price ? `${name} +$${price}` : `${name} · no charge`)

// Dollars for a list of ids.
export const bill = broke =>
  breakables.reduce((sum, b) => sum + (broke.includes(b.id) ? b.price : 0), 0)
