# Static designer floor plan

This is an opt-in, **developer-only offline diagnostic** for showroom geometry (issue #38). It is not part of the game, and does not show or record live players, room codes, trails, timing, or telemetry. Nothing is added to the Worker, controller, TV or build. The CLI writes only to the output directory you name.

From a checkout with the existing model assets available and Node 24 or 26:

```sh
node --test test/designer-floor-plan.test.mjs
node tools/designer-floor-plan.mjs --out /tmp/hazelnook-designer
```

Open `/tmp/hazelnook-designer/designer-floor-plan.html` in a browser. There is no server, network request or account. The HTML is self-contained and can be copied between designers. Add an optional descriptive snapshot label with `--label 'PR #54 <commit>'`; the label is not baked into the tool. The second output, `diagnostic-summary.json`, gives counts and both the source and audit fingerprints in machine-readable form.

Use the checkboxes to show/hide each reachability class, collider layer, practical catch stance overlay, planned route, fixed spawn pair, room label and the numbered baby shortcut metadata. Hover or tap on the plan for the nearest sample's coordinate and classification. A touch annotation stays visible after you lift your finger. Room totals and the shortcut index are also displayed as text. Purple routes are intended shortcuts, not an assurance of successful traversal; the existing game's route tests verify movement separately.

## What the map means

- Blue: the parent and baby can both reach the sampled point.
- Green: baby-only space with a normal-range catch but no reachable extended-range witness.
- Amber: **extended required** — no certified normal catch, but an actual clear extended catch.
- Orange: **extended available** — normal and extended catches both have witnesses, generally because normal stance is too cramped for practical thumb control. If the checkout has no extended catch mechanic, amber and orange stay empty.
- Pink: baby-reachable but no certified catch position at either range.
- Dark: neither player can reach the sample. Parent-only space has its own layer too.

The practical overlay is optional: mint dots indicate a broad practical normal stance, white hatch marks cramped stance. It uses the actual simulation's exported practical distance and sample-area criterion (when present), with the same 2.5 cm lattice and collision line. This reproduces local free parent footprints instead of claiming each footprint is flood-reachable; the actual extended catch witness is separately required to be reachable. Older checkouts without the practical exports have no stance overlay.

The tool imports the repository's existing `layout()` in `src/showroom/layout.js`, the shared geometry/body metadata in `src/showroom/kit.js`, and the actual `reunited()`/range exports from `src/showroom/sim.js`. It does not copy any furniture geometry. `layout()` is also used by the normal build, including model asset packaging, so the model files must be present; missing assets are an explicit error rather than a silently incomplete map. Run the normal checkout setup first if they are missing.

The static map uses a 2.5 cm, four-connected flood from the union of the fixed starts for each character. Each exact start must be collision-free before it can seed a rounded lattice sample, which must also be free. For each baby-only point it searches parent-reachable points for clear normal and extended catch positions, plus a continuous resolved-footprint witness connected to adjacent reachable floor by a short collision-checked walk. The fingerprint hashes generated collision boxes, fixed design metadata, body/range settings, and the actual simulation, geometry, kit, physics and layout sources. A separate audit fingerprint hashes the two diagnostic source files, so a change in audit logic or report schema is identifiable even with identical game geometry. Changed geometry, rooms, start positions, catch thresholds or shortcut metadata are read automatically from the new checkout. Regenerate the report whenever those change; no release number or expected result is hardcoded.

Counts are sampled positions, not a continuous proof or a live-game prediction. Near a boundary, sampling and narrow passages may differ from actual continuous motion. Colliders are box footprints, not art meshes; the image says nothing about camera sightlines. A normal witness no longer implies extension is unavailable; the two cases are distinct. The map uses actual body height thresholds to distinguish low collision from overhead collision. A fingerprint and sample spacing accompany all results.

## Strict check for level-design regressions

```sh
node tools/designer-floor-plan.mjs --out /tmp/hazelnook-designer --strict
```

The files are still generated, so an impossible pink sample is inspectable; the process exits with status 1 if any baby-only sample has no certified catch. Run this explicitly rather than during every game build. The fine audit may take tens of seconds. Synthetic tests are fast and cover both-player, normal, extended required, extended available and unreachable classes (where supported by the current sim), bad exact and rounded starts, required layers, label escaping, touch annotations, self-contained HTML, and strict failure output/exit status. They do not depend on packing models.

This is a static diagnostic; a future opt-in live designer view (paths, positions, timing and distance in a private test room) would be a separate scope and implementation.

