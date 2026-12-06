import { describe, expect, test } from 'vitest';
import { applyAction, HANDLERS } from './apply';
import { attackTargets } from './combat';
import { createMatch } from './state';
import { addCity, addUnit, blankMatch, randomPlayout, setTile } from './testkit';
import { canSeeUnit, playerView, refreshExplored, visibleTiles } from './vision';
import type { City, Tile, Unit } from './types';

// The fields of T that can hold an object (arrays included), and an exact match of two key unions.
type ObjectKeys<T> = { [K in keyof T]-?: Exclude<T[K], null | undefined> extends object ? K : never }[keyof T];
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
// playerView copies exactly these nested objects; a new one must be copied too (and filled in the test below).
const NESTED: [Same<ObjectKeys<Tile>, never>, Same<ObjectKeys<Unit>, 'lure' | 'deeds' | 'heroTraits' | 'found'>, Same<ObjectKeys<City>, 'pendingRewards'>] = [true, true, true];

describe('vision', () => {
  test('a warrior sees one tile, two from a mountain', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0);
    expect(visibleTiles(s, 0).size).toBe(7);
    setTile(s, 0, 0, { terrain: 'mountain' });
    expect(visibleTiles(s, 0).size).toBe(19);
  });
  test('rules 8: a city sees its territory radius and not one tile more', () => {
    const s = blankMatch({ unexplored: true }); const c = addCity(s, 0, 0, 0);
    expect(visibleTiles(s, 0).size).toBe(1 + 3 * c.radius * (c.radius + 1));
    expect(visibleTiles(s, 0).has('2,0')).toBe(c.radius >= 2);
  });
  test('explored tiles stay explored', () => {
    const s = blankMatch({ unexplored: true }); const u = addUnit(s, 'warrior', 0, 0, 0);
    refreshExplored(s, 0); u.pos = '3,0'; refreshExplored(s, 0);
    expect(s.players[0]!.explored).toContain('0,0');
    expect(s.players[0]!.explored).toContain('4,0');
    expect([...s.players[0]!.explored]).toEqual([...s.players[0]!.explored].sort());
  });
  test('refreshing twice adds no duplicates', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0);
    refreshExplored(s, 0); refreshExplored(s, 0);
    expect(s.players[0]!.explored.length).toBe(7);
  });
  test('hidden scout is seen only from next to it', () => {
    const s = blankMatch({ unexplored: true }); const scout = addUnit(s, 'scout', 0, 2, 0);
    addUnit(s, 'horseman', 1, 0, 0);
    expect(canSeeUnit(s, 1, scout)).toBe(false);
    addUnit(s, 'warrior', 1, 1, 0);
    expect(canSeeUnit(s, 1, scout)).toBe(true);
  });
  test('a city next to a hidden unit reveals it', () => {
    const s = blankMatch({ unexplored: true }); const scout = addUnit(s, 'scout', 0, 2, 0);
    addCity(s, 1, 3, 0);
    expect(canSeeUnit(s, 1, scout)).toBe(true);
  });
  test('a city sees a hidden unit standing on its own tile, and one next to it', () => {
    const s = blankMatch({ unexplored: true }); s.current = 1;
    const onCity = addUnit(s, 'scout', 0, 2, 0); const beside = addUnit(s, 'scout', 0, -1, 0);
    addCity(s, 1, 2, 0); addCity(s, 1, -2, 0);
    const guard = addUnit(s, 'warrior', 1, 3, 0, { blinded: true });   // blinded: it spots nothing itself
    expect(canSeeUnit(s, 1, onCity)).toBe(true);
    expect(canSeeUnit(s, 1, beside)).toBe(true);
    expect(playerView(s, 1).units.map((u) => u.id)).toContain(onCity.id);
    expect(attackTargets(s, guard.id)).toEqual(['2,0']);
  });
  test('a blinded neighbour does not reveal a hidden unit', () => {
    const s = blankMatch({ unexplored: true }); const scout = addUnit(s, 'scout', 0, 2, 0);
    addUnit(s, 'horseman', 1, 0, 0);
    addUnit(s, 'warrior', 1, 1, 0, { blinded: true });
    expect(canSeeUnit(s, 1, scout)).toBe(false);
  });
  test('own units are always seen', () => {
    const s = blankMatch({ unexplored: true }); const u = addUnit(s, 'scout', 0, 2, 0, { blinded: true });
    expect(canSeeUnit(s, 0, u)).toBe(true);
  });
  test('a blinded unit gives no vision', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0, { blinded: true });
    expect(visibleTiles(s, 0).size).toBe(0);
  });
  test('tiles off the map are never visible', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 4, 0);
    expect(visibleTiles(s, 0).has('5,0')).toBe(false);
    expect(visibleTiles(s, 0).size).toBe(4);
  });
  test('playerView leaves out what the player cannot see', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0); addUnit(s, 'warrior', 1, 3, 0); refreshExplored(s, 0);
    const v = playerView(s, 0);
    expect(v.units.map(u => u.owner)).toEqual([0]);
    expect(v.tiles['3,0']).toBeUndefined();
  });
  test('playerView shows seen enemies and cities on explored tiles, with copied tiles', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0); addUnit(s, 'warrior', 1, 1, 0);
    addCity(s, 1, 0, 1); addCity(s, 1, 4, 0); refreshExplored(s, 0);
    const v = playerView(s, 0);
    expect(v.units.length).toBe(2);
    expect(v.cities.map(c => c.pos)).toEqual(['0,1']);
    expect(v.visible).toEqual([...v.visible].sort());
    v.tiles['0,0']!.terrain = 'water';
    expect(s.tiles['0,0']!.terrain).toBe('field');
  });
  test('playerView shares no object with the match: every tile, unit and city in it is a copy', () => {
    const objects = (x: unknown, into = new Set<object>()): Set<object> => {
      if (typeof x !== 'object' || x === null || into.has(x)) return into;
      into.add(x);
      for (const v of Object.values(x)) objects(v, into);
      return into;
    };
    const s = randomPlayout(7, 40);
    // Every object a tile, unit or city can hold is filled in, whatever the playout left: the type checks below
    // fail to compile if one of them gains another field that holds an object, so this list stays complete.
    for (const u of s.units) { u.lure = { target: 0, from: u.pos }; u.deeds.fight = 1; u.heroTraits = ['fierce']; u.found = { by: [0, 1], at: u.pos }; }
    for (const c of s.cities) c.pendingRewards = [2];
    expect(NESTED).toEqual([true, true, true]);
    const inMatch = objects(s);
    for (const p of [0, 1] as const) {
      const v = playerView(s, p);
      expect(v.units.length + v.cities.length).toBeGreaterThan(0);
      expect([...objects(v)].filter((o) => inMatch.has(o))).toEqual([]);
    }
  });
  test('createMatch explores around the starting units and cities', () => {
    const s = createMatch({ seed: 1, factions: ['spartans', 'mongols'] });
    expect(s.players[0]!.explored.length).toBeGreaterThan(0);
    expect(s.players[1]!.explored.length).toBeGreaterThan(0);
  });
  test('applyAction refreshes explored for living players only', () => {
    const s = blankMatch({ unexplored: true }); addUnit(s, 'warrior', 0, 0, 0); addUnit(s, 'warrior', 1, 3, 0);
    s.players[1]!.alive = false;
    HANDLERS.endTurn = () => null;
    try {
      const r = applyAction(s, { type: 'endTurn' });
      if (!r.ok) throw new Error(r.reason);
      expect(r.state.players[0]!.explored.length).toBe(7);
      expect(r.state.players[1]!.explored.length).toBe(0);
      expect(s.players[0]!.explored.length).toBe(0);
    } finally { delete HANDLERS.endTurn; }
  });
});

describe('rules 15: one tile farther over explored ground', () => {
  test('a unit sees an explored tile one past its sight, but never reveals an unexplored one there', () => {
    const s = blankMatch({ radius: 5, unexplored: true });
    addUnit(s, 'hoplite', 0, 0, 0);                                    // sight 1
    s.players[0]!.explored = ['0,0', '1,0', '2,0'];                    // 2,0 explored, 0,2 not
    const seen = visibleTiles(s, 0);
    expect(seen.has('1,0')).toBe(true);
    expect(seen.has('2,0')).toBe(true);                                // the ring: explored, two away
    expect(seen.has('0,2')).toBe(false);                               // two away but never explored
    expect(seen.has('3,0')).toBe(false);                               // explored or not, three is too far
    refreshExplored(s, 0);
    expect(s.players[0]!.explored).not.toContain('0,2');               // the ring explores nothing new
  });
  test('an enemy on explored ground one past sight is seen and can be shot', () => {
    const s = blankMatch({ radius: 5 });                               // every tile explored
    addUnit(s, 'catapult', 0, 0, 0);                                   // sight 1, range 3
    const near = addUnit(s, 'warrior', 1, 2, 0); const far = addUnit(s, 'warrior', 1, 0, 3);
    expect(canSeeUnit(s, 0, near)).toBe(true);
    expect(canSeeUnit(s, 0, far)).toBe(false);                         // three away still needs a spotter
    expect(attackTargets(s, s.units[0]!.id)).toEqual(['2,0']);
    s.players[0]!.explored = [];
    expect(canSeeUnit(s, 0, near)).toBe(false);                        // unexplored: plain sight only
  });
  test('a hidden unit is still revealed only from next to it', () => {
    const s = blankMatch({ radius: 5 });
    addUnit(s, 'warrior', 1, 0, 0);
    const scout = addUnit(s, 'scout', 0, 2, 0);
    expect(visibleTiles(s, 1).has('2,0')).toBe(true);
    expect(canSeeUnit(s, 1, scout)).toBe(false);
  });
});
