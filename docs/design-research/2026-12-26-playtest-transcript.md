# December 26, 2026 physical playtest

**Edited thematic playtest record.** Quotation marks preserve the supplied excerpts. The surrounding text summarizes observations, design proposals, and decisions by topic. [#44 Preserve the Dec 26 physical playtest design transcript](https://github.com/albion-house/lost-in-the-store/issues/44) tracks this record and its feature links.

## Round and phone controls

**Observed.** The live 0.4.0 · Characters build ran on two physical phones and a TV. The parent chased the fleeing baby for about five minutes. Feedback included "the controls are still not fun" and "It's very spinny." A phone locked during play.

**Requested.** Use "the top thumb for the camera and the bottom thumb for the direction" so the player can "strafe with the bottom thumb". The two sticks should respond independently and simultaneously. The top stick turns the camera and the bottom stick moves forward, back, and sideways relative to the view. Keep a proper cross-shaped D-pad as a movement fallback. Keep the phone awake through the victory screen and replay. [#37 Dual-stick phone controls](https://github.com/albion-house/lost-in-the-store/issues/37) tracks the controller changes.

## Baby-only routes and the teepee

**Observed.** The "little baby holes ... in the walls that the parent can't pass through" were an unexpectedly fun part of the chase. The baby also hid inside a little teepee that the parent could not enter.

**Decision.** Preserve asymmetric routes and special baby passages. Investigate whether the teepee is an intended refuge, a collision bug, or a hiding place that accidentally makes the baby permanently safe. A refuge should leave a way for the round to end. **Proposed.** Where furniture allows it, try a parent crawl-under-chair animation and movement option while keeping the special baby passages. [#40 Baby refuges, the teepee, and a parent crouch](https://github.com/albion-house/lost-in-the-store/issues/40) tracks the investigation.

## Third-person camera and reunion

**Participant feedback.** "I want to see the parent worriedly kind of going around". The first-person view made it harder to connect emotionally with the characters. A follow camera lets both players see the worried adult and the mischievous baby. GoldenEye came up for the rivalry of sharing a split-screen TV. Untitled Goose Game came up for its painterly, playful take on ordinary life. Use the references for feel and staging, with nonviolent play and original art and music.

**Decision.** Prioritize third-person split screen after the physical playtest, with first person available as an option. [#39 Third-person follow camera with a first-person toggle](https://github.com/albion-house/lost-in-the-store/issues/39) tracks that change.

**Proposed reunion.** When the parent finds the baby, switch to a single shared shot. The parent scoops up and hugs the baby as the camera makes a joyful 360-degree spin. Add original kawaii hearts, drawing on the playful timing of Japanese and Korean animation. [#33 Reunion picture](https://github.com/albion-house/lost-in-the-store/issues/33) tracks the shared hug. [#39 Third-person follow camera](https://github.com/albion-house/lost-in-the-store/issues/39) also records the proposed reunion effects.

## Designer overhead view

**Requested.** Give level designers an opt-in overhead debug view for a test room. Show each player's tracks, travel distance, and elapsed round time. Use the floor plan, paths, and collision geometry to inspect which routes each character can take, including baby-only passages. The roughly five-minute chase is a baseline for tuning a level. Exact distance or a subtle proximity cue is a gameplay tuning candidate. Keep the designer view out of normal play, where an always-visible minimap would flatten the pursuit. [#38 Opt-in designer floor plan and route diagnostics](https://github.com/albion-house/lost-in-the-store/issues/38) tracks the tool.

## Furniture triggers and damage

**Proposed.** The first interactive feature after controls and camera should be small, readable furniture triggers. One example was "little triggers. Like if you hit the lazy boys and it flings out and then the baby could like fly across the room and giggle". Give the springy chair visible anticipation and a harmless payoff. Some interactions can earn a laugh without breaking anything.

Displaced and broken props can leave a trail for the parent. Try cascading plates, distinct and plausible prices, high-value areas, a running bill, and a visible budget. [#35 Slapstick breakables and running bill](https://github.com/albion-house/lost-in-the-store/issues/35) tracks the first breakables. [#41 Interactive furniture, cascades, and trail of evidence](https://github.com/albion-house/lost-in-the-store/issues/41) tracks the triggers and expanded interactions.

## Other people and a puppy

**Proposed.** Make the store feel occupied by adding "not just the manager, but other family members and like a little dog ... a grandmother that might say, oh, look at you and picks the baby up". A friendly child could want to play, a puppy could lick the baby's cheek, and a grandmother could gently pick the baby up. These encounters could briefly get in the way without unfairly blocking routes or hiding the baby. [#42 Other families, kids, and a puppy](https://github.com/albion-house/lost-in-the-store/issues/42) tracks the characters and encounters.

## Temporary size power-up

**Proposed.** An original magical pickup could shrink the baby to about a quarter size for 15–60 seconds. Show visible clues and a timer, scale collision to match, and return the baby safely to normal size without trapping them in furniture or walls. **Assistant suggestion.** Start testing at 15 seconds. Distinct larger-size buffs could be explored later. [#43 Temporary baby shrink power-up](https://github.com/albion-house/lost-in-the-store/issues/43) tracks the prototype idea.

## Fun points, budget, and store patience

**Proposed.** "the baby's job should be to maximize their fun points". Harmless play can count. Damage can slow the parent by creating a choice between continuing the chase, going to the manager to pay or smooth things over with apologetic hand gestures, tidying or putting items back, and patching over a minor mess. The in-game budget is limited and visible. The baby can keep escaping while the parent deals with the manager.

A store tolerance or reputation system could escalate warnings until cartoon security escorts the family out. The baby might hide from security during this sequence. Keep it nonviolent. Scoring, costs, thresholds, and consequences are candidates to test. [#45 Baby fun points and store patience](https://github.com/albion-house/lost-in-the-store/issues/45) tracks the objective and consequence loop.

## Shared overhead replay

**Proposed.** After the cinematic hug, show an optional overhead replay on the TV with different track colors for the parent and baby. A scrub bar on a phone controls TV playback. Both players can see where they went, near misses, and damage, then laugh about the round together. Keep the recording bounded and ephemeral within the room, reveal it only after the round to preserve the live chase, and provide a skip to play again. [#46 Skippable shared overhead replay](https://github.com/albion-house/lost-in-the-store/issues/46) tracks the player feature. [#38 Opt-in designer floor plan and route diagnostics](https://github.com/albion-house/lost-in-the-store/issues/38) covers related level-design tooling.

## Release order and future levels

**Decision.** Put controls and third-person camera in the next playable release. Follow with fun little furniture triggers, then explore NPCs, scoring, power-ups, and replay. The requested workflow is for Fable workers to tackle issues one at a time. Give each release a short name and link the shipped features from the version's changelog.

The IKEA-inspired Hazelnook showroom is the current level. A mall is a possible second level later, with a possible bridge from the showroom. Keep the next release in Hazelnook. [#26 Illustrative look, raised camera, and mall-inspired levels](https://github.com/albion-house/lost-in-the-store/issues/26) tracks the longer-term design.

- Use circulation and floor layouts as references. [Mall of America official four-floor maps](https://www.mallofamerica.com/sites/default/files/2026-03/MOA_SensoryGuide2026.pdf#page=6)
- Use the indoor park layout as a reference for a possible mall attraction. [Nickelodeon Universe official park map](https://mallofamerica.com/sites/default/files/2026-03/NU_SensoryGuide2026.pdf#page=5)
- Kenney lists Coaster Kit as CC0. Verify the license included with the original pack before using it. [GDevelop Coaster Kit listing](https://gdevelop.io/asset-store/free/coaster-kit-3d-coaster-kit) · [Kenney's original Coaster Kit page](https://kenney.nl/assets/coaster-kit)
