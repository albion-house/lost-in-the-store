# Imported assets

Every binary under `site/models`, `site/tex` and `site/env` comes from one of the two sources below. `scripts/fetch-assets.mjs` downloads each original, checks Poly Haven files against the md5 the Poly Haven API reports, and writes the smaller copy listed here: models packed into one GLB with WebP textures at the size `assets.manifest.json` names and meshes simplified to at most 0.15% error, surface textures re-encoded as 1024 px WebP. The HDRI is the unchanged 1k file.

## Poly Haven

License page, <https://polyhaven.com/license>, read 2026-12-26:

> Our assets are all licensed as CC0, which is effectively Public Domain even in jurisdictions that do not support the Public Domain.

### Models

| File | Source | Author | License | Size |
| --- | --- | --- | --- | --- |
| `site/models/sofa_02.glb` | [Sofa 02](https://polyhaven.com/a/sofa_02) | Kirill Sannikov | CC0 1.0 | 178 KB |
| `site/models/mid_century_lounge_chair.glb` | [Mid Century Lounge Chair](https://polyhaven.com/a/mid_century_lounge_chair) | Kuutti Siitonen | CC0 1.0 | 301 KB |
| `site/models/modern_arm_chair_01.glb` | [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01) | Vibrant Nordic | CC0 1.0 | 327 KB |
| `site/models/steel_frame_shelves_03.glb` | [Steel Frame Shelves 03](https://polyhaven.com/a/steel_frame_shelves_03) | Ulan Cabanilla | CC0 1.0 | 420 KB |
| `site/models/round_wooden_table_01.glb` | [Round Wooden Table 01](https://polyhaven.com/a/round_wooden_table_01) | Ulan Cabanilla | CC0 1.0 | 197 KB |
| `site/models/modern_wooden_cabinet.glb` | [Modern Wooden Cabinet](https://polyhaven.com/a/modern_wooden_cabinet) | Patrik Pangerl | CC0 1.0 | 704 KB |
| `site/models/drawer_cabinet.glb` | [Drawer Cabinet](https://polyhaven.com/a/drawer_cabinet) | Ulan Cabanilla | CC0 1.0 | 396 KB |
| `site/models/pachira_aquatica_01.glb` | [Pachira Aquatica 01](https://polyhaven.com/a/pachira_aquatica_01) | Rob Tuytel, Rico Cilliers | CC0 1.0 | 1052 KB |
| `site/models/ArmChair_01.glb` | [Arm Chair 01](https://polyhaven.com/a/ArmChair_01) | Kirill Sannikov | CC0 1.0 | 175 KB |
| `site/models/GreenChair_01.glb` | [Green Chair 01](https://polyhaven.com/a/GreenChair_01) | Kirill Sannikov | CC0 1.0 | 132 KB |
| `site/models/Ottoman_01.glb` | [Ottoman 01](https://polyhaven.com/a/Ottoman_01) | Caspian Fortune | CC0 1.0 | 112 KB |
| `site/models/modern_coffee_table_02.glb` | [Modern Coffee Table 02](https://polyhaven.com/a/modern_coffee_table_02) | Amin | CC0 1.0 | 610 KB |
| `site/models/coffee_table_round_01.glb` | [Coffee Table Round 01](https://polyhaven.com/a/coffee_table_round_01) | Ulan Cabanilla | CC0 1.0 | 98 KB |
| `site/models/side_table_01.glb` | [Side Table 01](https://polyhaven.com/a/side_table_01) | James Ray Cock | CC0 1.0 | 94 KB |
| `site/models/side_table_tall_01.glb` | [Side Table Tall 01](https://polyhaven.com/a/side_table_tall_01) | James Ray Cock | CC0 1.0 | 103 KB |
| `site/models/dining_chair_02.glb` | [Dining Chair 02](https://polyhaven.com/a/dining_chair_02) | James Ray Cock | CC0 1.0 | 211 KB |
| `site/models/wooden_display_shelves_01.glb` | [Wooden Display Shelves 01](https://polyhaven.com/a/wooden_display_shelves_01) | James Ray Cock | CC0 1.0 | 89 KB |
| `site/models/potted_plant_01.glb` | [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers | CC0 1.0 | 1907 KB |
| `site/models/potted_plant_02.glb` | [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers | CC0 1.0 | 1064 KB |
| `site/models/calathea_orbifolia_01.glb` | [Calathea Orbifolia 01](https://polyhaven.com/a/calathea_orbifolia_01) | Rob Tuytel, Rico Cilliers | CC0 1.0 | 193 KB |
| `site/models/anthurium_botany_01.glb` | [Anthurium Botany 01](https://polyhaven.com/a/anthurium_botany_01) | Rob Tuytel, Rico Cilliers | CC0 1.0 | 562 KB |
| `site/models/throw_pillows_01.glb` | [Throw Pillows 01](https://polyhaven.com/a/throw_pillows_01) | Serhii Khromov | CC0 1.0 | 257 KB |
| `site/models/hanging_picture_frame_01.glb` | [Hanging Picture Frame 01](https://polyhaven.com/a/hanging_picture_frame_01) | James Ray Cock | CC0 1.0 | 58 KB |
| `site/models/hanging_picture_frame_02.glb` | [Hanging Picture Frame 02](https://polyhaven.com/a/hanging_picture_frame_02) | James Ray Cock | CC0 1.0 | 99 KB |
| `site/models/fancy_picture_frame_01.glb` | [Fancy Picture Frame 01](https://polyhaven.com/a/fancy_picture_frame_01) | Rob Tuytel, Rico Cilliers | CC0 1.0 | 101 KB |
| `site/models/modern_ceiling_lamp_01.glb` | [Modern Ceiling Lamp 01](https://polyhaven.com/a/modern_ceiling_lamp_01) | James Ray Cock | CC0 1.0 | 120 KB |
| `site/models/hanging_industrial_lamp.glb` | [Hanging Industrial Lamp](https://polyhaven.com/a/hanging_industrial_lamp) | Kuutti Siitonen | CC0 1.0 | 246 KB |
| `site/models/ceiling_fan.glb` | [Ceiling Fan](https://polyhaven.com/a/ceiling_fan) | Ulan Cabanilla | CC0 1.0 | 209 KB |
| `site/models/painted_wooden_cabinet.glb` | [Painted Wooden Cabinet](https://polyhaven.com/a/painted_wooden_cabinet) | Kirill Sannikov | CC0 1.0 | 111 KB |
| `site/models/book_encyclopedia_set_01.glb` | [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm | CC0 1.0 | 1311 KB |
| `site/models/wicker_basket_01.glb` | [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | CC0 1.0 | 452 KB |
| `site/models/wicker_basket_02.glb` | [Wicker Basket 02](https://polyhaven.com/a/wicker_basket_02) | Kuutti Siitonen | CC0 1.0 | 337 KB |
| `site/models/tea_set_01.glb` | [Tea Set 01](https://polyhaven.com/a/tea_set_01) | James Ray Cock, Rico Cilliers, Jurita Burger | CC0 1.0 | 341 KB |
| `site/models/desk_lamp_arm_01.glb` | [Desk Lamp Arm 01](https://polyhaven.com/a/desk_lamp_arm_01) | Yann Kervran, Kuutti Siitonen | CC0 1.0 | 354 KB |
| `site/models/marble_bust_01.glb` | [Marble Bust 01](https://polyhaven.com/a/marble_bust_01) | Rico Cilliers | CC0 1.0 | 210 KB |
| `site/models/rubber_duck_toy.glb` | [Rubber Duck Toy](https://polyhaven.com/a/rubber_duck_toy) | Plat251 | CC0 1.0 | 73 KB |
| `site/models/wall_clock.glb` | [Wall Clock](https://polyhaven.com/a/wall_clock) | PierreB3D | CC0 1.0 | 108 KB |
| `site/models/ceramic_vase_01.glb` | [Ceramic Vase 01](https://polyhaven.com/a/ceramic_vase_01) | James Ray Cock | CC0 1.0 | 99 KB |
| `site/models/ceramic_vase_02.glb` | [Ceramic Vase 02](https://polyhaven.com/a/ceramic_vase_02) | James Ray Cock | CC0 1.0 | 127 KB |
| `site/models/ceramic_vase_03.glb` | [Ceramic Vase 03](https://polyhaven.com/a/ceramic_vase_03) | James Ray Cock | CC0 1.0 | 108 KB |
| `site/models/ceramic_vase_04.glb` | [Ceramic Vase 04](https://polyhaven.com/a/ceramic_vase_04) | James Ray Cock | CC0 1.0 | 102 KB |
| `site/models/potted_plant_04.glb` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | CC0 1.0 | 179 KB |
| `site/models/wooden_bowl_01.glb` | [Wooden Bowl 01](https://polyhaven.com/a/wooden_bowl_01) | Oliver Harries | CC0 1.0 | 113 KB |
| `site/models/brass_vase_03.glb` | [Brass Vase 03](https://polyhaven.com/a/brass_vase_03) | Rico Cilliers | CC0 1.0 | 59 KB |
| `site/models/planter_pot_clay.glb` | [Planter Pot Clay](https://polyhaven.com/a/planter_pot_clay) | Amal Kumar | CC0 1.0 | 53 KB |
| `site/models/standing_picture_frame_01.glb` | [Standing Picture Frame 01](https://polyhaven.com/a/standing_picture_frame_01) | James Ray Cock | CC0 1.0 | 34 KB |
| `site/models/standing_picture_frame_02.glb` | [Standing Picture Frame 02](https://polyhaven.com/a/standing_picture_frame_02) | James Ray Cock | CC0 1.0 | 51 KB |
| `site/models/carved_wooden_elephant.glb` | [Carved Wooden Elephant](https://polyhaven.com/a/carved_wooden_elephant) | Greg Zaal | CC0 1.0 | 72 KB |

### Surface textures

| File | Source | Author | License | Size |
| --- | --- | --- | --- | --- |
| `site/tex/laminate_floor_02_diff.webp`, `site/tex/laminate_floor_02_nor.webp`, `site/tex/laminate_floor_02_arm.webp` | [Laminate Floor 02](https://polyhaven.com/a/laminate_floor_02) | Dario Barresi, Charlotte Baglioni | CC0 1.0 | 142 KB, 30 KB, 44 KB |
| `site/tex/herringbone_parquet_diff.webp`, `site/tex/herringbone_parquet_nor.webp`, `site/tex/herringbone_parquet_arm.webp` | [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden, Sergej Majboroda | CC0 1.0 | 162 KB, 9 KB, 21 KB |
| `site/tex/oak_veneer_01_diff.webp`, `site/tex/oak_veneer_01_arm.webp` | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | Jenelle van Heerden | CC0 1.0 | 92 KB, 208 KB |
| `site/tex/white_plaster_02_nor.webp` | [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Rob Tuytel | CC0 1.0 | 122 KB |
| `site/tex/wool_boucle_diff.webp`, `site/tex/wool_boucle_nor.webp` | [Wool Boucle](https://polyhaven.com/a/wool_boucle) | colormass, Rico Cilliers | CC0 1.0 | 289 KB, 232 KB |
| `site/tex/fabric_pattern_07_diff.webp`, `site/tex/fabric_pattern_07_nor.webp` | [Fabric Pattern 07](https://polyhaven.com/a/fabric_pattern_07) | Rob Tuytel | CC0 1.0 | 346 KB, 222 KB |

### Environment light

| File | Source | Author | License | Size |
| --- | --- | --- | --- | --- |
| `site/env/photo_studio_loft_hall_1k.hdr` | [Photo Studio Loft Hall](https://polyhaven.com/a/photo_studio_loft_hall) | Sergej Majboroda | CC0 1.0 | 1602 KB |

## Khronos glTF Sample Assets

From <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2>.

| File | Source | Author | License | Size |
| --- | --- | --- | --- | --- |
| `site/models/GlamVelvetSofa.glb` | [GlamVelvetSofa](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/GlamVelvetSofa) | Eric Chadwick, Wayfair | CC BY 4.0 | 419 KB |
| `site/models/SheenChair.glb` | [SheenChair](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/6927e3f720516e33929f0361d564a2c075f4b3d2/Models/SheenChair) | Eric Chadwick, Wayfair | CC0 1.0 | 769 KB |

GlamVelvetSofa's README says:

> © 2021, Wayfair, LLC. Creative Commons Attribution 4.0 International

This credit must stay with any copy of the sofa. The copy here is changed from the original: textures resized to 1024 px WebP and the mesh simplified.

SheenChair's README says:

> © 2020, Wayfair, LLC. Creative Commons Zero v1.0 Universal

## Code loaded at run time

| What | Source | License |
| --- | --- | --- |
| three.js 0.170.0, core and add-ons | <https://cdn.jsdelivr.net/npm/three@0.170.0/> | MIT, "Copyright © 2010-2024 three.js authors" |

## Made in this repository

`site/parent.js` is a copy of the animated parent from the parent-animation experiment (branch `ghi-12-parent-animation`, [pull request 20](https://github.com/albion-house/lost-in-the-store/pull/20)). The balloons, the neon sign, the planter ring, walls, floor slabs and rugs are built in `site/store.js`.
