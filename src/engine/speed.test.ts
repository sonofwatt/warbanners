import { expect, test } from 'vitest';
import { legalActions } from './apply';
import { hashState } from './hash';
import { randomPlayout } from './testkit';
import type { MatchState } from './types';
import { playerView } from './vision';

const digest = (v: unknown) => hashState(v as MatchState);
test.each([
  // re-pinned for rules 18 (sales, which the playouts never take but legalActions lists, and the mountain rule: units climb
  // at the end of longer moves and act after stepping off, so every seed plays differently, 260 to 127, 116 to 71 and 49
  // to 443 legal actions; with the sales alone every position and view was rules 17's; none has ended); before that
  // re-pinned for rules 15 (units see one tile farther over explored ground: more enemies are in sight, so seeds 7 and 1
  // play differently, 53 to 77 and 120 to 110 legal actions; seed 3's legal actions did not move; none has ended); before
  // that re-pinned for rules 14 (a move into an unseen enemy finds it: random playouts take only legal moves, so only the
  // state digests moved, for the rules version they carry); before that re-pinned for rules 13 (the Hoplite costs 4: seeds 7 and 1 play differently once a Hoplite is bought, 66 to 53 and
  // 180 to 120 legal actions; seed 3's state digest moved and its legal actions did not; none has ended); before that
  // re-pinned for rules 12 (the Boats tech and the Fishery: a new legal research the random playouts pick, so every
  // playout plays differently, 58 to 66, 95 to 180 and 278 to 120 legal actions; none has ended); before that
  // re-pinned for rules 10 (the first relay tile of each turn costs a mounted Mongol unit the normal cost: every
  // playout plays differently, 206 to 58, 57 to 95 and 359 to 278 legal actions; none has ended); before that
  // re-pinned for rules 9's level 2 Spartan capital (David's final rules 9 form: every playout plays differently, 239 to
  // 206, 88 to 57 and 69 to 359 legal actions; none has ended); before that
  // re-pinned for rules 9's Market growth 3 (the playouts of seeds 7 and 3 level a city differently after a Market, so
  // their digests and legal counts moved, 183 to 239 and 90 to 69; seed 1's row is unchanged; none has ended); before that
  // re-pinned for rules 9's unhunker action (a new legal action the random playouts pick: every digest and legal count
  // moved; none of the three has ended by its row's turn); before that re-pinned for rules 9 (Spartan cities need 2
  // growth to leave level 1, the level 2 gold reward is 5: every digest and legal count moved; none of the three has ended by its row's turn, so the rows keep their turns); before that
  // re-pinned for rules 8's tuning pass (the blockade, Mongol growth at the common pace and tribute 4: every digest and
  // legal count moved; none of the three ends within 300 turns, so the rows keep their turns); before that
  // re-pinned for rules 8's tech tree (a harvested flag on every tile, jewels and fish on the map, new starting techs,
  // harvests that keep the tile, upgrades: every digest and legal count moved; none of the three ends within 300
  // turns now, so the rows keep their turns); before that re-pinned for the rules 8 additions (city sight is the territory alone, the Scout sees 2 and has no pathfinder,
  // mounted-only Mongol relay riding with no riding bonus and no Mongol roads, the hunker heal at the end of the turn,
  // and climbing needs bronze: every digest and legal count moved; seed 3 now ends after 125 turns, seed 7 after 243,
  // and seed 1 is unfinished at 300, so the three rows keep their turns); before that re-pinned for rules 8's kill advance rule (an advance onto or off a mountain ends the turn: seed 7's playout plays
  // differently after one, so its row moved, 402 legal actions to 322; seeds 1 and 3 are unchanged); before that
  // re-pinned for rules version 8 (mountains: +1 range for a ranged unit on one, and a step onto or off one ends the
  // turn; a turnEnded flag on every unit and rulesVersion 8 move every digest; seed 7 now ends after 135 turns and seed 1
  // after 81, so their rows are the positions after 130 and 75 turns, still unfinished; seed 3 keeps 90 turns); before that
  // re-pinned for rules 7's Spartan growth discount and 12 start gold (every digest and legal count moved; none of the three has ended); before that for rules version 7 (momentum replaces the chain health cost and the brace chain stop: a momentum
  // field on every unit moves every digest; seed 7's playout differs after a Knight's chain kill, so its legal count
  // moved too; none of the three has ended); before that for rules version 7 (Hunker: a hunker action and a hunkered flag on every unit; every digest moved,
  // none of the three has ended); before that for rules version 7 (a Lumber camp costs 4; every digest moved, none of the three has ended); before
  // that for rules version 7 (a captured capital is an ordinary city and the loser's capital moves, and a
  // Lumber camp and a Market give 2 growth; every digest moved, none of the three has ended); before that for rules
  // version 7 (a city first joined to its capital by roads pays both 1 growth, cities carry linked,
  // and the Scout sees 1 tile; every digest moved); earlier, for rules version 6 (only a pathfinder enters the fog, the Mongol bonus is a half-point and rides by
  // territory, a level-up ends a chain, and units carry bonusMp; every digest moved); earlier, for rules version 5 (a chain kill costs the rider health; every state digest carries rulesVersion, and
  // seed 7's playout now differs after a Knight's kill); earlier, for the draught fix (a draught waits a turn after it is found and buys no second ability); earlier, for plan 5 Task 8's tuned thresholds (the draught worth is an AI number and cannot move these digests); seed 1 now ends after 101 turns, so its row is the
  // position after 90 turns, still unfinished; earlier, for rules version 4 (units carry deeds, heroTraits and item, traits and the seven treasure outcomes change play
  // (a relic, a draught, a map or a sellsword), so every digest and the legal counts moved; seed 1 now ends before turn 200,
  // so its row is the position after 140 turns, still unfinished; earlier, for rules version 3: Defender def 9 hp 20, scouts cannot capture cities; earlier: treasure claims, melee advance, home on capture, healing by place, the Mongol forest cost,
  // one unexplored tile per move, the Task 12 tuning numbers)
  [7, 130, 127, '0cb506e8b9538d55', 'e67d7bd32522762e', '50427c8587abaef8'],
  [1, 75, 71, '83561a8b553fd7f4', '806bd300cb5cfc91', '226eb1b5ec2e9ee0'],
  [3, 90, 443, '6eda73ef01c60208', '7480304d1d4c769e', '43fc9e12ca153f93'],
])('seed %i after %i turns: same legal actions and views', (seed, turns, count, legal, views, state) => {
  const s = randomPlayout(seed, turns);
  expect(hashState(s)).toBe(state);
  const acts = legalActions(s);
  expect(acts).toHaveLength(count);
  expect(digest(acts)).toBe(legal);
  expect(digest([playerView(s, 0), playerView(s, 1)])).toBe(views);
}, 120_000);   // since rules 7's levers seed 7 to turn 160 (130 since rules 8) takes about 25 s to build here, and more on a CI runner
test('legalActions on a 25-unit position is fast', () => {
  const s = randomPlayout(29, 66);              // re-picked for rules 18's mountains: (1, 78) has 34 units now; this one has 198 legal actions and takes about 3.4 ms (others: (17, 74) 186 and 4.3 ms, (5, 68) 186 and 5.6 ms, where the rules 17 engine takes 5.7 ms on the same position); earlier (1, 78) re-picked for rules 17's costs and Spartan room: (3, 64) has 15 units now; this one has 187 legal actions; earlier (3, 64) re-picked for rules 16's rarer mountains: (3, 80) has 31 units now; this one has 164 legal actions and takes about 3.5 ms (others: (1, 78) 157, (1, 80) 169, (7, 90) 192); earlier (3, 80) re-picked for rules 12's Boats tech: (3, 70) has other units now; this one has 177 legal actions and takes about 3.5 ms on a busy machine (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (1, 84) 163, (8, 68) 183, (9, 92) 202, (9, 94) 217, and nine of seed 4 with 142 to 211; none for seeds 5 and 7); earlier (3, 70) re-picked for rules 10's first relay tile: (7, 56) has 20 units now; this one has 244 legal actions (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (7, 66) 97, (9, 88) 277; none for seeds 1, 4, 5 and 8); earlier (7, 56) re-picked for rules 9's level 2 Spartan capital: (7, 66) has other units now; this one has 187 legal actions and takes about 3.7 ms on a busy machine (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (7, 58) 179 and 3.7 ms, (5, 140) 150 and 2.6 ms, (8, 66) 118, (8, 68) 113, (9, 98) 124, (9, 102) 170, (9, 112) to (9, 118) 198 to 258 and 3.5 to 4.1 ms; none for seeds 1, 3 and 4); earlier (7, 66) re-picked for rules 9's unhunker action: (3, 96) has other units now; this one has 151 legal actions and takes about 2.9 ms on a busy machine (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (1, 58) 256, (1, 60) 299, (1, 62) 344 at 4.7 to 5.8 ms, and five with under 120); earlier (3, 96) re-picked for rules 9: (3, 82) has other units now; this one has 180 legal actions and takes about 3.7 ms on a busy machine (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (4, 92) 222, (8, 72) 242, and six with under 120); earlier (3, 82) re-picked for rules 8's tuning pass: (1, 84) has other units now; this one has 184 legal actions and takes about 2.5 ms (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (4, 114) 269 and 5.5 ms, (5, 102) 196 and 3.5 ms, and three with under 75); earlier (1, 84) re-picked for rules 8's tech tree: (1, 92) has 30 units now; this one has 170 legal actions and takes about 3.5 ms (the other even 25-unit turns of seeds 1, 3, 4, 5, 7, 8 and 9 within 300 turns: (4, 94) 175 and 3.1 ms, (8, 80) 244 and 5.3 ms); earlier (1, 92) re-picked for the rules 8 additions: (9, 164) has 41 units now; this one has 185 legal actions and takes about 4.4 ms (the even 25-unit turns of seeds 7, 3, 9, 4 and 8 have 225 to 414 and take 4.8 to 7.8 ms); earlier (9, 164) re-picked for rules 8's mountains: (4, 104) has 27 units now; this one has 229 legal actions and takes about 4.5 ms (the even 25-unit turns of seeds 8, 3 and 5 have 439 to 620 and take 8 to 12 ms); earlier (4, 104) re-picked for rules 7's Spartan growth discount and 12 start gold: (9, 256) has 26 units now, and seed 5's 25-unit turns have 684 legal actions (14 ms); this one has 203 legal actions; earlier (9, 256) for rules 7's Hunker: (9, 274) has 26 units now; this one has 208 legal actions and takes about 3.6 ms; earlier (9, 274) re-picked for rules 7's Lumber camp cost 4: (8, 292) has 29 units now, and the even 25-unit turns of seed 4 take 8 ms, not about 5; this one has 255 legal actions and takes 4.3 ms; earlier (8, 292) re-picked for rules 7's moving capitals and growth 2 buildings: (7, 286) has 45 units now, and seed 7's only even 25-unit turn (146) gives the AI nothing the person sees; this one has 290 legal actions; earlier (7, 286) for rules 7: (7, 164) has 12 units now; earlier (7, 164) for rules 6, (4, 268) for rules 5, (7, 236) for Task 8
  expect(s.units).toHaveLength(25);
  let fastest = Infinity; // the fastest of five batches, so a busy machine does not fail the test
  for (let b = 0; b < 5; b++) {
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) legalActions(s);
    fastest = Math.min(fastest, (performance.now() - t0) / 20);
  }
  // Raised from 5 for rules 6: 25-unit positions now hold far more legal actions (this one 283; the rules 5 position
  // had 130), and on this same state the rules 5 engine takes 4.8 ms against rules 6's 5.1 ms, so the engine is not
  // slower per action. About 5 ms on this position in Node on ClaudeComputer, idle (2.5 ms on rules 2's position);
  // 6.5 leaves room for a busy machine and still catches a slowdown of a third. GitHub's shared runners measured
  // 7.5 ms on the same code (run 44967791066, after passing on earlier runs), so CI gets 9 ms: it still fails a
  // slowdown of three quarters there, and the 6.5 bound keeps guarding every local run.
  expect(fastest).toBeLessThan(process.env.CI ? 9 : 6.5);
}, 30_000);
