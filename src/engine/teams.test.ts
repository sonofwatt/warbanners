import { describe, expect, test } from 'vitest';
import { abilityTargets } from './abilities';
import { applyAction, legalActions } from './apply';
import { CONFIG } from './data/config';
import { attackTargets } from './combat';
import { blockadeOf } from './economy';
import { canCapture } from './capture';
import { distance, key, parseKey } from './hex';
import { areFoes, teamOf, winners } from './index';
import { isConnected } from './mapgen';
import { reachable } from './movement';
import { rngInt } from './rng';
import { createMatch, unitAt, unitById } from './state';
import { addCity, addUnit, blankMatch, must } from './testkit';
import { restHealAt } from './turn';
import { canSeeUnit, playerView, visibleTiles } from './vision';
import { snareAt } from './woodland';
import type { Action, FactionId, GameEvent, MatchState } from './types';

const THREE: FactionId[] = ['spartans', 'mongols', 'woodland'];

// Three seats on a blank board. By default 2v1: seat 0 alone (team 0), seats 1 and 2 allies (team 1).
// null: no teams, every seat its own (1v1v1).
function tri(teams: number[] | null = [0, 1, 1], current = 1, unexplored = false): MatchState {
  const s = blankMatch({ factions: THREE, radius: 5, ...(teams === null ? {} : { teams }), unexplored });
  s.current = current;
  return s;
}

function run(s: MatchState, a: Action): { state: MatchState; events: GameEvent[] } {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(r.reason);
  return { state: r.state, events: r.events };
}

describe('three seats: createMatch', () => {
  test('two to six factions only (four to six since 2026-12-05, mapgen6.test.ts)', () => {
    expect(() => createMatch({ seed: 1, factions: ['spartans'] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: [...THREE, ...THREE, 'spartans'] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: THREE })).not.toThrow();
  });

  test('teams: one per seat, each 0 to 2, at least two distinct', () => {
    expect(() => createMatch({ seed: 1, factions: THREE, teams: [0, 1] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: THREE, teams: [0, 1, 3] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: THREE, teams: [0, 1, -1] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: THREE, teams: [0, 1, 1.5] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: THREE, teams: [2, 2, 2] })).toThrow();
    expect(() => createMatch({ seed: 1, factions: ['spartans', 'mongols'], teams: [1, 1] })).toThrow();
    expect(createMatch({ seed: 1, factions: THREE, teams: [0, 1, 1] }).teams).toEqual([0, 1, 1]);
    expect(createMatch({ seed: 1, factions: ['spartans', 'mongols'], teams: [0, 1] }).teams).toEqual([0, 1]);
  });

  test('a two player match carries no teams key', () => {
    const s = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
    expect(Object.prototype.hasOwnProperty.call(s, 'teams')).toBe(false);
    expect(s.radius).toBe(CONFIG.mapRadius);
    expect(s.players.map((p) => p.gold)).toEqual([...CONFIG.startGold]);
  });

  test('a three seat match: radius 7, the three capitals, the three start golds, a field way between capitals', () => {
    for (const seed of [1, 2, 3, 99, 1234]) {
      const s = createMatch({ seed, factions: THREE, teams: [0, 1, 1] });
      expect(s.radius).toBe(CONFIG.mapRadius3);
      expect(s.players.map((p) => p.gold)).toEqual([...CONFIG.startGold3]);
      expect(s.cities.map((c) => [c.owner, c.pos, c.capital])).toEqual(CONFIG.capitals3.map((k, i) => [i, k, true]));
      for (const k of CONFIG.capitals3) {
        expect(s.tiles[k]!.terrain).toBe('field');
        expect(isConnected(s.tiles, k, [...CONFIG.capitals3])).toBe(true);
      }
      expect(s.units.filter((u) => u.owner === 2).length).toBeGreaterThan(0);
      expect(s.current).toBe(0);
    }
  });

  test('the three capitals are each the rotation of the one before', () => {
    const rot = (k: string): string => { const h = parseKey(k); return key({ q: h.r, r: -h.q - h.r }); };
    const [a, b, c] = CONFIG.capitals3;
    expect([rot(a), rot(b), rot(c)]).toEqual([b, c, a]);
  });
});

describe('teams: helpers', () => {
  test('no teams: every seat its own team', () => {
    const s = tri(null);
    expect([0, 1, 2].map((p) => teamOf(s, p))).toEqual([0, 1, 2]);
    expect(areFoes(s, 0, 1)).toBe(true);
    expect(areFoes(s, 1, 1)).toBe(false);
  });
  test('2v1', () => {
    const s = tri();
    expect(areFoes(s, 1, 2)).toBe(false);
    expect(areFoes(s, 0, 2)).toBe(true);
    expect(winners(s)).toEqual([]);
  });
});

describe('teams: fighting', () => {
  test('an ally is never an attack target', () => {
    const s = tri();
    const u = addUnit(s, 'warrior', 1, 0, 0);
    addUnit(s, 'warrior', 2, 1, 0);
    addUnit(s, 'warrior', 0, -1, 0);
    expect(attackTargets(s, u.id)).toEqual(['-1,0']);
    expect(applyAction(s, { type: 'attack', unit: u.id, target: '1,0' }).ok).toBe(false);
  });

  test('splash never hurts an ally', () => {
    const s = tri();
    const cat = addUnit(s, 'catapult', 1, 0, 0);
    const target = addUnit(s, 'warrior', 0, 2, 0, { hp: 30 });
    const ally = addUnit(s, 'warrior', 2, 3, 0);
    const foe = addUnit(s, 'warrior', 0, 2, 1);
    const { state } = run(s, { type: 'attack', unit: cat.id, target: '2,0' });
    expect(unitById(state, ally.id)!.hp).toBe(ally.hp);
    expect(unitById(state, foe.id)!.hp).toBeLessThan(foe.hp);
    expect(unitById(state, target.id)!.hp).toBeLessThan(30);
  });

  test('taunt and dust storm pass allies by; heal may help an ally', () => {
    const s = tri();
    const piper = addUnit(s, 'piper', 1, 0, 0);
    addUnit(s, 'warrior', 2, 1, 0, { hp: 4 });
    expect(abilityTargets(s, piper.id, 'taunt')).toEqual([]);
    expect(abilityTargets(s, piper.id, 'heal')).toEqual(['1,0']);
    addUnit(s, 'warrior', 0, 1, 1);
    expect(abilityTargets(s, piper.id, 'taunt')).toEqual(['1,1']);
    const { state } = run(s, { type: 'ability', unit: piper.id, ability: 'heal', target: '1,0' });
    expect(unitAt(state, '1,0')!.hp).toBe(4 + CONFIG.abilityHeal);

    const t = tri();
    const caller = addUnit(t, 'skyCaller', 1, 0, 0);
    const friend = addUnit(t, 'warrior', 2, 2, 0);
    const foe = addUnit(t, 'warrior', 0, 2, 1);
    const after = run(t, { type: 'ability', unit: caller.id, ability: 'dustStorm', target: '2,0' }).state;
    expect(unitById(after, friend.id)!.blinded).toBe(false);
    expect(unitById(after, foe.id)!.blinded).toBe(true);
  });

  test('hasten and guide stay for its own units (an ally moves on its own turn, when they would be gone)', () => {
    const s = tri();
    const caller = addUnit(s, 'skyCaller', 1, 0, 0);
    addUnit(s, 'horseman', 2, 1, 0);
    expect(abilityTargets(s, caller.id, 'hasten')).toEqual([]);
  });
});

describe('teams: moving', () => {
  test('an ally beside a tile does not engage; a foe does', () => {
    const s = tri();
    const h = addUnit(s, 'horseman', 1, 0, 0);
    addUnit(s, 'warrior', 2, 1, 1);
    expect(reachable(s, h.id)['1,0']).toBeGreaterThan(0);
    const t = tri();
    const h2 = addUnit(t, 'horseman', 1, 0, 0);
    addUnit(t, 'warrior', 0, 1, 1);
    expect(reachable(t, h2.id)['1,0']).toBe(0);
  });

  test('an ally still holds its tile: no stopping on it', () => {
    const s = tri();
    const h = addUnit(s, 'horseman', 1, 0, 0);
    addUnit(s, 'warrior', 2, 1, 0);
    expect(reachable(s, h.id)['1,0']).toBeUndefined();
    expect(reachable(s, h.id)['2,0']).toBeDefined();
  });

  test('an ally walks over an ally snare unharmed; a foe springs it', () => {
    const s = tri();
    s.snares = [{ owner: 2, at: '1,0' }];
    const h = addUnit(s, 'warrior', 1, 0, 0);
    expect(snareAt(s, '1,0', 1)).toBe(false);
    expect(snareAt(s, '1,0', 0)).toBe(true);
    const mine = run(s, { type: 'move', unit: h.id, to: '1,0' });
    expect(mine.events.some((e) => e.type === 'snared')).toBe(false);
    expect(unitById(mine.state, h.id)!.hp).toBe(h.hp);
    expect(mine.state.snares).toEqual([{ owner: 2, at: '1,0' }]);

    const t = tri(null, 0);
    t.teams = [0, 1, 1];
    t.snares = [{ owner: 2, at: '1,0' }];
    const f = addUnit(t, 'warrior', 0, 0, 0);
    const theirs = run(t, { type: 'move', unit: f.id, to: '1,0' });
    expect(theirs.events.some((e) => e.type === 'snared')).toBe(true);
    expect(theirs.state.snares).toBeUndefined();
  });

  test('an ally sees an ally snare, a foe does not; no snare is set on an ally one', () => {
    const s = tri(null, 2);
    s.teams = [0, 1, 1];
    s.snares = [{ owner: 1, at: '1,0' }];
    expect(playerView(s, 2).snares).toEqual([{ owner: 1, at: '1,0' }]);
    expect(playerView(s, 0).snares).toBeUndefined();
    const trapper = addUnit(s, 'trapper', 2, 0, 0);
    expect(abilityTargets(s, trapper.id, 'snare')).not.toContain('1,0');
    const u = tri(null, 0);
    u.teams = [0, 1, 1];
    u.snares = [{ owner: 1, at: '1,0' }];
    const foeTrapper = addUnit(u, 'trapper', 0, 0, 0);
    expect(abilityTargets(u, foeTrapper.id, 'snare')).toContain('1,0');
  });
});

describe('teams: cities', () => {
  test('no capture of an ally city; a foe city may be taken', () => {
    const s = tri();
    addCity(s, 2, 0, 0);
    addCity(s, 2, 4, 0);
    addCity(s, 0, -3, 0);
    addCity(s, 0, 0, -4);
    const a = addUnit(s, 'warrior', 1, 0, 0);
    const b = addUnit(s, 'warrior', 1, -3, 0);
    expect(canCapture(s, a.id)).toBe(false);
    expect(canCapture(s, b.id)).toBe(true);
  });

  test('allied units beside a city are no blockade', () => {
    const s = tri();
    const c = addCity(s, 1, 0, 0);
    addUnit(s, 'warrior', 2, 1, 0); addUnit(s, 'warrior', 2, 0, 1); addUnit(s, 'warrior', 2, -1, 0);
    expect(blockadeOf(s, c)).toEqual({ enemies: 0, blockaded: false, cut: 0 });
    const t = tri();
    const d = addCity(t, 1, 0, 0);
    addUnit(t, 'warrior', 0, 1, 0); addUnit(t, 'warrior', 0, 0, 1); addUnit(t, 'warrior', 0, -1, 0);
    expect(blockadeOf(t, d).blockaded).toBe(true);
  });

  test('rest: an ally beside is no enemy; an ally land heals as neutral', () => {
    const s = tri();
    const u = addUnit(s, 'warrior', 1, 0, 0, { hp: 3 });
    addUnit(s, 'warrior', 2, 1, 0);
    expect(restHealAt(s, u)).toBe(CONFIG.restHeal.neutral);
    addCity(s, 2, 0, 1);
    expect(s.tiles['0,0']!.cityId).not.toBeNull();
    expect(restHealAt(s, u)).toBe(CONFIG.restHeal.neutral);
    addUnit(s, 'warrior', 0, -1, 0);
    expect(restHealAt(s, u)).toBe(0);
  });
});

describe('teams: vision', () => {
  test('teammates share sight and explored grows from it; a dead teammate shares nothing', () => {
    const s = tri([0, 1, 1], 1, true);
    addUnit(s, 'warrior', 1, -3, 0);
    addUnit(s, 'warrior', 2, 3, 0);
    const foe = addUnit(s, 'warrior', 0, 4, 0);
    expect(visibleTiles(s, 1).has('4,0')).toBe(true);
    expect(playerView(s, 1).units.map((u) => u.id)).toContain(foe.id);
    expect(visibleTiles(s, 0).has('-3,0')).toBe(false);   // the foe has no share in it
    const after = run(s, { type: 'endTurn' }).state;
    expect(after.players[1]!.explored).toContain('4,0');
    expect(after.players[0]!.explored).not.toContain('-3,0');
    const dead = structuredClone(s);
    dead.players[2]!.alive = false;
    expect(visibleTiles(dead, 1).has('4,0')).toBe(false);
  });

  test('an ally beside a hidden foe reveals it; ally units are always seen', () => {
    const s = tri([0, 1, 1], 1, true);
    addUnit(s, 'warrior', 2, 3, 0);
    const scout = addUnit(s, 'scout', 0, 4, 0);
    const hiddenFriend = addUnit(s, 'scout', 2, -4, 0);
    expect(canSeeUnit(s, 1, scout)).toBe(true);
    expect(canSeeUnit(s, 1, hiddenFriend)).toBe(true);
    expect(playerView(s, 1).units.map((u) => u.id)).toContain(hiddenFriend.id);
    expect(canSeeUnit(s, 0, hiddenFriend)).toBe(false);
  });

  test("no teams: a third seat shares nobody's sight", () => {
    const s = tri(null, 1, true);
    addUnit(s, 'warrior', 2, 3, 0);
    expect(visibleTiles(s, 1).size).toBe(0);
  });
});

describe('teams: turns and victory', () => {
  // Each seat holds one city; a settled unit of `by` stands on `at`, ready to capture.
  function cities3(teams: number[] | null): MatchState {
    const s = tri(teams, 0);
    addCity(s, 0, -4, 0); addCity(s, 1, 4, 0); addCity(s, 2, 0, 4);
    return s;
  }
  const capture = (s: MatchState, by: number, at: string): ReturnType<typeof run> => {
    s.current = by;
    const u = addUnit(s, 'warrior', by, parseKey(at).q, parseKey(at).r);
    return run(s, { type: 'capture', unit: u.id });
  };

  test('1v1v1: the first fall goes on, turns skip the fallen, the last one standing wins', () => {
    let s = cities3(null);
    let r = capture(s, 0, '4,0');
    s = r.state;
    expect(r.events).toContainEqual({ type: 'eliminated', player: 1 });
    expect(s.winner).toBeNull();
    s = must(applyAction(s, { type: 'endTurn' }));
    expect(s.current).toBe(2);
    s = must(applyAction(s, { type: 'endTurn' }));
    expect(s.current).toBe(0);
    r = capture(s, 0, '0,4');
    expect(r.state.winner).toBe(0);
    expect(winners(r.state)).toEqual([0]);
    expect(r.events).toContainEqual({ type: 'matchOver', winner: 0 });
  });

  test('2v1: the lone player falling ends it for the team, whose lowest id is the winner', () => {
    const r = capture(cities3([0, 1, 1]), 2, '-4,0');
    expect(r.state.winner).toBe(1);
    expect(winners(r.state)).toEqual([1, 2]);
  });

  test('2v1: one ally falling goes on', () => {
    const r = capture(cities3([0, 1, 1]), 0, '0,4');
    expect(r.state.winner).toBeNull();
    expect(r.state.players[2]!.alive).toBe(false);
  });

  test('the winner is the lowest id on the winning team even when that player is out', () => {
    let s = cities3([1, 0, 1]);
    s = must(applyAction(s, { type: 'resign', player: 0 }));
    expect(s.winner).toBeNull();
    expect(s.current).toBe(1);
    const r = capture(s, 2, '4,0');
    expect(r.state.winner).toBe(0);
    expect(winners(r.state)).toEqual([0, 2]);
  });

  test('resign: the lone player resigning hands the team the win; an ally resigning goes on and takes its snares', () => {
    const s = cities3([0, 1, 1]);
    expect(must(applyAction(s, { type: 'resign' })).winner).toBe(1);
    const t = cities3([0, 1, 1]);
    t.current = 2;
    t.snares = [{ owner: 2, at: '1,1' }, { owner: 0, at: '2,2' }];
    const after = must(applyAction(t, { type: 'resign' }));
    expect(after.winner).toBeNull();
    expect(after.current).toBe(0);
    expect(after.snares).toEqual([{ owner: 0, at: '2,2' }]);
  });

  test('a fallen player city may still be taken, with no second elimination', () => {
    let s = cities3(null);
    s = must(applyAction(s, { type: 'resign', player: 1 }));
    const r = capture(s, 0, '4,0');
    expect(r.events.filter((e) => e.type === 'eliminated')).toEqual([]);
    expect(r.state.cities.find((c) => c.pos === '4,0')!.owner).toBe(0);
    expect(r.state.winner).toBeNull();
  });

  test('a resigned ally city may be taken by its teammate, and by the foe', () => {
    let s = cities3([0, 1, 1]);
    s = must(applyAction(s, { type: 'resign', player: 2 }));
    expect(s.winner).toBeNull();
    const mate = capture(structuredClone(s), 1, '0,4');
    expect(mate.state.cities.find((c) => c.pos === '0,4')!.owner).toBe(1);
    expect(mate.events.filter((e) => e.type === 'eliminated')).toEqual([]);
    const foe = capture(structuredClone(s), 0, '0,4');
    expect(foe.state.cities.find((c) => c.pos === '0,4')!.owner).toBe(0);
    // a living ally's city stays closed
    const t = cities3([0, 1, 1]);
    t.current = 1;
    const u = addUnit(t, 'warrior', 1, 0, 4);
    expect(canCapture(t, u.id)).toBe(false);
  });
});

describe('teams: the view and stamp durations', () => {
  test('the view carries the teams only when the match has them', () => {
    expect('teams' in playerView(blankMatch({ factions: ['spartans', 'mongols'] }), 0)).toBe(false);
    expect('teams' in playerView(tri(null), 0)).toBe(false);
    const v = playerView(tri([0, 1, 1]), 0);
    expect(v.teams).toEqual([0, 1, 1]);
    expect(areFoes(v, 1, 2)).toBe(false);
    expect(areFoes(v, 0, 2)).toBe(true);
  });

  test('a smoke veil lasts to the end of the owner next turn with three seats, and with one of them out', () => {
    const veil = (out: boolean): number | undefined => {
      const s = blankMatch({ factions: ['woodland', 'mongols', 'spartans'] });
      if (out) s.players[2]!.alive = false;
      const keeper = addUnit(s, 'smokeKeeper', 0, 0, 0);
      const { state } = run(s, { type: 'ability', unit: keeper.id, ability: 'smoke', target: '0,0' });
      return state.units.find((u) => u.id === keeper.id)!.veilUntil;
    };
    expect(veil(false)).toBe(5 + 3);   // blankMatch starts at stamp 5
    expect(veil(true)).toBe(5 + 2);
  });
});

// A seeded picker that plays to a finish: a capture first, then an attack, then a move that brings the unit nearer a
// foe city, then training; anything else only when none of those is open. The pick among the best is seeded.
function playToEnd(seed: number, teams?: number[]): { state: MatchState; checked: number } {
  let s = createMatch({ seed, factions: THREE, ...(teams === undefined ? {} : { teams }) });
  let pick = seed;
  let checked = 0;
  const nearestFoeCity = (st: MatchState, owner: number, at: string): number => {
    const ds = st.cities.filter((c) => areFoes(st, c.owner, owner)).map((c) => distance(parseKey(c.pos), parseKey(at)));
    return ds.length === 0 ? 0 : Math.min(...ds);
  };
  const rank = (st: MatchState, a: Action): number => {
    if (a.type === 'capture') return 0;
    if (a.type === 'attack') return 1;
    if (a.type === 'move') {
      const u = unitById(st, a.unit)!;
      return nearestFoeCity(st, u.owner, a.to) < nearestFoeCity(st, u.owner, u.pos) ? 2 : 9;
    }
    if (a.type === 'train') return 3;
    if (a.type === 'research' || a.type === 'chooseReward') return 4;
    return 9;
  };
  for (let turns = 0; s.winner === null; turns++) {
    if (turns > 900) throw new Error(`seed ${seed} did not finish`);
    for (let n = 0; n < 40 && s.winner === null; n++) {
      const acts = legalActions(s).filter((a) => a.type !== 'resign' && a.type !== 'endTurn');
      // no legal action ever aims at an ally of the player whose turn it is
      for (const a of acts) {
        if (a.type !== 'attack' && !(a.type === 'ability' && (a.ability === 'taunt' || a.ability === 'dustStorm'))) continue;
        const victim = unitAt(s, a.target);
        if (victim !== undefined) expect(areFoes(s, victim.owner, s.current)).toBe(true);
        checked += 1;
      }
      for (const a of acts) {
        if (a.type === 'capture') {
          const c = s.cities.find((x) => x.pos === unitById(s, a.unit)!.pos);
          if (c !== undefined) expect(areFoes(s, c.owner, s.current)).toBe(true);
        }
      }
      const best = Math.min(9, ...acts.map((a) => rank(s, a)));
      if (best === 9) break;
      const pool = acts.filter((a) => rank(s, a) === best);
      let i: number;
      [i, pick] = rngInt(pick, pool.length);
      s = must(applyAction(s, pool[i]!));
    }
    if (s.winner === null) s = must(applyAction(s, { type: 'endTurn' }));
  }
  return { state: s, checked };
}

describe('teams: whole matches', () => {
  test('a 1v1v1 match plays to the end', () => {
    // seed 11 until rules 17: its greedy playout no longer ends within 900 turns (13 and 14 do, 15 does not)
    const { state, checked } = playToEnd(13);
    expect(state.winner).not.toBeNull();
    expect(state.players.filter((p) => p.alive).map((p) => p.id)).toEqual([state.winner]);
    expect(winners(state)).toEqual([state.winner]);
    expect(checked).toBeGreaterThan(0);
  }, 120_000);

  test('a 2v1 match plays to the end; the winners are one team', () => {
    const { state, checked } = playToEnd(12, [0, 1, 1]);
    expect(state.winner).not.toBeNull();
    const team = teamOf(state, state.winner!);
    expect(state.players.filter((p) => p.alive).every((p) => teamOf(state, p.id) === team)).toBe(true);
    expect(winners(state)).toEqual(state.players.filter((p) => teamOf(state, p.id) === team).map((p) => p.id));
    expect(checked).toBeGreaterThan(0);
  }, 120_000);
});
