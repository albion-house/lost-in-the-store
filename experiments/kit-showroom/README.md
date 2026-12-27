# Kit showroom

A walkable furniture showroom assembled from two free model kits, to test whether kit furniture under good light is beautiful enough for Find the Baby. Split screen: Parent at 1.65 m on the left (W A S D), Baby at 0.35 m looking slightly up on the right (arrow keys). Keys 1 to 6 jump both players to a view of each room set, M shows the floor plan, O turns ambient occlusion off and on.

The store is called Hazelnook. It is our own: forest green, clay and oat, title-case signs on rounded boards, a pale dotted walkway with no arrows.

## Run it

```sh
cd experiments/kit-showroom
node tools/pack.mjs      # packs the models the layout uses into models/kit.pack
node tools/check.mjs     # walks the layout: route, starts, shortcuts
python3 -m http.server 8716 --bind 127.0.0.1
```

Open <http://127.0.0.1:8716/>. `#gallery-kenney-0` (pages 0 to 3) and `#gallery-kaykit-0` (0 and 1) show every model of a kit on a plain floor.

## Files

- [index.html](index.html): the page, the labels and the start card.
- [main.js](main.js): the engine. Loads the kits, repaints them, lights the scene, draws the two views.
- [showroom.js](showroom.js): the layout. Walls, doors, crawl holes, every piece of furniture, the route, the signs.
- [physics.js](physics.js): footprints and collision, free of three.js so the check can run in Node.
- [tools/measure.mjs](tools/measure.mjs): writes [models/manifest.json](models/manifest.json), each model's bounding box.
- [tools/pack.mjs](tools/pack.mjs): packs the used models into two files, so the artifact ships 25 files and not 130.
- [tools/check.mjs](tools/check.mjs): fails when furniture blocks the route, a start is inside something, the baby cannot get through a shortcut, or the parent can.
- [ASSETS.md](ASSETS.md): every imported file with its source, author and quoted license.

## The kits

| Kit | License at source | glTF | Models | Size | Verdict |
| --- | --- | --- | --- | --- | --- |
| Kenney Furniture Kit 2.0 | CC0, `License.txt` in the archive | 140 `.glb` | 140 | 2.1 MB | Used. Flat and hard-edged, but it has the range: kitchen, desks, bookcases, bunk bed, boxes. Its materials are named, so one table of colours repaints the whole kit. |
| KayKit Furniture Bits 1.0 | CC0, `LICENSE.txt` in the repository | 53 `.gltf` + `.bin`, one texture | 53 | 0.9 MB | Used. Rounder and friendlier: sofa, armchairs, beds, rugs, lamps, frames. Ships in baby blue and yellow, which we repaint. Small range. |
| Low Poly Home Set | Page says free, but "Redistribution or reselling of the pack itself is not allowed" | No, Blender and Unity only | 80+ | 22 MB | Not used. |

The two used kits sit together once both wear the same palette. KayKit leads the living rooms and bedrooms; Kenney leads the kitchens, office and warehouse. Up close the difference shows: KayKit's bevels beside Kenney's sharp boxes.

Scale: Kenney × 2.1 and KayKit × 0.72 bring both to real metres (a chair seat at 0.45 m, a double bed 2.2 m long).

## Baby-only ways through

`SHORTCUTS` in [showroom.js](showroom.js) lists nine, and the check walks each one as both players: five framed crawl holes in the partitions (one behind the sofa, two under tables), the gap behind the sofa, under the warehouse racks, under the dining table, through the play tunnel. A collider is a box with a height range; a player passes under any box whose underside is above their head (0.5 m for the baby).

## What UTGÅNG taught us

Played at <https://jacobegarcia.github.io/ikea-vr/> and read at [jacobegarcia/ikea-vr `ff1d817`](https://github.com/jacobegarcia/ikea-vr/tree/ff1d817aa3eaa46ed261e9e7c2eadb1eb7252ebc). The repository has no license, so nothing was copied. It is also a list of what our store must not do: it paints the retailer's name on the walls in the retailer's colours.

- One list of floor boxes serves collision, line of sight and steering. We use the same idea and add a height range to each box.
- All static geometry is merged into one mesh per material, about 14 draw calls. We do the same after placing the kits.
- It has no shadows and no interior walls: one 72 m hall. It reads as a warehouse, and nobody can hide. Partitions, shadows and warm pools of light are what make ours feel like rooms.
- Line of sight by sampling points along a segment against that box list is cheap. Worth having for "the parent can see the baby".
- A `?shot=` parameter that sets fixed camera poses for screenshots. Our 1 to 6 keys do that job.
- Its hanging signs have random rotation, so their arrows mislead. Ours carry no arrows.

## The floor plan lead

Page 3 of the plan shows one dashed route winding through every department, short labelled shortcuts between neighbouring departments, and the rack aisles last, before the exit. We kept those three ideas and nothing else.

## Look rules

No blue with yellow anywhere, no Scandinavian-sounding names, no all-caps one-word product names, no grey arrowed path, no blue box building, no striped staff shirts, and no describing this as a game about any real retailer. These come from the 2022 letter a retailer's lawyers sent to an indie game, as reported by the survey worker on issue #6.

## Weak spots

- The characters are capsules. The real parent and baby come from issues #11 and #12.
- Kenney's pieces are blocky next to KayKit's; the kitchen table and the bunk bed show it most.
- No price tags or small props on most surfaces, so some sets look bare from adult height.
- The frame-rate fallback for ambient occlusion is untested on a slow machine.
