import { describe, expect, test } from 'vitest';
import { applyAction, legalActions } from './apply';
import { CONFIG } from './data/config';
import { UNITS } from './data/units';
import { attackOf, attackReach, attackTargets, coverAt, damageFor, guardOf, longShot, strikeDamage } from './combat';
import { reachable } from './movement';
import { unitById } from './state';
import { addCity, addUnit, blankMatch, give, must, setTile } from './testkit';
import type { MatchState, UnitTypeId } from './types';

const end = { type: 'endTurn' } as const;
const move = (unit: number, to: string) => ({ type: 'move', unit, to }) as const;
const attack = (unit: number, target: string) => ({ type: 'attack', unit, target }) as const;

// A plain field map with player 0's city far away at 0,4 and player 1's at 0,-4, so nothing here stands in a city.
// Both players may climb (CONFIG.mountain.tech).
function field(): MatchState {
  const s = blankMatch(); addCity(s, 0, 0, 4); addCity(s, 1, 0, -4);
  for (const p of s.players) if (CONFIG.mountain.tech !== null) p.techs.push(CONFIG.mountain.tech);
  return s;
}

describe('rules 8: ranged units reach farther from a mountain', () => {
  test.each<[UnitTypeId, number]>([['archer', 3], ['horseArcher', 3], ['catapult', 4]])('%s on a mountain reaches %i', (type, reach) => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const u = addUnit(s, type, 0, 0, 0);
    expect(attackReach(s, u)).toBe(reach);
    addUnit(s, 'warrior', 1, reach, 0);
    addUnit(s, 'warrior', 1, -(reach + 1), 0);
    addUnit(s, 'scout', 0, reach - 1, 1);                 // keeps the far target in view
    expect(attackTargets(s, u.id)).toEqual([`${reach},0`]);
  });
  test.each<UnitTypeId>(['archer', 'horseArcher', 'catapult'])('%s off a mountain keeps its normal reach', (type) => {
    for (const terrain of ['field', 'forest'] as const) {
      const s = field();
      setTile(s, 0, 0, { terrain });
      const u = addUnit(s, type, 0, 0, 0);
      expect(attackReach(s, u)).toBe(UNITS[type].range);
      addUnit(s, 'warrior', 1, UNITS[type].range + 1, 0);
      expect(attackTargets(s, u.id)).toEqual([]);
    }
  });
  test('a melee unit on a mountain gets no extra reach', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const u = addUnit(s, 'warrior', 0, 0, 0);
    addUnit(s, 'warrior', 1, 2, 0);
    expect(attackReach(s, u)).toBe(1);
    expect(attackTargets(s, u.id)).toEqual([]);
  });
  test('a blinded ranged unit on a mountain keeps its blinded reach', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const u = addUnit(s, 'archer', 0, 0, 0, { blinded: true });
    addUnit(s, 'warrior', 1, 2, 0);
    expect(attackReach(s, u)).toBe(CONFIG.blindedReach);
    expect(attackTargets(s, u.id)).toEqual([]);
  });
  test('a Catapult that climbed this turn still cannot shoot', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const c = addUnit(s, 'catapult', 0, 0, 0);
    addUnit(s, 'warrior', 1, 4, 0);
    const t = must(applyAction(s, move(c.id, '1,0')));
    expect(attackTargets(t, c.id)).toEqual([]);
  });
});

describe('rules 8: the long shot', () => {
  test('a shot on the extra tile does longShotScale of the damage, rounded, and the forecast agrees', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    const far = addUnit(s, 'warrior', 1, 3, 0);
    expect(longShot(s, a, far)).toBe(true);
    const effAtk = attackOf(s, a);
    const full = damageFor(effAtk, guardOf(s, far, a), coverAt(s, far));
    const cut = Math.max(1, Math.round(full * CONFIG.mountain.longShotScale));
    expect(cut).toBeLessThan(full);
    expect(strikeDamage(s, far, a, effAtk)).toBe(cut);
    const r = applyAction(s, attack(a.id, '3,0'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events[0]).toMatchObject({ type: 'attacked', damage: cut, counter: 0 });
  });
  test('a shot within the normal reach from a mountain does full damage', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    const near = addUnit(s, 'warrior', 1, 2, 0);
    expect(longShot(s, a, near)).toBe(false);
    const effAtk = attackOf(s, a);
    expect(strikeDamage(s, near, a, effAtk)).toBe(damageFor(effAtk, guardOf(s, near, a), coverAt(s, near)));
  });
  test('the cut never takes a hit below 1', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    const wall = addUnit(s, 'defender', 1, 3, 0);
    expect(strikeDamage(s, wall, a, 0.01)).toBe(1);
  });
  test('the counter keeps the normal reach and full damage', () => {
    // An enemy Archer on a mountain three tiles off cannot counter; two tiles off it counters in full, not cut.
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    setTile(s, 3, 0, { terrain: 'mountain' });
    const mine = addUnit(s, 'archer', 0, 0, 0);
    addUnit(s, 'archer', 1, 3, 0);
    const r = must(applyAction(s, attack(mine.id, '3,0')));
    expect(unitById(r, mine.id)!.hp).toBe(UNITS.archer.hp);
    const s2 = field();
    setTile(s2, 2, 0, { terrain: 'mountain' });
    const a2 = addUnit(s2, 'archer', 0, 0, 0);
    addUnit(s2, 'archer', 1, 2, 0);
    const r2 = applyAction(s2, attack(a2.id, '2,0'));
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const ev = r2.events[0] as { counter: number; damage: number };
    const hpAfter = UNITS.archer.hp - ev.damage;
    const cAtk = UNITS.archer.atk * CONFIG.counterFactor * ((hpAfter + UNITS.archer.hp) / (2 * UNITS.archer.hp));
    expect(ev.counter).toBe(damageFor(cAtk, UNITS.archer.def, 1));
  });
});

describe('rules 8: climbing ends the turn', () => {
  test('a step onto a mountain ends the turn: no attack, ability, hunker, capture or item after', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    addUnit(s, 'warrior', 1, 3, 0);
    const t = must(applyAction(s, move(a.id, '1,0')));
    expect(unitById(t, a.id)).toMatchObject({ pos: '1,0', mp: 0, attacks: 0, moved: true, acted: true, turnEnded: true });
    expect(legalActions(t).filter((x) => 'unit' in x && x.unit === a.id)).toEqual([]);
    expect(attackTargets(t, a.id)).toEqual([]);
  });
  test('a Piper that climbs cannot heal after', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const p = addUnit(s, 'piper', 0, 0, 0);
    addUnit(s, 'warrior', 0, 2, 0, { hp: 3 });
    const t = must(applyAction(s, move(p.id, '1,0')));
    expect(legalActions(t).filter((x) => 'unit' in x && x.unit === p.id)).toEqual([]);
  });
  test('rules 18: a unit steps off a mountain one tile only, and may still attack from there', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const h = addUnit(s, 'horseman', 0, 0, 0);
    const opts = reachable(s, h.id);
    expect(Object.keys(opts).sort()).toEqual(['-1,0', '-1,1', '0,-1', '0,1', '1,-1', '1,0']);
    expect(Object.values(opts).every((v) => v === 0)).toBe(true);
    const t = must(applyAction(s, move(h.id, '1,0')));
    expect(unitById(t, h.id)).toMatchObject({ pos: '1,0', mp: 0, attacks: 1, acted: false, turnEnded: true });
    expect(reachable(t, h.id)).toEqual({});
    addUnit(t, 'warrior', 1, 2, 0);
    expect(attackTargets(t, h.id)).toEqual(['2,0']);
    const hit = must(applyAction(t, attack(h.id, '2,0')));
    expect(reachable(hit, h.id)).toEqual({});             // it retreats no farther: the step down took its movement
  });
  test('rules 18: after stepping off, the unit rules still hold: a Piper heals, a Catapult cannot shoot', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const p = addUnit(s, 'piper', 0, 0, 0);
    addUnit(s, 'warrior', 0, 2, 0, { hp: 3 });
    const t = must(applyAction(s, move(p.id, '1,0')));
    expect(legalActions(t)).toContainEqual({ type: 'ability', unit: p.id, ability: 'heal', target: '2,0' });
    const s2 = field();
    setTile(s2, 0, 0, { terrain: 'mountain' });
    const c = addUnit(s2, 'catapult', 0, 0, 0);
    addUnit(s2, 'warrior', 1, 3, 0);
    expect(attackTargets(must(applyAction(s2, move(c.id, '1,0'))), c.id)).toEqual([]);
  });
  test('rules 18: from mountain to mountain is a climb, so it ends the turn', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' }); setTile(s, 1, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    expect(unitById(must(applyAction(s, move(a.id, '1,0'))), a.id)).toMatchObject({ mp: 0, attacks: 0, acted: true, turnEnded: true });
  });
  test('rules 18: a mountain within the movement is climbed as the last step of a move, and never passed over', () => {
    const s = field();
    setTile(s, 2, 0, { terrain: 'mountain' });
    const h = addUnit(s, 'horseman', 0, 0, 0);            // 2 tiles of movement
    expect(reachable(s, h.id)['2,0']).toBe(0);
    expect(unitById(must(applyAction(s, move(h.id, '2,0'))), h.id)).toMatchObject({ pos: '2,0', mp: 0, attacks: 0, turnEnded: true });
    const k = field();
    setTile(k, 1, 0, { terrain: 'mountain' }); setTile(k, 3, 0, { terrain: 'mountain' });
    for (const [q, r] of [[0, 1], [1, -1]] as const) setTile(k, q, r, { terrain: 'water' });
    const kn = addUnit(k, 'knight', 0, 0, 0);
    expect(reachable(k, kn.id)['1,0']).toBe(0);
    expect(reachable(k, kn.id)['2,0']).toBeUndefined();   // the only short way is over the mountain
    const w = addUnit(s, 'warrior', 0, 0, 1);             // 1 tile of movement: a mountain 2 tiles off is out of reach
    expect(reachable(s, w.id)['2,0']).toBeUndefined();
  });
  test('a unit that already moved cannot step off a mountain, and climbs only with a tile of movement left', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    setTile(s, 2, 1, { terrain: 'mountain' });
    const on = addUnit(s, 'horseman', 0, 0, 0, { moved: true });
    expect(reachable(s, on.id)).toEqual({});
    const off = addUnit(s, 'horseman', 0, 1, 1);
    const t = must(applyAction(s, move(off.id, '1,2')));
    expect(reachable(t, off.id)['2,1']).toBe(0);          // rules 18: one tile of its two is left
    unitById(t, off.id)!.mp = 1;                          // half a tile: not within its movement
    expect(Object.keys(reachable(t, off.id))).not.toContain('2,1');
    // a Knight with 6 half-points never passes over a mountain
    const s2 = field();
    setTile(s2, 1, 0, { terrain: 'mountain' });
    const k = addUnit(s2, 'knight', 0, 0, 0);
    const kr = reachable(s2, k.id);
    expect(kr['1,0']).toBe(0);
  });
  test('a hastened rider that stepped off a mountain still cannot move again', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const ha = addUnit(s, 'horseArcher', 0, 0, 0);
    addUnit(s, 'skyCaller', 0, 2, 0);
    addUnit(s, 'horseman', 0, 3, -1);
    const t = must(applyAction(s, move(ha.id, '1,0')));
    expect(legalActions(t).some((x) => x.type === 'ability' && x.ability === 'hasten' && x.target === '3,-1')).toBe(true);
    expect(legalActions(t).some((x) => x.type === 'ability' && x.ability === 'hasten' && x.target === '1,0')).toBe(false);
    // even if extra movement were granted, the turn is over
    unitById(t, ha.id)!.mp = CONFIG.hastenMp;
    expect(reachable(t, ha.id)).toEqual({});
  });
  test('a rider that attacked from a mountain may still step off when its rules allow moving after an attack', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const ha = addUnit(s, 'horseArcher', 0, 0, 0);
    addUnit(s, 'warrior', 1, 3, 0, { hp: 10 });
    const t = must(applyAction(s, attack(ha.id, '3,0')));
    const opts = reachable(t, ha.id);
    expect(opts['-1,0']).toBe(0);
    const t2 = must(applyAction(t, move(ha.id, '-1,0')));
    expect(unitById(t2, ha.id)).toMatchObject({ mp: 0, turnEnded: true });
  });
  test('the turn end wears off when the owner\'s next turn starts', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const a = addUnit(s, 'archer', 0, 0, 0);
    const t = must(applyAction(must(applyAction(must(applyAction(s, move(a.id, '1,0'))), end)), end));
    expect(unitById(t, a.id)).toMatchObject({ turnEnded: false, attacks: 1, moved: false, acted: false });
    expect(Object.keys(reachable(t, a.id)).length).toBeGreaterThan(0);
  });
  test('a move that touches no mountain is unchanged', () => {
    const s = field();
    const w = addUnit(s, 'horseman', 0, 0, 0);
    const t = must(applyAction(s, move(w.id, '1,0')));
    expect(unitById(t, w.id)).toMatchObject({ mp: 2, attacks: 1, acted: false, turnEnded: false });
  });
});

describe('rules 8 and 18: a kill advance onto a mountain ends the turn, one off a mountain the movement', () => {
  test('rules 18: a Knight on a mountain kills, advances off and chains on, but moves no more', () => {
    const s = field();
    setTile(s, 0, 0, { terrain: 'mountain' });
    const k = addUnit(s, 'knight', 0, 0, 0);
    addUnit(s, 'scout', 1, 1, 0, { hp: 1 });
    addUnit(s, 'warrior', 1, 2, 0);                       // a second target next to where it lands
    const r = applyAction(s, attack(k.id, '1,0'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events.map((e) => e.type)).toEqual(expect.arrayContaining(['died', 'advanced']));
    expect(r.events.some((e) => e.type === 'chainEnded')).toBe(false);
    expect(unitById(r.state, k.id)).toMatchObject({ pos: '1,0', attacks: 1, mp: 0, acted: true, turnEnded: true });
    expect(attackTargets(r.state, k.id)).toEqual(['2,0']);
    expect(reachable(r.state, k.id)).toEqual({});
  });
  test('a Knight kills a unit on a mountain and advances onto it: its turn ends, and the paid momentum stays paid', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const k = addUnit(s, 'knight', 0, 0, 0);
    addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
    addUnit(s, 'warrior', 1, 2, 0);
    const r = must(applyAction(s, attack(k.id, '1,0')));
    expect(unitById(r, k.id)).toMatchObject({
      pos: '1,0', attacks: 0, mp: 0, acted: true, turnEnded: true,
      momentum: CONFIG.momentum.start.knight! - CONFIG.momentum.price.warrior,
    });
    expect(attackTargets(r, k.id)).toEqual([]);
  });
  test('a Horseman that kills onto a mountain cannot retreat after', () => {
    const s = field();
    setTile(s, 1, 0, { terrain: 'mountain' });
    const h = addUnit(s, 'horseman', 0, 0, 0);
    addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
    const r = must(applyAction(s, attack(h.id, '1,0')));
    expect(unitById(r, h.id)).toMatchObject({ pos: '1,0', mp: 0, turnEnded: true });
    expect(reachable(r, h.id)).toEqual({});
  });
  test('a field to field advance is unchanged: the Knight chains on', () => {
    const s = field();
    const k = addUnit(s, 'knight', 0, 0, 0);
    addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
    addUnit(s, 'warrior', 1, 2, 0);
    const r = must(applyAction(s, attack(k.id, '1,0')));
    expect(unitById(r, k.id)).toMatchObject({ pos: '1,0', attacks: 1, turnEnded: false });
    expect(attackTargets(r, k.id)).toEqual(['2,0']);
  });
});

// rules 8: climbing must be researched. A unit steps onto a mountain only once its owner has CONFIG.mountain.tech.
describe('rules 8: climbing needs CONFIG.mountain.tech', () => {
  const tech = CONFIG.mountain.tech!;
  const bare = () => { const s = field(); for (const p of s.players) p.techs = p.techs.filter((t) => t !== tech); return s; };
  test('a tech is set (read only from CONFIG.mountain.tech)', () => {
    expect(tech).not.toBeNull();
  });
  test('without it a mountain is not enterable by a move; with it the climb is offered', () => {
    const s = bare(); setTile(s, 1, 0, { terrain: 'mountain' });
    const w = addUnit(s, 'warrior', 0, 0, 0);
    expect(reachable(s, w.id)['1,0']).toBeUndefined();
    expect(applyAction(s, move(w.id, '1,0')).ok).toBe(false);
    expect(legalActions(s).some((a) => a.type === 'move' && a.to === '1,0')).toBe(false);
    give(s, 0, tech);
    expect(reachable(s, w.id)['1,0']).toBe(0);
    expect(applyAction(s, move(w.id, '1,0')).ok).toBe(true);
  });
  test('stepping off a mountain needs no tech', () => {
    const s = bare(); setTile(s, 0, 0, { terrain: 'mountain' });
    const w = addUnit(s, 'warrior', 0, 0, 0);
    expect(reachable(s, w.id)['1,0']).toBe(0);
    expect(unitById(must(applyAction(s, move(w.id, '1,0'))), w.id)!.pos).toBe('1,0');
  });
  test('without it a kill advance does not climb: the attack happens, the killer stays put', () => {
    const s = bare(); setTile(s, 1, 0, { terrain: 'mountain' });
    const w = addUnit(s, 'warrior', 0, 0, 0); addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
    const r = applyAction(s, attack(w.id, '1,0'));
    expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.events.some((e) => e.type === 'died')).toBe(true);
    expect(r.events.some((e) => e.type === 'advanced')).toBe(false);
    expect(unitById(r.state, w.id)!.pos).toBe('0,0');
    give(s, 0, tech);
    const t = must(applyAction(s, attack(w.id, '1,0')));
    expect(unitById(t, w.id)!.pos).toBe('1,0');
  });
  test('a mountain the owner cannot climb is still no bar to a kill advance onto a field', () => {
    const s = bare(); const w = addUnit(s, 'warrior', 0, 0, 0); addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
    expect(unitById(must(applyAction(s, attack(w.id, '1,0'))), w.id)!.pos).toBe('1,0');
  });
});
