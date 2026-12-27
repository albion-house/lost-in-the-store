# Showroom walk

A look test for Find the Baby's store: one TV-shaped page, split down the middle. The left half is the parent's view from 165 cm; the right half is the baby's view from 35 cm, tilted up. Both walk the same furniture showroom. It has no phones, no network play and no game rules.

## Run it

```sh
cd poc
npm start
```

Open <http://127.0.0.1:4173/>. The server listens on the loopback address only. The page loads three.js 0.170.0 from jsDelivr, so the first load needs the internet.

- Parent: W and S walk, A and D turn.
- Baby: up and down arrows crawl, left and right turn.
- Leave the keys alone for five seconds and both stroll a loop on their own.

## What is in it

- A 28 m by 17 m hall with an oak plank floor, five tall west windows with late sun and dust in the light, and oak ceiling beams.
- Three painted room sets on the north wall: a sage living room, a clay sitting room and an ink-blue dining room.
- A planter island under a round skylight in the middle, with balloons tied to it.
- Two furniture islands beside the planter, three rows of stocked steel shelves with carpet runners, and a lounge under a neon sign on the oak east wall.
- Things that move: ceiling fans, balloons, the trees, the wall clock's hands, the sign's flicker, dust.
- The parent is the animated character from the parent-animation experiment ([pull request 20](https://github.com/albion-house/lost-in-the-store/pull/20)); the baby is a stand-in holding a balloon until the baby-animation experiment's character is ready.

Light and rendering: an HDRI lights the scene, the sun and the skylight cast soft shadows, and each half has its own chain of ambient occlusion, bloom, a warm grade with a vignette, ACES tone mapping and SMAA.

## Files

| Path | What it is |
| --- | --- |
| [site/index.html](site/index.html) | The page, its captions, the loading status and the error box. |
| [site/main.js](site/main.js) | Renderer, the two cameras, keys, the idle stroll, the split-screen post-processing. |
| [site/store.js](site/store.js) | The showroom: walls, light, furniture placement, shelf stocking, moving things. |
| [site/parent.js](site/parent.js) | A copy of the parent character from the parent-animation experiment. |
| `site/models`, `site/tex`, `site/env` | Imported models, textures and the HDRI, 19 MB. [ASSETS.md](ASSETS.md) lists each with its source, author and license. |
| [assets.manifest.json](assets.manifest.json) | Which assets to fetch and at what texture size. |
| [scripts/fetch-assets.mjs](scripts/fetch-assets.mjs) | Downloads the originals into `.raw/` (ignored) and writes the smaller copies. `npm install && npm run fetch`. |
| [scripts/assets-md.mjs](scripts/assets-md.mjs) | Rewrites ASSETS.md from the manifest. |
| [scripts/serve.mjs](scripts/serve.mjs) | The local server. It sends the request limits a Claude artifact page runs under, so a blocked request shows up locally. |
| [scripts/shots.mjs](scripts/shots.mjs) | Screenshots with the repository's pinned Playwright Chromium, saved under `~/.cache/lost-in-the-store/poc/`. Run `npm ci` in the repository root first, start the server, then `npm run shots`. |

## As a Claude artifact

The same `site` folder is the private artifact <https://claude.ai/artifact/GXsfXrz1QRUXdAZgrLTTBH>, published as files. Two things matter there:

- Keep the page light. A first version with 61 models and 1k textures (50 MB) showed only a grey frame in Chrome; at 19 MB it renders.
- The model loader is made to read embedded textures through `<img>`, which the frame allows under any `connect-src` rule.

## What still looks weak

- The baby is a capsule with a balloon.
- Light does not bounce: there is no baked or real-time global illumination, so corners far from a lamp are lit only by the HDRI and ambient occlusion.
- The floor shows no reflections of the furniture.
- Poly Haven's furniture leans vintage, so a few pieces (the clay room's armchairs) are fussier than the rest.
- There is no escalator; no well-made, freely licensed one was found.
