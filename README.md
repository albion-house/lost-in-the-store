# Find the Baby

Two people, one department store, one big hug. Open the private Site on a TV
browser. Scan its QR on two phones or open the same Site on each phone and
enter the six digits. All three browsers need access to the private Site.
Use **Join by code** or **Use as TV** if a browser guesses the wrong screen.

The store is the Hazelnook showroom in 3D. The TV follows Parent on the
left and Baby on the right. Press **V** or the TV view button to switch to
first person and back. The TV remembers the choice for that room. A player
who stands still looks about, so the camera behind sees their face.
In a new showroom room, each phone chooses **Parent**, **Baby**, or
**Random · Coin toss**. If one phone picks a role, Random takes the other
role. After a hug, both phones can agree to **Keep roles**, **Swap roles**,
or choose **Random again**. Earlier rooms keep their original join and
replay controls. Each phone has two round sticks. The top one looks:
sideways turns, and up and down look up and down within limits, with up
looking up. The bottom one walks any way it is pushed, forward, back, sideways or
between, without turning; a harder push is faster. The cross of arrow buttons
beside it walks and sidesteps. At a desk, W A S D walk, the left and right
arrows turn, and R and F look up and down. Screens stay awake while in a room where the browser allows it. Baby fits through crawl holes, under tables and racks and
behind the sofa, where Parent cannot. Get within arm's reach, with no wall
between, and all three screens say **Found each other!** while the TV shows
one picture of Parent scooping Baby up, among floating hearts and falling
confetti. Press **Play again**
in an earlier room for new starting places with the same roles. **Fullscreen** fills the TV. **Classic store** on the TV opens the tile
store from 0.2.0 at /classic.

On a joined showroom phone, tap **Change room**, enter the other TV’s
six-digit code, and tap **Join room**. The phone stays connected to its
current room until the new room accepts it. **Cancel** returns to the game.

Every screen shows the version, such as 0.13.0 · Coin Toss, linked to the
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
rendered QR and the other enters the code. Both phones walk at once with the
joystick; a wall and the sofa stop Parent; Baby crawls through a hole that
stops Parent; they meet and all three screens celebrate; then they play two
more rounds. It also checks two real touches at once, looking without
moving, sidestepping without turning, a push at 30 degrees, the layout upright
and on its side at four phone sizes, the cross, the keys, blur, fullscreen,
Reload, the version, and that no request leaves the Site.
Other tests walk the route and take all nine baby-only shortcuts forward,
backward, sideways and on a diagonal through the Worker's movement code, check
that every direction is one speed, connect a page from before 0.7.0, keep
screens awake against a stand-in wake lock, move a room from 0.2.0 into the
showroom, and play the classic store. To place players the playtest writes the room's row in D1.
Set PREVIEW=1 to save the TV and a phone under ~/.cache/lost-in-the-store/third-person. No
hosted access needed.

## Secret scanning

[Secretlint](https://github.com/secretlint/secretlint) looks for credentials
such as API keys, tokens and private keys in three places.

- **Before a commit and a push.** [lefthook.yml](lefthook.yml) runs the
  maintainer's `mise run secrets:scan` task on the staged files, on the commit
  message, and on every tracked file before a push. Run `lefthook install`
  once per clone; worktrees share the clone's hooks. Where that task is not
  installed, the hooks skip the scan.
- **In CI.** [secret-scan.yml](.github/workflows/secret-scan.yml) runs
  `npm run scan:secrets` over every tracked file on each pull request and each
  push to main, with the rules in [.secretlintrc.json](.secretlintrc.json).
- **By hand.** `npm ci`, then `npm run scan:secrets`.

When a finding is a made-up value, such as a test fixture, list its file in
[.secretlintignore](.secretlintignore) with the reason. A real secret is
rotated where it was made; removing it in a later commit leaves it in history.

## Build and sync

[build.mjs](build.mjs) bundles everything into a single ESM Worker with no
external requests: the client, QR encoder, styles and HTML, the TV's 3D
scene with three.js, the 81 furniture models the layout uses as one pack, and
the 0.2.0 tile store. Run `npm run build` to produce
site/dist/server/index.js and the matching dist/chatgpt copy.
[hosting.json](site/.openai/hosting.json) identifies the existing private Site
and its DB binding. [worker.js](src/worker.js) accepts WebSocketPair connections.

Only the Worker moves players. A phone sends the push it holds: turn,
forward, strafe and lift (look up or down), each from -1 to 1, as
`m turn forward strafe lift`. A page from before 0.7.0 sends no strafe, one
from before 0.8.0 no lift, and both still play; today's page sends an older
Worker only what it takes. The Worker keeps each player's gaze, from -1 (as
far down as they may look) to 1, and the TV only tips its cameras by it: the
camera behind a player stays where it stood. The Worker sets the speeds: 1.6
radians a second of turning at most, a gaze that goes bottom to top in about
a second, and one walking speed in every direction,
so a diagonal is no faster. The room's row in D1 keeps where each player
stood and that push. For every message the Worker works out where both stand
now with [sim.js](src/showroom/sim.js), against the collision boxes the build
takes from the layout, and decides the reunion. A phone that goes quiet stops
after 0.6 seconds. A moving phone writes about four times a second and a
still one once every 1.5 seconds; the TV's snapshots every 150 ms only read.
The TV runs the same movement code between snapshots, to draw smoothly; what
it works out is never sent back.

A release that moves furniture changes the collision boxes under rooms still
in play. Each room's row names the boxes it was last checked against. When a
room speaks to a Worker built with other boxes,
[rescue.js](src/showroom/rescue.js) checks both players once: a player
inside a box, or in a gap no push gets them out of, is set down on the nearest
open floor in the same room that Parent can walk to, out of the other
player's reach. A player who stands clear of every box and can move is never
moved, and neither is a finished round. A player inside a box is moved even
where a push would have popped them out of it, because the side they come
out on may be one they cannot leave. A Baby in the air keeps its ride and
comes down at the new place. [rescue.test.mjs](test/rescue.test.mjs) checks it against the
actual Worker without a browser.

The layout, the collision rules, the models and three.js live in
[experiments/kit-showroom](experiments/kit-showroom), whose
[ASSETS.md](experiments/kit-showroom/ASSETS.md) gives each file's source and
license. [kit.js](src/showroom/kit.js) is the only file that reaches into it.
[people.js](src/showroom/people.js) hands the scene Parent and Baby: the rigs in
[parent.js](src/showroom/parent.js) and [baby.js](src/showroom/baby.js), built
in code with no model files. They animate; the scene places them.
[breakables.js](src/showroom/breakables.js) lists what the baby can knock over,
with prices; the toy tower of blocks is free. They have no collision boxes: nobody is stopped by one, standing
or fallen. The Worker records a fall as a player's own phone reports each
stretch of moving, and sends every screen the list and the bill.
[props.js](src/showroom/props.js) draws the tumbles.
[party.js](src/showroom/party.js) draws the hug's hearts and confetti.
[traps.js](src/showroom/traps.js) lists the springy furniture: a recliner in
the living rooms and a pouf in the kids' rooms. When the baby's phone reports
a crawl onto one, the Worker picks the first listed landing where a grown-up
could stand, puts the baby there at once, and records when the ride began. For
4.4 seconds the baby's phone moves nothing, and for the first 2 nobody can be
found. Every screen hears the ride; [springs.js](src/showroom/springs.js)
draws the piece and the arc. A piece fires again after 6 seconds, and stays
drawn sprung until Play again. Like the breakables, the pieces have no
collision boxes.

Parent knocks breakables over too, from 0.15 m outside a thing's patch, or 0.4 m
for the plates, whose chairs keep a grown-up off. The Worker records who caused
each fall. The TV floats the name and price in that player's half where it
fell and turns their view toward it for a moment; their phone says it as well.
[sound.js](src/sound.js) makes one short sound for a fall with Web Audio and no
files. A page that has not been tapped yet stays silent. Other sound waits for
its own design.
[sitesync.json](sitesync.json) declares no collections because transient room
state stays in D1.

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
