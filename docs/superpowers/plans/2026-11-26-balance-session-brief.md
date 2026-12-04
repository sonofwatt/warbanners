# Brief: Warbanners gameplay balance session

Paste this as the first message of a new session in ~/projects/banners.

You are the Warbanners gameplay-balance session. Work in your own worktree and branch. Read `CLAUDE.md`, then `handoff.md`, `docs/rules/stage1-rules.md`, `docs/rules/stage2-rules.md`, and the tuning reports `docs/superpowers/plans/2026-11-24-rules8-tuning-report.md` and `docs/superpowers/plans/2026-11-25-rules9-report.md`. Sims: `npx tsx scripts/simai.ts --matches 100 --seed 1 --a <level> --b <level> --swap --jobs 8` (200 matches; confirm on `--seed 1001`); `scripts/simecon.ts` and `scripts/simgrowth.ts` for diagnosis; `ssh simworker` gives identical output for heavy runs.

Live: rules 9, shipped untuned by David's choice. Spartan capital starts at level 2 (no reward), Spartan growth 1 cheaper from level 2, level-2 gold reward 5, Market growth 3, Unhunker. One sim set: hard 48.3 / 49.3, normal 56.3 / 39.5 (normal leans Spartan).

Agenda:
1. Measure rules 9 on both seed sets, normal and hard, with seats and stalls.
2. Mongol mobility and horse-archer hit-and-run (David's finding from playing Mongols). Levers: relay riders (only when the move starts inside Mongol land, a higher cost, or not next to enemies), base moves, Sky Caller hasten, stopping next to enemies, terrain limits, the Mongol mounted discount, rider sight; retreat (one tile only, or move-then-shoot or shoot-then-move but not both, or no passing enemies), range-2 shots without counters, the lure, Horse Archer stats and cost, and Spartan answers (Archers +1 range vs mounted, a Hoplite counter-strike, an anti-lure tech). David has not chosen yet; ask him which to try first (questions in `docs/superpowers/questions.md`), and measure and diagnose meanwhile.
3. The slow Adaptive AI check (`SLOW=1 npx vitest run src/ai`) fails since rules 9. Fix the dial (`src/ai/adapt.ts`); never re-pick seeds or loosen the bound.

Rules: every rules change is a new RULES_VERSION with sims, a changelog and provenance kept hash for hash; never deploy a RULES_VERSION bump during an online match (check `npx firebase database:get /rooms --project banners-game`); never run `firebase init`; heavy suites under `flock /tmp/banners-heavy-tests.lock`; browser tests with `GITHUB_PAGES_BASE=/warbanners/ npm run test:browser`, plus `npm run test:online` and `npm run test:emu` before a release. Address the user as David, no em or en dashes, decisions in one ❓ section holding the reply's only numbered list. Large decisions go to David. Keep changes to `src/engine`, `src/ai`, rules docs and sims; other sessions work on UI and 3D.

Done for a first pass: rules 9 measured, the Mongol advantage diagnosed with numbers, David's levers chosen and simmed to 45 to 55% per side at normal and hard with stalls under 8%, the adaptive check green, and a release proposal.
