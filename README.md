# Find the Baby

Two people, one department store, one big hug. Open the private Site on a TV
browser. Scan its QR on two phones or open the same Site on each phone and
enter the six digits. All three browsers need access to the private Site.
Use **Join by code** or **Use as TV** if a browser guesses the wrong screen.

The first phone moves Parent on the left. The second moves Baby on the right.
Hold and drag the joystick, or use the arrow buttons or arrow keys, go around
the shelves and meet on one tile. All three screens say **Found each other!**
Press **Play again** on any screen for a new, bigger store. Both phones stay
paired and keep their roles. **Fullscreen** fills the TV.

Every screen shows the version, such as 0.2.0 · Replay, linked to the
[changelog](src/changelog.html) the Site serves at /changelog.
[version.js](src/version.js) names the release.

The browser reconnects automatically. **Reload**, or reloading the same URL,
keeps the room. The same phone browser remembers its seat unless someone takes
it after 12 seconds offline. Rooms last one hour from their last new round.
Creating a room clears expired rows.

## Local playtest

Use Node 24 or 26 with npm. Install Chromium once for the pinned Playwright.

```sh
npm ci
npx playwright install chromium
npm test
```

[play.test.mjs](test/play.test.mjs) opens the actual Worker in Miniflare with
local D1. Three isolated Chromium contexts use the player UI. One decodes the
rendered QR and the other enters the code. They check walls, the joystick's
hold, turn, release and blur, fullscreen, the Reload buttons and the version,
then walk to a reunion over real WebSockets and play two more rounds. A second
playtest starts from a table and room as 0.1.0 wrote them. Set PREVIEW=1 to
save the TV and a phone under ~/.cache/lost-in-the-store. No hosted access
needed.

[artifact.test.mjs](test/artifact.test.mjs) plays the Claude artifact build the
same way, as three tabs of one browser, against a stand-in for the artifact's
shared store and live events.

## One source, two hosts

The game runs as a private ChatGPT Site and as a private Claude artifact, from
the same client, map, art, styles and pages. [client.js](src/client.js) reaches
its host through five functions, and each build names the module that has them:

| | Site | Claude artifact |
| --- | --- | --- |
| Module | [platform/site.js](src/platform/site.js) | [platform/artifact.js](src/platform/artifact.js) |
| Build | [build.mjs](build.mjs) to dist/chatgpt | [build-artifact.mjs](build-artifact.mjs) to dist/claude |
| Room and seats | D1, through the Worker | the artifact's document store |
| Steps | WebSocket to the Worker | the artifact's live events, then the store |
| Who checks walls | the Worker, in one D1 write | each phone, against the room's stored map |
| Screen and room in the address | `?tv=123456`, `?join=123456` | `#tv-123456`, `#join-123456` |

An artifact page has no server and may not open a WebSocket or fetch another
host, so nobody is in charge of a room there. Each phone reports where it
stands, and every screen reads the same documents and events. Everyone who can
open the artifact is trusted. That suits one family and would not suit strangers.

The art is two functions, `draw` and `person`, in [art.js](src/art.js).
`RENDER=path/to/module.js node build-artifact.mjs` builds the artifact with
another module in their place.

## Claude artifact

[claude.json](claude.json) names the artifact, its files and the two
capabilities its page declares. It is private to its owner, so the TV and both
phones must be signed in to claude.ai as the owner, unless the owner shares it
from the page's Share menu. Open its link on the TV, then scan the QR or open
the same link on each phone and enter the six digits. Two more tabs of the
same browser also work as the two controllers.

To update it, an agent with the claude-artifacts tools runs `npm test`, then
publishes the four files of dist/claude to the artifact's slug with
`publish_files` in `replace` mode. The capabilities are declared once and
carry over. Never change who can see it.

## Build and sync

[build.mjs](build.mjs) bundles the client, QR encoder, styles and HTML into a
single ESM Worker with no external asset requests. Run `npm run build` to
produce site/dist/server/index.js, the matching dist/chatgpt copy and the
artifact's dist/claude.
[hosting.json](site/.openai/hosting.json) identifies the existing private Site
and its DB binding. [worker.js](src/worker.js) accepts WebSocketPair connections.
Only the Worker moves players. D1 checks walls and the win condition atomically.
[map.js](src/map.js) generates each round's store, which the room's row keeps.
The TV asks for snapshots over its socket every 150 ms, so clients may land on
different isolates. [sitesync.json](sitesync.json) declares no collections
because transient room state stays in D1.

For the owner of the existing, initially deployed Site, use a clean main checkout
and [sitesync 45f0c37](https://github.com/codekiln/sitesync/commit/45f0c373270b09bdbbf4e344d54e4ddcce82f77f)
for the CLI and ChatGPT adapter. Put both binaries on PATH.

```sh
cargo install --locked --git https://github.com/codekiln/sitesync --rev 45f0c373270b09bdbbf4e344d54e4ddcce82f77f sitesync sitesync-chatgpt
npm ci
npm test
./sync.sh check
./sync.sh setup 'Find the Baby'  # once, use the exact registered Site title
./sync.sh plan
```

[sync.sh](sync.sh) keeps the adapter configuration, build and plan outside git
under ~/.local/state/lost-in-the-store/sitesync by default. Exit 4 requests
a Sites work order in the owner's Codex session. Use the returned paths with
`sitesync order show ORDER`, perform only the listed authorized calls, pass each
JSON result on stdin to `sitesync result ORDER N`, then run
`sitesync resume ORDER --adapters FILE`. Repeat until complete. Review the
plan and verify the existing project and private audience. Only the owner
publishes with `./sync.sh apply` and completes its work orders the same way.
