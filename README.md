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

[build.mjs](build.mjs) bundles the client, QR encoder, styles and HTML into a
single ESM Worker with no external asset requests. Run `npm run build` to
produce site/dist/server/index.js and the matching dist/chatgpt copy.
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
