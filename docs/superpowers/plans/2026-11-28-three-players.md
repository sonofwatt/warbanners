# Three player matches, a new setup screen, random weather, the fishing boat (0.10.0, rules 12)

David's request (2026-11-28): "Let's enable 3 player maps. 2v1 or 1v1v1. We'll also have to rework the menu for
setting up a game. Lets move the ai difficulty selection to the right of the name input field and make it a drop
down. Then let's have a row of squares that's horizontal, one for each player, max 3 per row. When you tap on the
player square, you can select the faction that you're playing as and which team. So for 3 player, there would be 3
team options. Also let's change the default weather to random. Lets add a tile improvement for water tiles with
fish. It should be a little wood rowboat with a fishing rod out the back."

Branch `three-players`, worktree `.worktrees/three-players`. Project rules: `CLAUDE.md` (no em or en dashes anywhere,
engine reached only through its index, no side effects at import, heavy suites under
`flock /tmp/banners-heavy-tests.lock`, browser tests with `GITHUB_PAGES_BASE=/warbanners/ npm run test:browser`
after `GITHUB_PAGES_BASE=/warbanners/ npx vite build`).

## Global constraints

- **A two player match is exactly what it is today.** Same map for the same seed, same state, same `hashState`,
  same replays, same AI choices. Every existing test keeps passing unchanged (except tests that pin the rules
  version, the version string or the tech tree, which Task 6 updates). New fields are optional and absent in a two
  player match unless a test says otherwise.
- Three players are for local play only (solo against AI seats, and pass-the-phone). Online stays two players: the
  online lobby, wire format and `database.rules.json` are not touched.
- Teams: `MatchSettings.teams?: number[]`, one team number per seat (0, 1 or 2). Absent means every seat is its own
  team. A match must have at least two teams. The state carries `teams?: number[]` copied from the settings only when
  the settings have it.
- The engine helper names: `teamOf(s, p)` and `areFoes(s, a, b)` (true when a and b are on different teams), exported
  from the engine index.

## Task 1: engine teams (Opus)

Make the engine support 2 or 3 seats and teams.

- `MatchSettings.factions` becomes `FactionId[]` of length 2 or 3 (createMatch throws on any other length or a
  settings `teams` of the wrong length, values outside 0..2, or fewer than two distinct teams).
- A three seat match uses the three seat map from Task 2 (until it lands, Task 1 may use a stub that Task 2 replaces;
  better: do Task 1 against `CONFIG.capitals3`, `CONFIG.mapRadius3`, `CONFIG.startGold3` added now with values
  `mapRadius3: 7`, `capitals3: ['-2,6', '6,-4', '-4,-2']`, `startGold3: [10, 12, 13]`, and a plain generateMap call
  at radius 7 that Task 2 swaps for the rotational map). `s.radius` is the map radius in play.
- Every hostility test in the engine that means "an enemy" becomes `areFoes`: attacks and their targets, abilities
  that hit enemies (and abilities that help friends may target an ally's unit only if that is simple and safe; else
  own units only), zones of control and "stops beside an enemy", lures, snares (an ally walks over an ally's snare
  unharmed and never sees it as a threat), blockades, capture (a unit cannot capture an ally's city or village held
  by an ally), splash damage (never hurts allies), counters, the "enemy units next to" counts, treasure and village
  rules, and anything else found by reading every `owner` comparison in `src/engine`. Allied units still block a
  tile (one unit per tile) and cannot be swapped with.
- Vision: teammates share sight. `playerView(s, p)` shows what any living teammate sees, and `explored` grows for each
  player from the shared sight (so an ally's map is yours). The other team's units stay hidden as today.
- Turns go 0, 1, 2 round and skip dead players (already so in `turn.ts`).
- Victory: a player is out when they lose their last city (today's rule). The match ends when every living player
  is on one team. `s.winner` stays a PlayerId: the lowest id of the winning team; add `winners(s): PlayerId[]` (every
  player on the winning team, alive or not) to the index. Resign: a resigning player is out; if that leaves one team,
  it wins.
- Tests: a new `src/engine/teams.test.ts` covering each rule above on small `blankMatch` boards (extend testkit's
  `blankMatch` to take 3 factions and teams), a full random three seat 1v1v1 match and a 2v1 match played to the end
  through `legalActions` with a seeded picker, and a check that every legal action in those matches never targets an
  ally.

## Task 2: the three seat map (Opus)

`generateMap` gains a three seat form with 120 degree rotational symmetry, so each seat's third is the same land.
Rotation of an axial hex by 120 degrees: `rot({q, r}) = {q: r, r: -q - r}`. The two seat map is untouched (same
stream, same output; the existing mapgen tests and a new golden check of a few seeds prove it). Generalise
`placeFeatures` by passing the symmetric images of a hex (two seat: its mirror; three seat: its two rotations) only
if the two seat stream stays identical; otherwise write the three seat placer beside it.

- Radius `CONFIG.mapRadius3` (7). Capitals `CONFIG.capitals3` (each the rotation of the one before; check that).
- Terrain and resources are rolled for one representative per rotation orbit (the first hex of the orbit in
  `range` order, centre excluded); the centre tile is a field with no resource.
- Villages and treasures: the same per-half counts are used per third (`villagesPerHalf`, `treasuresPerHalf` and the
  chest setting), with the same distance rules applied against every image.
- Connectivity: every capital reaches the others and every village and treasure over land, or the attempt is
  redrawn (same attempts loop and fallback as today).
- Tests: symmetry (a tile and its rotations match), capitals are fields with no water beside them, connectivity,
  feature counts, determinism for a seed, and 50 seeds all produce a valid map.

## Task 3: the AI with three seats and allies (Opus)

`src/ai` plays any seat of a three seat match, alone or with an ally.

- `AiInput` carries the teams (rivals gain `team`, the input gains `myTeam` or equivalent); `believedState` copies
  `teams` into the state it builds so `areFoes` works there.
- Every place in `src/ai` that treats another owner's unit or city as an enemy uses foes only: threat, targets,
  capture plans, ambush, roads, counter training, assess. An ally's units and cities are neither threats nor targets.
- `src/ai/sim.ts` and `scripts/simai.ts` can run three seat matches (a `--players 3` and `--teams 0,1,1` style flag);
  run 20 three seat AI matches (1v1v1 and 2v1) at normal to the end without an error or a stall, and record the win
  shares in the task report (no tuning in this plan).
- Two seat AI output is unchanged (the existing AI tests and a sim of a few seeds with the same results as `main`).

## Task 4: the app with three seats (Sonnet or Opus)

`src/app` and the match screens handle three seats.

- `Setup` (store) becomes `{ seats: SetupSeat[]; advanced? }` where a SetupSeat is
  `{ name: string; faction: FactionId; team: number; kind: 'human' | AiLevel }`; seat 0 is always a person. Keep the
  old `startMatch` shape working only if tests need it; otherwise update the callers and tests.
- Records, saves and restore accept 2 or 3 seats (and settings `teams`); old saves read as before.
- Pass-the-phone screen: who plays next, for any number of people; AI seats take their turns in order (the AI
  driver already runs whichever seat is current and AI; check it handles two AI seats in a row and an AI ally).
- Colours: `seatColour` and `seatAccent` give each seat a distinct look: the first seat leading a faction gets the
  faction colours, a later seat leading the same faction gets `MIRROR_COLOUR` (the second such seat) or a new third
  colour (pick an original one that reads apart from the four in use, for example a deep teal, with a matching
  accent). Every place that builds `factions: [state.players[0].faction, state.players[1].faction]` passes all seats.
- The HUD, digest, result screen, stats and anything else that assumes one opponent: read every two seat
  assumption in `src/ui` and `src/app` (`players[1]`, `seat === 0 ? 1 : 0`, `[a, b]` name pairs) and generalise it.
  The result screen names the winning team ("Ann and Ben win" for a team of two). Stats record a three seat match
  as a win for each winner and a loss for each loser.
- Online paths keep their two seat types where that is simplest.

## Task 5: the new setup screen (Opus, look matters)

Rework `src/ui/screens/Setup.tsx`:

- A player count choice at the top: 2 or 3 players (chips, like the other chips on the screen). Default 2.
- One row per player: the name input, and to its right a dropdown (`<select>`) with Person and the AI levels
  (Easy, Normal, Hard, Adaptive). Player 1's row has no dropdown (always a person) but keeps the same width layout so
  the inputs line up. Choosing an AI level fills the name with the AI's name and disables the input. Name chips
  (recent names) stay under a person's input.
- Below the names, a horizontal row of squares, one per player (2 or 3, never more than 3 per row). Each square shows
  the player's soldier on a tile in their colours (today's FactionCard look), their name, their faction name and their
  team ("Team 1"). Tapping a square opens a small picker (a sheet or popover, in the game's existing sheet style) with
  the faction chips and the team chips (Team 1, Team 2 for two players; Team 1, 2, 3 for three) and a Done button.
- Defaults: two players on teams 1 and 2; three players on teams 1, 2 and 3 (1v1v1). Factions default Spartans,
  Mongols, Woodland.
- If every player is on the same team, Start is disabled and a line says why.
- The swap button goes (the picker replaces it). The "moves first" line stays on the first square.
- Text in `src/ui/text.ts`, test ids for every control (`players-2`, `players-3`, `seat-kind-1`, `seat-card-0`,
  `pick-faction-0-mongols`, `pick-team-0-1`, `pick-done`, existing `name-0`, `start`), fits a 412x915 phone and a
  landscape phone with no scroll if the screen did not scroll before (check what it does today first).
- Update the browser tests that drive the setup screen and add one that starts a three player 2v1 match against two
  AI seats and plays a turn.

## Task 6: rules 12, the fishing boat (Opus, 3D art)

- Engine: a new tech `boats` (tier 2, waters branch, bottom row, requires `fishing`) and a new building `fishery`
  (cost 5, growth 2, on water, on the fish resource, income 0) in the rules 8 tree and `CONFIG.buildings`.
  `RULES_VERSION` 12. The rules 7 provenance tree has no fishery. Rules docs (`docs/rules/stage1-rules.md`)
  record it.
- The AI builds fisheries like the other improvements (check how it picks buildings; it may be data driven).
- UI: the build command on a fish tile, its text and blurb ("Fishing boat"), the tech sheet row.
- 3D art (`src/ui/terrain3d`): a small wooden rowboat on the water tile with a fishing rod out of the stern and a
  line into the water, our own design, in the 3D look's style (low poly, toon shaded like the other buildings),
  gently bobbing if the water already animates. It replaces the fish prop on that tile once built, the way other
  buildings replace their resource props.
- 2D look: no new SVG art (David's rule: no 2D art changes). Show whatever the 2D look already shows for a built
  tile with no art of its own, and note it in the report.
- Tests: engine build rules, AI, layout test for the boat prop, a screenshot of the boat in the 3D look.

## Task 7: default weather random (controller)

The setup screen and the online lobby start with weather Random. The meaning of an absent `weather` in settings stays
clear, so old records and saves are unchanged.

## Release

Version 0.10.0. Check `npx firebase database:get /rooms --project banners-game` for a live match before pushing the
rules 12 bump. Merge `three-players` into main, push, watch CI, check the live bundle.
