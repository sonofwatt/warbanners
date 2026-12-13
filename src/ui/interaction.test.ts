import { expect, test } from 'vitest';
import { applyAction, createMatch, legalActions, playerView } from '../engine';
import type { MatchState } from '../engine';
import { addCity, addUnit, blankMatch, give, must } from '../engine/testkit';
import { afterAction, indexActions, marksFor, nextUnit, NONE, readyTiles, spentUnits, tap } from './interaction';
import type { Selection } from './interaction';

const open = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });   // my warrior (id 0) stands on my capital at -2,5
const V = playerView(open, 0), IX = indexActions(legalActions(open));
const unitSel = (id: number, o: Partial<Extract<Selection, { kind: 'unit' }>> = {}): Selection => ({ kind: 'unit', id, armed: null, askLure: null, ...o });
const seeAll = (s: MatchState) => { for (const p of s.players) p.explored = Object.keys(s.tiles).sort(); return s; };

test('the index groups what the engine allows', () => {
  expect([...IX.moves[0]!].sort()).toEqual(['-1,3', '-1,4', '-1,5', '-1,6', '-2,4', '-2,6', '-3,5', '-3,6', '-4,5', '-4,6', '0,3']);   // the starting Krypteia Scout moves 2
  expect(IX.build['-2,4']).toBeUndefined();                                    // rules 8: the Mine waits on Mining
  expect(IX.research).toEqual(['foraging', 'trapping', 'spears', 'mining', 'gathering', 'fishing']);
  expect(IX.activeUnits).toEqual([0]);
  expect(IX.train[0]).toBeUndefined();          // the capital tile is occupied
});
test('tap my unit on my city, then its tile again for the city, then again for nothing', () => {
  const a = tap(NONE, { unit: 0, hex: '-2,5' }, V, IX);
  expect(a).toEqual({ selection: unitSel(0), action: null });
  const b = tap(a.selection, { unit: null, hex: '-2,5' }, V, IX);
  expect(b.selection).toEqual({ kind: 'city', id: 0 });
  expect(tap(b.selection, { unit: null, hex: '-2,5' }, V, IX).selection).toEqual(NONE);   // the third tap closes it, the unit not hit
  expect(tap(b.selection, { unit: 0, hex: '-2,5' }, V, IX).selection).toEqual(NONE);      // or hit
});
test('a city with no unit on it: a tap opens it, another closes it', () => {
  const moved = must(applyAction(open, { type: 'move', unit: 0, to: '-1,4' }));
  const v = playerView(moved, 0), ix = indexActions(legalActions(moved));
  const a = tap(NONE, { unit: null, hex: '-2,5' }, v, ix);
  expect(a.selection).toEqual({ kind: 'city', id: 0 });
  expect(tap(a.selection, { unit: null, hex: '-2,5' }, v, ix).selection).toEqual(NONE);
});
test('tap my unit off a city, then its tile again for the tile, then again for nothing', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const w = addUnit(s, 'warrior', 0, 1, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const a = tap(NONE, { unit: w.id, hex: '1,0' }, v, ix);
  expect(a).toEqual({ selection: unitSel(w.id), action: null });
  const b = tap(a.selection, { unit: w.id, hex: '1,0' }, v, ix);
  expect(b).toEqual({ selection: { kind: 'tile', at: '1,0' }, action: null });
  expect(marksFor(b.selection, v, ix)).toEqual({ '1,0': 'selected' });
  expect(tap(b.selection, { unit: w.id, hex: '1,0' }, v, ix)).toEqual({ selection: NONE, action: null });
  // A tap there with another tile selected starts the cycle again with the unit.
  expect(tap({ kind: 'tile', at: '2,0' }, { unit: w.id, hex: '1,0' }, v, ix).selection).toEqual(unitSel(w.id));
});
test('my unit standing on an enemy city: the unit, then that city, then nothing', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); const foe = addCity(s, 1, 0, -3);
  const w = addUnit(s, 'warrior', 0, 0, -3);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const a = tap(NONE, { unit: w.id, hex: '0,-3' }, v, ix);
  expect(a.selection).toEqual(unitSel(w.id));
  const b = tap(a.selection, { unit: null, hex: '0,-3' }, v, ix);
  expect(b.selection).toEqual({ kind: 'city', id: foe.id });
  expect(tap(b.selection, { unit: null, hex: '0,-3' }, v, ix).selection).toEqual(NONE);
  expect(tap(b.selection, { unit: w.id, hex: '0,-3' }, v, ix).selection).toEqual(NONE);
});
test('Next unit: the units that can still act, in id order, after the selected one, wrapping round', () => {
  const ix = indexActions([
    { type: 'move', unit: 5, to: '0,1' }, { type: 'capture', unit: 2 }, { type: 'move', unit: 9, to: '1,0' },
  ]);
  expect(ix.activeUnits).toEqual([2, 5, 9]);
  expect(nextUnit(NONE, ix)).toEqual(unitSel(2));
  expect(nextUnit(unitSel(2), ix)).toEqual(unitSel(5));
  expect(nextUnit(unitSel(5, { armed: { kind: 'ability', ability: 'heal' } }), ix)).toEqual(unitSel(9));
  expect(nextUnit(unitSel(9), ix)).toEqual(unitSel(2));                       // wraps to the first
  expect(nextUnit(unitSel(7), ix)).toEqual(unitSel(2));                       // a unit that cannot act (or a foe): the first
  expect(nextUnit({ kind: 'city', id: 0 }, ix)).toEqual(unitSel(2));
  expect(nextUnit({ kind: 'tile', at: '0,0' }, ix)).toEqual(unitSel(2));
  expect(nextUnit(unitSel(9), indexActions([{ type: 'move', unit: 9, to: '1,0' }]))).toEqual(unitSel(9));   // the only one
});
test('Next unit skips a unit that has done all it can, and offers nothing when none can act', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const a = addUnit(s, 'warrior', 0, -2, 0), b = addUnit(s, 'warrior', 0, 0, 0), c = addUnit(s, 'warrior', 0, 2, 0);
  expect(indexActions(legalActions(s)).activeUnits).toEqual([a.id, b.id, c.id]);
  const moved = must(applyAction(s, { type: 'move', unit: b.id, to: '0,1' }));
  const ix = indexActions(legalActions(moved));
  expect(ix.activeUnits).toEqual([a.id, c.id]);                                // b has nothing left this turn
  expect(nextUnit(unitSel(a.id), ix)).toEqual(unitSel(c.id));
  expect(nextUnit(unitSel(b.id), ix)).toEqual(unitSel(a.id));
  expect(nextUnit(NONE, indexActions([]))).toBeNull();
  expect(nextUnit(unitSel(a.id), indexActions([]))).toBeNull();
});
test('with a unit selected, a highlighted tile moves it', () => {
  expect(tap(unitSel(0), { unit: null, hex: '-1,4' }, V, IX).action).toEqual({ type: 'move', unit: 0, to: '-1,4' });
});
test('other taps change the selection and never act', () => {
  // Bare ground with a unit selected only deselects; the next tap on it selects the tile.
  expect(tap(unitSel(0), { unit: null, hex: '-2,3' }, V, IX)).toEqual({ selection: NONE, action: null });
  expect(tap(NONE, { unit: null, hex: '-2,3' }, V, IX)).toEqual({ selection: { kind: 'tile', at: '-2,3' }, action: null });
  expect(tap(unitSel(0), { unit: null, hex: '0,0' }, V, IX)).toEqual({ selection: NONE, action: null });   // fog
  expect(tap(unitSel(0), { unit: null, hex: null }, V, IX)).toEqual({ selection: NONE, action: null });
});
test('marks for a selected unit', () => {
  const m = marksFor(unitSel(0), V, IX);
  expect(m['-2,5']).toBe('selected'); expect(m['-1,4']).toBe('move');
  expect(m['-2,4']).toBe('moveEnds');                       // rules 8: the mountain beside the capital ends the Scout's turn
  expect(Object.values(m).filter(x => x === 'move')).toHaveLength(10);
});
test('an attack that can lure asks first', () => {
  const s = seeAll(blankMatch({ factions: ['mongols', 'spartans'] }));
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const rider = addUnit(s, 'horseArcher', 0, 0, 0); addUnit(s, 'warrior', 1, 1, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  expect(ix.lures[rider.id]).toEqual(['1,0']);
  const r = tap(unitSel(rider.id), { unit: null, hex: '1,0' }, v, ix);
  expect(r).toEqual({ selection: unitSel(rider.id, { askLure: '1,0' }), action: null });
  expect(marksFor(r.selection, v, ix)).toEqual({ '0,0': 'selected', '1,0': 'attack' });
});
test('a second tap on the same lure-able enemy attacks plainly', () => {
  const s = seeAll(blankMatch({ factions: ['mongols', 'spartans'] }));
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const rider = addUnit(s, 'horseArcher', 0, 0, 0); addUnit(s, 'warrior', 1, 1, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const r = tap(unitSel(rider.id, { askLure: '1,0' }), { unit: null, hex: '1,0' }, v, ix);
  expect(r.action).toEqual({ type: 'attack', unit: rider.id, target: '1,0' });
  // a tap elsewhere still just changes the ask
  expect(tap(unitSel(rider.id, { askLure: '1,0' }), { unit: null, hex: '-1,0' }, v, ix).action).not.toEqual(r.action);
});
test('an armed ability fires on a target and disarms on anything else', () => {
  const s = seeAll(blankMatch());
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const piper = addUnit(s, 'piper', 0, 0, 0); addUnit(s, 'hoplite', 0, 1, 0, { hp: 7 }); addUnit(s, 'warrior', 1, -1, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const armed = unitSel(piper.id, { armed: { kind: 'ability', ability: 'heal' } });
  expect(marksFor(armed, v, ix)).toEqual({ '0,0': 'selected', '1,0': 'ability' });
  expect(tap(armed, { unit: null, hex: '1,0' }, v, ix)).toEqual({ selection: unitSel(piper.id), action: { type: 'ability', unit: piper.id, ability: 'heal', target: '1,0' } });
  expect(tap(armed, { unit: null, hex: '0,1' }, v, ix)).toEqual({ selection: unitSel(piper.id), action: null });   // a move target, but armed: no move
});
test('a camp trains onto the tapped tile, and a waiting capture glows', () => {
  const s = seeAll(blankMatch({ factions: ['mongols', 'spartans'] }));
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3); give(s, 0, 'riding');
  const camp = addUnit(s, 'camp', 0, 0, 0);
  s.tiles['2,0']!.village = true; const taker = addUnit(s, 'warrior', 0, 2, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const armed = unitSel(camp.id, { armed: { kind: 'campTrain', unitType: 'warrior' } });
  expect(tap(armed, { unit: null, hex: '1,-1' }, v, ix).action).toEqual({ type: 'campTrain', unit: camp.id, unitType: 'warrior', to: '1,-1' });
  expect(ix.captures).toEqual([taker.id]);
  expect(readyTiles(v, ix)).toEqual(['2,0']);
  expect(marksFor(NONE, v, ix)).toEqual({});
});
test('a waiting capture glows with nothing selected and with a unit selected, under that unit\'s marks', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  s.tiles['2,0']!.village = true; const taker = addUnit(s, 'warrior', 0, 2, 0);
  const other = addUnit(s, 'warrior', 0, 0, 0);
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  expect(readyTiles(v, ix)).toEqual(['2,0']);
  expect(marksFor(NONE, v, ix)).toEqual({});
  const m = marksFor(unitSel(other.id), v, ix);
  expect(m['0,0']).toBe('selected');
  expect(readyTiles(v, ix)).toEqual(['2,0']);                                   // the glow does not depend on the selection
  expect(marksFor(unitSel(taker.id), v, ix)['2,0']).toBe('selected');           // a ready tile can also be selected
  expect(readyTiles({ ...v, units: v.units.map((u) => (u.id === taker.id ? { ...u, owner: 1 } : u)) }, ix)).toEqual([]);   // never an enemy's
});
test('an enemy unit can be looked at but not ordered', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  addUnit(s, 'warrior', 0, 0, 0); const foe = addUnit(s, 'warrior', 1, 1, -1);   // next to my warrior, so I can see it
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  const r = tap(NONE, { unit: foe.id, hex: '1,-1' }, v, ix);
  expect(r).toEqual({ selection: unitSel(foe.id), action: null });
  expect(tap(r.selection, { unit: null, hex: '2,-2' }, v, ix).action).toBeNull();
});
test('after an action the selection is kept only while the unit can still do something', () => {
  const moved = must(applyAction(open, { type: 'move', unit: 0, to: '-1,4' }));
  const v = playerView(moved, 0), ix = indexActions(legalActions(moved));
  expect(afterAction(unitSel(0), v, ix)).toEqual(ix.activeUnits.includes(0) ? unitSel(0) : NONE);
  expect(afterAction(unitSel(77), v, ix)).toEqual(NONE);
  expect(spentUnits(V, IX).size).toBe(0);
});

test('a unit waiting on a treasure is indexed, counts as able to act, and glows like a capture', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  s.tiles['2,0']!.treasure = true; const finder = addUnit(s, 'warrior', 0, 2, 0, { mp: 0 });
  const v = playerView(s, 0), ix = indexActions(legalActions(s));
  expect(ix.claims).toEqual([finder.id]);
  expect(ix.activeUnits).toContain(finder.id);
  expect(readyTiles(v, ix)).toEqual(['2,0']);
  expect(marksFor(NONE, v, ix)).toEqual({});
  const other = addUnit(s, 'warrior', 0, -1, 0);
  const v2 = playerView(s, 0), ix2 = indexActions(legalActions(s));
  expect(marksFor(unitSel(other.id), v2, ix2)['-1,0']).toBe('selected');
  expect(readyTiles(v2, ix2)).toEqual(['2,0']);
  expect(indexActions(legalActions({ ...s, current: 1 })).claims).toEqual([]);
});

test('items index lists useItem units and does not count them as active', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const drinker = addUnit(s, 'warrior', 0, 0, 0, { item: 'draught', mp: 0 }); addUnit(s, 'warrior', 0, 1, 0, { mp: 0 });
  const ix = indexActions(legalActions(s));
  expect(ix.items).toEqual([drinker.id]);
  expect(ix.activeUnits).not.toContain(drinker.id);
  expect(indexActions([]).items).toEqual([]);
});
// No unit has pathfinder since rules 8, so the engine offers no such move; the index here is built by hand.
test("a pathfinder's step into the fog is marked as a move that ends the turn", () => {
  const s = blankMatch({ unexplored: true });
  addCity(s, 0, 0, 4); addCity(s, 1, 0, -4);
  const scout = addUnit(s, 'scout', 0, 0, 0);
  s.players[0]!.explored = ['-1,0', '-1,1', '0,-1', '0,0', '0,1', '1,-1', '1,0'].sort();
  const ix = indexActions([{ type: 'move', unit: scout.id, to: '1,0' }, { type: 'move', unit: scout.id, to: '2,0' }]);
  const m = marksFor(unitSel(scout.id), playerView(s, 0), ix);
  expect(m['2,0']).toBe('moveEnds');
  expect(m['1,0']).toBe('move');
});

test('Next unit skips a unit hunkered until healed while it is hurt; a plain hunker stays in the round', () => {
  const s = seeAll(blankMatch()); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const a = addUnit(s, 'warrior', 0, -2, 0), b = addUnit(s, 'warrior', 0, 0, 0), c = addUnit(s, 'warrior', 0, 2, 0);
  const ix = indexActions(legalActions(s));
  const v = () => playerView(s, 0);
  b.hunkered = true; b.hp -= 1;
  expect(nextUnit(unitSel(a.id), ix, v())).toEqual(unitSel(b.id));             // plain hunker, hurt: still offered
  const healing = [b.id];
  expect(nextUnit(unitSel(a.id), ix, v(), healing)).toEqual(unitSel(c.id));     // until healed: skipped
  expect(nextUnit(unitSel(b.id), ix, v(), healing)).toEqual(unitSel(c.id));     // a skipped selected unit still moves on
  b.hp += 1;                                                                    // healed, still hunkered: offered again
  expect(nextUnit(unitSel(a.id), ix, v(), healing)).toEqual(unitSel(b.id));
  b.hunkered = false; b.hp -= 1;                                                // came out of the hunker: offered
  expect(nextUnit(unitSel(a.id), ix, v(), healing)).toEqual(unitSel(b.id));
  for (const u of [a, b, c]) { u.hunkered = true; u.hp -= 1; }                  // all resting: as when none can act
  expect(nextUnit(NONE, ix, v(), [a.id, b.id, c.id])).toBeNull();
  expect(nextUnit(unitSel(a.id), ix, v(), [a.id, b.id, c.id])).toBeNull();
});
