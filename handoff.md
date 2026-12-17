# Warbanners: handoff

Rewritten 2026-12-05, after 0.13.2 went live; 0.13.3 added the same day. Read this first when picking the project up, then check
`git status`, `git worktree list` and the branches against it: everything below was true when written.

## What it is

An original turn-based hex strategy game for phones (an installable web app), in the same genre as Hexonia but
with its own art, names, text and numbers. Three factions: Spartans, Mongols and the Woodland Nations. Solo
against the AI (easy, normal, hard, adaptive), pass-the-phone for up to six seats, or online for two through
Firebase (`banners-game`). React, TypeScript, Vite; a pure deterministic engine in `src/engine`; an SVG board
with an optional Three.js 3D look (`src/ui/terrain3d`).

- Live: https://sonofwatt.github.io/warbanners/ (deployed by `.github/workflows/deploy.yml` on every push to `main`,
  after lint, typecheck, unit, emulator, browser and online tests).
- Public repo: `sonofwatt/warbanners`. Private workspace backup: `sonofwatt/warbanners-workspace` (ledgers, plan
  drafts, sound drafts, sim results; `.superpowers/` here is its git-ignored source).
- Rules and every number: `docs/rules/stage1-rules.md`, `docs/rules/stage2-rules.md`. Design: `docs/superpowers/specs/`.
  Plans and reports: `docs/superpowers/plans/`. Balance notes: `docs/balance/`. Project rules: `CLAUDE.md`
  (no em or en dashes anywhere).

## Where things stand

Live: **0.17.0, rules 18** (`RULES_VERSION` in `src/engine/types.ts`, `APP_VERSION` in `src/version.ts`).
Everything on `main` is deployed; nothing is half-merged.

| Version | Date | What |
|---|---|---|
| 0.5 to 0.8 | 11-23 to 11-27 | Connected cities (rules 7), rules 8 to 10, 3D look (units, buildings, water, tracks, lights), advanced match menu, weather and time of day as looks |
| 0.9.0 | 11-27 | Woodland Nations (rules 11) |
| 0.10.x | 11-28 | Three players (1v1v1, 2v1), Boats tech and Fishery (rules 12), a resigned seat is played by Normal AI |
| 0.11.x | 11-29 to 12-04 | Rules 13 (Hoplite costs 4); cloud seam fix; opaque 3D borders; snappier taps; 3D says why it cannot start |
| 0.12.0 | 12-04 | Rules 14: a move into an unseen enemy finds it (mover stays, turn spent) |
| 0.12.1 to 0.12.3 | 12-04 | Eye only when hidden in cover; moves walk their path; 3D tile marks on the ground; 3D ready glow pulses |
| 0.13.0 | 12-05 | Four to six seats locally (radius 10 six-way map, spare seat colours, quick teams). Online stays two. No rules bump |
| 0.13.1 | 12-05 | "{name}'s turn" in the HUD during AI turns; knock-out lines ("X has been eliminated by Y", "Unseen team"); round counter fix |
| 0.13.2 | 12-05 | Tech, Next and End turn always show, in a slimmer bar |
| 0.13.3 | 12-05 | 3D tap lag: level tiles skip the ground solve, shaders finish linking at load, figures set off after 60 ms (was 140) |
| 0.14.0 | 12-06 | Rules 15: units see one tile farther over explored ground (never reveals new land); ranged units reach further there without a spotter. Sims: no pairing moved past the noise |
| 0.17.0 | 12-16 | Rules 18 (David). Sell a unit (`src/engine/sell.ts`) for a third of its price, rounded down, at least 1 gold: only in friendly territory (own or a living ally's), before it moves or acts, not the turn it was trained; the button asks first; a coin floats up as the unit fades (`SOLD_MS`, effects `fall` with `sold` and `coin`); no sound; the AI never sells. Mountains: climbed at the end of any move with a field's cost left (always ends the turn); a step off goes one tile, takes the movement (`turnEnded`, so no haste) and keeps the attack and actions; a kill advance off one keeps a Knight's chain. 120 hard AI matches per pairing, rules 17 then 18: Spartans/Mongols 29/67 then 38/60, Woodland/Mongols 45/51 then 50/48, Woodland/Spartans 37/59 then 38/60. Frames: `scripts/sale-anim-shots.ts`, `scripts/sell-shots.ts` |
| 0.16.5 | 12-15 | Home art (David): the board strip is a 3D floating island picture (`src/ui/art/home-strip.webp`, rendered by `scripts/home3d-shots.ts` with ISLAND=1 SCALE=3 DEPTH=36; tile sides drawn under the bottom edge, units at full turn so none is shaded spent). The title banner (BannerTile, also on Pass and Result) is a waving forked fanion (`src/ui/art/fanion.ts`, SMIL, still with reduced motion). The app icon keeps the old flag. Fixes from David's Windows Chromium play: the city's unit strip no longer snaps with a mouse (a scrollbar arrow step snapped back to the same card), and a too-costly Research button stands where a ready one does ("Too costly now" moved under the name). 3D snow freezing there is by design (rests after 20 s, still under reduced motion). No rules change |
| 0.16.4 | 12-13 | Hunker until healed: a second button for a hurt unit; Next unit skips only marked units until full health, then the unit stays hunkered and is back in the round; plain Hunker stays in the round. Marks are per match on the phone, no rules change (`src/app/healing.ts`, store `hunkerUntilHealed`) |
| 0.16.3 | 12-10 | Portrait selection card: a long swipe down hides it but keeps the selection; its handle stays on the turn buttons, tap or pull up to bring it back (`SelectionSheet.tsx`) |
| 0.16.2 | 12-10 | 3D Spartan cities, David's revision after mock-ups: a building at each of levels 2 to 5 (hall + 4), a hall storey at each of 6 to 10; earth bank and moat removed |
| 0.16.1 | 12-10 | 3D Spartan cities show their level: hall alone at 1, a building at 2, 3, 4, earth bank at 5, moat with bridges at 6, a hall storey a level 7 to 10 (`spartanPlan` in `townLayout.ts`). Mongol and Woodland cities unchanged |

| 0.16.0 | 12-09 | Rules 17: basic improvements cost 4, upgrades 6; Spartan capital starts with room for 4 units (playtester). Copy at `rules/16/` |
| 0.15.0 | 12-09 | Rules 16: mountains 11 in 100 (14 before), fields and forests take the rest. Buy buttons green, red when short of gold (tech sheet too). Rules copies now `rules/14/` and `rules/15/` |
| (no bump) | 12-08 | Rules copies: `rules/14/` keeps the rules 14 game, and Home offers "Finish on rules 14" for older saves and online matches (`src/app/archive.ts`, `archive/rules.json`, branch `rules-14`) |

None of 0.12.1 to 0.16.0 has been checked on a real phone yet (unit, browser and CI only).

Why the rules copies exist: a playtester on an iPhone kept losing matches. The service worker holds an update while the
game is open, but iOS closes the game in the background, and on the next open the waiting update takes over. Saves
replay only under their own rules. Each rules bump now adds the old version to `archive/rules.json` (see `CLAUDE.md`).
Rules 13 has no copy (its saves list predates six seats and could drop newer saves).

## Decisions to keep (David)

- The slashed eye shows in all cover (forest, mountains, own cities). A ring hidden behind a mountain is fine.
- 3D borders and marks: no see-through; whatever stands in front hides them.
- The action bar always shows.
- No cap on AI think time in big matches (up to about 7 s a turn with 40 to 70 units; `scripts/sim6-turns.ts`, `APP=1`).
- Online stays at two seats. 2v1 stays as a handicap mode.
- Art changes are 3D only (the 2D fishing boat was a one-off exception).
- Spartan city looks by level (2026-12-10): hall, then three smaller buildings (2 to 4), bank (5), moat (6), a hall storey per level 7 to 10. No towers or two storey houses. Mongols and Woodland may get the same treatment next.
- David hears every sound change before it ships.
- Work stays on ClaudeComputer, not a claude.ai Project (the Project cannot reach the sim LXC, phones or Firebase login).

## Working notes

- Never deploy a `RULES_VERSION` bump during a live online match: `npx firebase database:get /rooms --project banners-game` first.
- Run `npm run test:emu` before touching `src/net`, `src/online` or `database.rules.json`.
- Heavy suites run under `flock /tmp/banners-heavy-tests.lock`. Browser tests: `GITHUB_PAGES_BASE=/warbanners/ npx vite build`,
  then `GITHUB_PAGES_BASE=/warbanners/ npm run test:browser`. tsx scripts that use the harness need the same variable.
- The UI imports the engine only through `/engine` (or `/engine/index`).
- Sims: `npx tsx scripts/simai.ts --matches 100 --seed 1 --a L --b L --swap --jobs 4`; big runs go to the simworker LXC
  (`ssh simworker`, 8 cores, same results as here). Six seat checks: `scripts/sim6-probe.ts`, `sim6-turns.ts`.
- Screenshot scripts live in `scripts/*-shots.ts` (`six-shots.ts`, `six3d-shots.ts` for the newest).
- Timing scripts: `scripts/tap-latency.ts`, `scripts/tap-drift.ts`, `scripts/big-latency.ts` (late game, six seats)
  (unminified build in `dist-perf`).
- The git stash is shared between sessions: `git stash push -m <unique tag>`, apply by SHA, drop by tag; never a bare pop.

## Open items

- **Next rules version: biomes** (on hold, David 2026-12-15: "chill on the biomes stuff for now"; he wants biomes to change where you settle and how you fight) (David 2026-12-09: arid gets far fewer mountains than the rest; snow slows, jungle blocks sight, sand cannot be farmed, best biome per faction tied
  to difficulty). Design notes in the memory and the mountain specs; needs a design pass with David.
- **Tutorial** for new players (David, 2026-11-25): not started. Brainstorm with David first.
- **Phone check** of 0.12.1 to 0.14.0 on the Pixel (six seat setup, out lines, the always-on bar, and whether 3D taps
  and walks now feel quick; GPU frame cost in 3D was never measured, no ADB on ClaudeComputer).
- Balance: Spartans v Mongols 33 to 41% on Normal sims (rules 16 and 17, watch); 1v1v1 Woodland near 37% after rules 13 (watch); six seat balance not measured.
- **CQB**: David's named idea for a small crowded map. Not approved.
- Sounds: the v2 drafts (`scratch/audio` in the workspace repo) wait for David's listen.
- The 3D "cannot start" reason on a playtester's iPhone is still unknown.
- Ideas David is mulling (not approved): fantasy factions, Exalted Heroes, shaders for more depth.

## Branches not on main

- `gritty-mode` (`.worktrees/gritty-mode`, 56 commits ahead, last 2026-11-30): opt-in Gritty look with battle wear and
  toon 3D figures for all 17 types, plus side branches `gritty-mode-*` and `gritty-mongol-*`. Never merged or deployed;
  merges only after David sees it. Its own handoff notes are on the branch.
- `score-sheet` (`.worktrees/score-sheet`, 5 ahead, 2026-11-27): a points sheet per person on the result screen. Not merged.
- `mountains` (1 ahead) and `mountain-options` (2 ahead, 2026-11-24): mountain look options, docs only beyond main.
- Every other worktree under `.worktrees/` is merged and old. The `/tmp/.../scratchpad` worktrees are throwaway sim
  copies marked prunable: `git worktree prune` clears them.
- `node_modules` in the worktrees is a symlink; on a fresh machine run `npm ci`.
