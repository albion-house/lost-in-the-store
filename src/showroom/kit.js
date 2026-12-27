// The showroom's layout and collision rules. They live with the kit showroom
// experiment, which owns the models and checks the layout; the game reaches
// them only through this file.
export {
  buildShowroom,
  roomAt,
  ROUTE,
  SHORTCUTS,
  STARTS,
  STORE
} from '../../experiments/kit-showroom/showroom.js'
export {
  blocked,
  footprint,
  placementCollider,
  resolve,
  BABY,
  PARENT
} from '../../experiments/kit-showroom/physics.js'
