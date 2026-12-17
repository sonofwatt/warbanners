import { expect, test } from 'vitest';
import { applyAction, legalActions } from './apply';
import { UNITS } from './data/units';
import { sellPrice } from './sell';
import { unitById } from './state';
import { addCity, addUnit, blankMatch, must } from './testkit';
import { unitsOf } from './training';
import type { Action, MatchState, UnitTypeId } from './types';

// Rules 18, Sell (David, 2026-12-16): a third of the purchase price or 1 gold, whichever is greater.
const sell = (unit: number) => ({ type: 'sell', unit }) as const;
const why = (s: MatchState, a: Action): string => { const r = applyAction(s, a); return r.ok ? 'ok' : r.reason; };

function field(): MatchState {
  const s = blankMatch(); addCity(s, 0, 0, 0); addCity(s, 1, 3, 0);
  return s;
}

test('the price is a third of the cost rounded down, at least 1, whatever the health', () => {
  const s = field();
  const price = (t: UnitTypeId, hp = 1) => sellPrice(s, addUnit(s, t, 0, -1, 0, { hp }));
  expect([price('warrior'), price('spearman'), price('hoplite'), price('swordsman'), price('knight'), price('catapult')]).toEqual([1, 1, 1, 1, 2, 2]);
  expect([price('kingsGuard'), price('sellsword')]).toEqual([1, 1]);   // no price to take a third of
  for (const t of Object.keys(UNITS) as UnitTypeId[]) expect(price(t)).toBeGreaterThanOrEqual(1);
});

test('the mounted discount counts: a Mongol Knight is priced on what the Mongols pay', () => {
  const s = field();
  const p = s.players.findIndex((x) => x.faction === 'mongols');
  expect(sellPrice(s, addUnit(s, 'knight', p, -1, 0))).toBe(1);   // 5 gold, not 6
});

test('a sale pays the owner, takes the unit off the board and frees its city room; no one is paid a kill', () => {
  const s = field();
  const u = addUnit(s, 'knight', 0, -1, 0, { home: s.cities[0]!.id });
  const gold = s.players[0]!.gold, held = unitsOf(s, s.cities[0]!.id);
  expect(legalActions(s)).toContainEqual(sell(u.id));
  const r = applyAction(s, sell(u.id));
  if (!r.ok) throw new Error(r.reason);
  expect(r.events).toEqual([{ type: 'sold', unit: u.id, gold: 2 }]);
  expect(unitById(r.state, u.id)).toBeUndefined();
  expect(r.state.players[0]!.gold).toBe(gold + 2);
  expect(unitsOf(r.state, s.cities[0]!.id)).toBe(held - 1);
  expect(why(r.state, sell(u.id))).toBe('no such unit');
});

test('refused for a rival, a new unit, and one that moved or acted; a hunkered unit sells', () => {
  const s = field();
  const theirs = addUnit(s, 'warrior', 1, 3, -1);
  const fresh = addUnit(s, 'warrior', 0, -1, 0, { fresh: true });
  const moved = addUnit(s, 'warrior', 0, -1, 1, { moved: true });
  const acted = addUnit(s, 'warrior', 0, 0, -1, { acted: true });
  const dug = addUnit(s, 'warrior', 0, 1, -1, { hunkered: true });
  expect(why(s, sell(theirs.id))).toBe('not your unit');
  expect(why(s, sell(fresh.id))).toBe('unit is too new');
  expect(why(s, sell(moved.id))).toBe('unit already acted this turn');
  expect(why(s, sell(acted.id))).toBe('unit already acted this turn');
  expect(why(s, { type: 'sell', unit: 'x' } as unknown as Action)).toBe('bad sale');
  expect(legalActions(s).filter((a) => a.type === 'sell')).toEqual([sell(dug.id)]);
  expect(applyAction(s, sell(dug.id))).toMatchObject({ ok: true, events: [{ type: 'sold', unit: dug.id, gold: 1 }] });
});

test('selling the last unit does not lose the match', () => {
  const s = field();
  const u = addUnit(s, 'warrior', 0, -1, 0);
  const t = must(applyAction(s, sell(u.id)));
  expect([t.winner, t.players[0]!.alive]).toEqual([null, true]);
});

test('only friendly territory: a unit sells on its owner\'s land or an ally\'s, never on neutral or enemy land', () => {
  const s = field();
  const home = addUnit(s, 'warrior', 0, -1, 0);
  const away = addUnit(s, 'warrior', 0, -3, 0);
  const abroad = addUnit(s, 'warrior', 0, 3, -1);
  expect(why(s, sell(home.id))).toBe('ok');
  expect(why(s, sell(away.id))).toBe('not in friendly territory');
  expect(why(s, sell(abroad.id))).toBe('not in friendly territory');
  expect(legalActions(s).filter((a) => a.type === 'sell')).toEqual([sell(home.id)]);
});

test('an ally\'s land counts while that ally is in the match, and a foe\'s never does', () => {
  const s = blankMatch({ factions: ['spartans', 'mongols', 'woodland'], teams: [0, 1, 0] });
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3); addCity(s, 2, 3, 0);
  const guest = addUnit(s, 'warrior', 0, 3, -1);
  const raider = addUnit(s, 'warrior', 0, 1, -3);
  expect(why(s, sell(guest.id))).toBe('ok');
  expect(why(s, sell(raider.id))).toBe('not in friendly territory');
  s.players[2]!.alive = false;   // resigned: its land is no ally's any more, as for a capture
  expect(why(s, sell(guest.id))).toBe('not in friendly territory');
});
