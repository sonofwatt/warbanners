import { expect, test } from 'vitest';
import { applyAction, createMatch, hashState, legalActions, RULES_VERSION } from './index';
import { must } from './testkit';

// If this fails, the game plays differently. Bump RULES_VERSION in types.ts and add the new hash here.
// Two phones on different rules must never meet in a match, and a solo save from older rules must say so.
// Before bumping, read the plan 2 final review ruling: a bump strands half-played solo saves.
const FINGERPRINT: Record<number, string> = { 2: '3a5c3ebd861dd09c', 3: 'ba3e0e466edfedd3', 4: 'ee96ecdb02902404', 5: '75e001ae462131a1', 6: 'e52a5e1f88468e36', 7: 'fb56cf755cda717e', 8: '60916c498b6b16ec', 9: 'd51b5776849292d1', 10: '1239e2be437b9819', 11: 'd36bb1e5e3ad3f32', 12: '30756dd353e5afb6', 13: 'd8201a45335e95a4', 14: '8d60227072b89b61', 15: '616f1513f21090e6', 16: '29c4895d12be22ce', 17: '0bb2a5305889d573', 18: '2c56911d29e796f6' };   // 18: rules 18 (a unit may be sold in friendly territory; a mountain may be climbed at the end of a longer move, and a unit that steps off one keeps its attack); 17: rules 17 (improvements cost 4, upgrades 6; Spartan capital room 4); 16: rules 16 (about a fifth fewer mountains); 15: rules 15 (units see one tile farther over explored ground); 14: rules 14 (a move into an unseen enemy finds it; this playout takes only legal moves, so only the rules version moved the digest); 13: rules 13 (the Hoplite costs 4); 12: rules 12 (the Boats tech and the Fishery); 11: rules 11 (the Woodland Nations' ids and data; no play changes, the digest moves only because it carries rulesVersion); 10: rules 10 (the first relay tile of each turn at the normal cost); 9: rules 9 (no Spartan discount on leaving level 1, level 2 gold reward 5, the unhunker action, Market growth 3, the Spartan capital starting at level 2); 00ab42395a0dd506 before the level 2 capital (the Market's growth did not move this playout), first pinned 1c0741146a928313 before unhunker; the unreleased tuning forms of 2026-11-25 pinned 5ca7c78cdf02ec87, 5cd47ce5efa22166 and 3747e0372e1e9fa6. 8 re-pinned (unreleased) for rules 8's tuning pass (blockade, Mongol growth and tribute); before that for rules 8's tech tree; before that for the rules 8 additions: city sight, Scout, Mongol riding and roads, hunker heal, climbing tech

test('RULES_VERSION changes whenever the rules do', () => {
  let s = createMatch({ seed: 42, factions: ['spartans', 'mongols'] });
  for (let i = 0; i < 400 && s.winner === null; i++) {
    const legal = legalActions(s).filter(a => a.type !== 'resign');
    s = must(applyAction(s, legal[(i * 7) % legal.length]!));
  }
  expect(hashState(s)).toBe(FINGERPRINT[RULES_VERSION]);
}, 30_000);
