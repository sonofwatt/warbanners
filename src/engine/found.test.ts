import { expect, test } from 'vitest';
import { applyAction, legalActions } from './apply';
import { addCity, addUnit, blankMatch, must } from './testkit';
import { unitById } from './state';
import type { MatchState } from './types';
import { canSeeUnit, playerView } from './vision';

// rules 14: a move into an enemy the mover's owner cannot see finds it. The mover stays put with its turn spent, and
// the found unit is known to that player, wherever it is, until it moves.

/** A Mongol Horseman (player 1, to move) two tiles from a Spartan Krypteia Scout (hidden) it cannot see. */
function setup(): { s: MatchState; rider: number; scout: number } {
  const s = blankMatch();
  addCity(s, 0, 0, 3);
  addCity(s, 1, 0, -3);
  const rider = addUnit(s, 'horseman', 1, 0, 0, { mp: 5 }).id;
  const scout = addUnit(s, 'scout', 0, 2, 0).id;
  s.current = 1;
  for (const p of s.players) p.explored = Object.keys(s.tiles).sort();
  return { s, rider, scout };
}
const seen = (s: MatchState, player: number, id: number): boolean => playerView(s, player).units.some((u) => u.id === id);

test('a move onto an unseen enemy finds it: the mover stays put with its turn spent', () => {
  const { s, rider, scout } = setup();
  expect(seen(s, 1, scout)).toBe(false);
  expect(legalActions(s).some((a) => a.type === 'move' && a.unit === rider && a.to === '2,0')).toBe(false);
  const r = applyAction(s, { type: 'move', unit: rider, to: '2,0' });
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.events).toEqual([{ type: 'found', unit: rider, found: [scout] }]);
  const u = unitById(r.state, rider)!;
  expect(u.pos).toBe('0,0');
  expect([u.mp, u.attacks, u.acted, u.turnEnded]).toEqual([0, 0, true, true]);
  expect(legalActions(r.state).filter((a) => 'unit' in a && a.unit === rider && a.type !== 'hunker')).toEqual([]);
  expect(seen(r.state, 1, scout)).toBe(true);
  expect(seen(r.state, 0, scout)).toBe(true);   // its own
});

test('a found unit stays known through the turns until it moves, and is hidden again once it has', () => {
  const { s, rider, scout } = setup();
  let t = must(applyAction(s, { type: 'move', unit: rider, to: '2,0' }));
  t = must(applyAction(t, { type: 'endTurn' }));
  expect(seen(t, 1, scout)).toBe(true);                   // its owner's turn
  t = must(applyAction(t, { type: 'endTurn' }));
  expect(seen(t, 1, scout)).toBe(true);                   // the finder's next turn: still there, still known
  expect(canSeeUnit(t, 1, unitById(t, scout)!)).toBe(true); // so it can be attacked, and has no ambush against player 1
  t = must(applyAction(t, { type: 'endTurn' }));
  t = must(applyAction(t, { type: 'move', unit: scout, to: '3,0' }));
  expect(unitById(t, scout)!.found).toBeUndefined();
  expect(seen(t, 1, scout)).toBe(false);
});

test('a move out of reach even without the unseen enemy is still refused', () => {
  const { s, rider } = setup();
  expect(applyAction(s, { type: 'move', unit: rider, to: '0,-4' })).toEqual({ ok: false, reason: 'cannot reach that tile' });
});

test('a seen enemy in the way is no find: the move is refused as before', () => {
  const { s, rider } = setup();
  addUnit(s, 'warrior', 0, 1, 1);   // next to the rider, in plain sight
  const blocked = applyAction(s, { type: 'move', unit: rider, to: '1,1' });
  expect(blocked).toEqual({ ok: false, reason: 'cannot reach that tile' });
});
