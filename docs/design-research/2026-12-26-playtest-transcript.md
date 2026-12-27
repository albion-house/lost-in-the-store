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

## Second physical playtest · 0.7.0

**Edited thematic playtest record.** The excerpts below use wording supplied in the playtest notes. Individual speakers are unidentified. The rest summarizes observations, decisions, and proposals.

**Observed.** The round used two physical phones held in landscape and a shared TV with third-person split screen, two-thumb controls, a reunion hug, and a shared damage bill. Feedback included "I really like the third person. This is a lot better", "It's a lot cuter", and "Good animation on the- on the - time when they find each other." The bill worked on the physical devices, but a charge was easier to see than the prop that had fallen. [#40 Refuge and camera feedback from the round](https://github.com/albion-house/lost-in-the-store/issues/40#issuecomment-8109788557) · [#41 Damage bill on physical devices](https://github.com/albion-house/lost-in-the-store/issues/41#issuecomment-8109816594)

### Refuges and solid-looking furniture

**Observed.** The baby crawled under shelves and through a solid-looking desk panel. One participant reported, "I'm-I'm under the desk and I'm able to like go through the wood." The warehouse racks are intended crawl spaces. A follow-up collision check found that desk panels looked solid but let the baby pass through. It also found that the vanity obstructed the bedroom-to-office shortcut from one side. [#40 Refuge and desk collision findings](https://github.com/albion-house/lost-in-the-store/issues/40#issuecomment-8109869299)

**Decision.** Keep the nine intentional baby shortcuts and make each refuge catchable. The collaborating team owns static collision and refuge reachability. Its draft prototype matches visible desk panels and openings to collision, clears obstructed crawl lanes, and allows the parent to reach into some baby-sized gaps while solid obstructions still block a catch. [PR #54 Keep baby refuges catchable and make crawl geometry truthful](https://github.com/albion-house/lost-in-the-store/pull/54)

### Prop feedback and Joy Points

**Observed.** The baby player reported, "I don't know about the damage I'm doing ... I'm just seeing the prices pop up every once in a while." The first reported charge was $24 for the block tower. Later, a lamp and toy blocks visibly toppled. Players expected knocking down toy blocks to be harmless play. [#41 Baby-player report on the charge and fall](https://github.com/albion-house/lost-in-the-store/issues/41#issuecomment-8109821678)

**Requested.** Let the parent accidentally knock over breakables too. Record who caused each fall and keep the bill shared. Make the fall readable from the responsible player's view. Show the prop's name and price near the event in both views, with a distinct effect or sound for harmless play and actual damage. Blocks should cost nothing to topple. A broken lamp can add to the bill. One participant asked, "I really want to ... be able to interact with more things." Try a pretend washer display with an operable door and a harmless hide-and-seek interaction, and a showroom TV with a visible on/off state and original local sound. [#41 Interactive furniture, cascades and a trail of evidence](https://github.com/albion-house/lost-in-the-store/issues/41)

**Proposed.** Call the baby's score Joy Points. Playful interactions, including toppling blocks or turning on the display TV, can earn joy and a clap or squeal. One suggestion was "the joy points should slowly go down. And the more joy points you have, the faster you should be able to ... go." A capped speed bonus could encourage seeking fresh play spots. Test decay, cooldowns, and repetition limits so the parent still has a fair chase. The parent's budget and the store's patience remain separate goals. [#45 Joy Points and store patience](https://github.com/albion-house/lost-in-the-store/issues/45)

### Look stick and sound

**Observed.** The look stick turned left and right only. From both roles, small and midrange movements did little, causing players to overshoot once they reached the sensitive part. One participant described it this way. "it's only sensitive in like the ... last like quarter of each side." Near some walls, the parent's view pointed steeply down. [#49 Camera stick playtest feedback](https://github.com/albion-house/lost-in-the-store/issues/49)

**Decision.** Start with two conventional round analog sticks that work independently at the same time. Let the look stick control yaw and bounded pitch, with a small radial dead zone, a smooth linear or gently curved response, and tunable sensitivity so small movements allow fine aim. Verify on phones in both orientations. One participant clarified, "I don't think you need to fix the camera issue by the wall as long as you just give me a more conventional ... right control stick". Keep the current wall fallback and character-follow yaw for this pass, then retest the steep wall view. [#49 Two-axis look and usable response across stick travel](https://github.com/albion-house/lost-in-the-store/issues/49)

**Requested.** Start with original sounds for prop reactions, distinct crashes and clatters, baby giggles, parent footsteps, successful interactions, and the reunion. Each phone should play positional effects around its own character, with distance and stereo cues tuned to preserve hiding. The TV carries shared original showroom music and optionally the reunion cue. Keep effects and music separately adjustable, allow per-device mute and an optional TV-only mix, and unlock playback through an explicit gesture. Test the mix on physical phones and the TV, including mobile Safari. Use audible and visible cues that work without vibration. WebKit closed the relevant iPhone browser vibration request as WONTFIX. [WebKit #288846 Device Vibration API request](https://bugs.webkit.org/show_bug.cgi?id=288846) · [#50 Original playful music and readable sound effects](https://github.com/albion-house/lost-in-the-store/issues/50)

### Movement, roles, and showroom layout

**Proposed baby movement.** One participant asked, "I want to like take escalators. I want to get on top of bookshelves ... I want to fall off and kind of bounce and laugh." Try one elevated play area or springy launch in Hazelnook, with readable climbing, bouncing, and a harmless laugh or clap on landing. A bumped skateboard display could drop a board the baby crawls onto and scoots along by pushing with a foot. Give the board a readable mount and dismount and a speed cap. Reserve escalators for future multi-floor levels and keep elevated routes catchable. [#53 Playful vertical routes and bouncing rewards](https://github.com/albion-house/lost-in-the-store/issues/53) · [#26 Future mall level and camera ideas](https://github.com/albion-house/lost-in-the-store/issues/26)

**Related proposal.** Other families, children and a puppy could offer friendly encounters as the baby explores. [#42 Populate the store](https://github.com/albion-house/lost-in-the-store/issues/42)

**Proposed parent movement.** Let the worried parent become more confident through expressive animations and a skill or climbable route that takes time to use and offers a limited vantage point. A playful setback could briefly blur only the parent's view after losing their glasses, with a clear recovery cue and a reduced-effects option. Keep the asymmetric chase and peaceful reunion. [#55 Parent confidence, mobility and search tools](https://github.com/albion-house/lost-in-the-store/issues/55)

**Requested role choice.** One request was "you should have an option to choose if you're the baby or if you're the mom". Let either phone choose Parent or Baby with visible availability on the phones and TV. Preserve choices through reconnect and offer Keep roles, Swap, or Random again on replay. A participant also suggested "it's like a coin toss or something". An optional coin toss could assign the roles with a short reveal. [#56 Choose parent or baby before the round](https://github.com/albion-house/lost-in-the-store/issues/56)

**Observed layout.** Hazelnook's six rooms spanned 30 × 20 m. One participant described them as "these six rooms ... Feeling pretty small right now". The parent's route felt like one winding path. "this needs to be a loop because right now it's-it's just one" **Proposed.** Add connected loops and junctions that give both players alternative routes. Consider an electronics area, another connected loop, and a later mezzanine. Preserve the nine baby shortcuts and catchability. Use the proposed designer overhead view to check routes and measure round lengths as the layout changes. [#57 Expand Hazelnook with connected loops and more showroom zones](https://github.com/albion-house/lost-in-the-store/issues/57) · [#38 Designer overhead view](https://github.com/albion-house/lost-in-the-store/issues/38)

**Withdrawn report.** The initial QR prompt report was withdrawn after the playtest. [#52 Hide TV scan instructions when both controllers are connected](https://github.com/albion-house/lost-in-the-store/issues/52)
