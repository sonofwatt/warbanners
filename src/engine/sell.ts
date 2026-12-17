import { CONFIG } from './data/config';
import { cityById, removeUnit, tileAt, unitById } from './state';
import { areFoes } from './teams';
import { unitCost } from './training';
import type { Action, Handler, MatchState, Unit } from './types';

// rules 18, Sell: what its owner is paid for a unit: a third of what it costs that owner to train (the mounted discount
// counts), rounded down, and never less than 1 gold. A unit that cannot be bought (a champion, a Sellsword) pays the 1.
// Its health and hero traits change nothing.
export function sellPrice(s: MatchState, u: Unit): number {
  const cost = unitCost(s, u.owner, u.type) ?? 0;
  return Math.max(CONFIG.sell.min, Math.floor(cost / CONFIG.sell.divisor));
}

// Does the unit stand in friendly territory: a tile of a city of its owner's, or of a living ally's?
function onFriendlyLand(s: MatchState, u: Unit): boolean {
  const cityId = tileAt(s, u.pos)?.cityId ?? null;
  const owner = cityId === null ? undefined : cityById(s, cityId)?.owner;
  if (owner === undefined) return false;
  return owner === u.owner || (!areFoes(s, owner, u.owner) && s.players[owner]?.alive === true);
}

// Why the current player cannot sell this unit now, or null when they can. A unit sells only in friendly territory, and
// only in place of its turn: not after it moved or acted, and not on the turn it was trained. A hunkered unit may be sold.
export function sellRefusal(s: MatchState, unitId: unknown): string | null {
  if (!CONFIG.sell.on) return 'unknown action';
  if (typeof unitId !== 'number') return 'bad sale';
  const u = unitById(s, unitId);
  if (u === undefined) return 'no such unit';
  if (u.owner !== s.current) return 'not your unit';
  if (u.fresh) return 'unit is too new';
  if (u.moved || u.acted) return 'unit already acted this turn';
  if (!onFriendlyLand(s, u)) return 'not in friendly territory';
  return null;
}

export function canSell(s: MatchState, unitId: number): boolean {
  return sellRefusal(s, unitId) === null;
}

// The unit leaves the board at once, freeing its tile and its city's room. It did not die: no one is paid a kill for it.
export const sellHandler: Handler<Extract<Action, { type: 'sell' }>> = (s, a, ev) => {
  const refusal = sellRefusal(s, a.unit);
  if (refusal !== null) return refusal;
  const u = unitById(s, a.unit)!;
  const gold = sellPrice(s, u);
  removeUnit(s, u.id);
  s.players[u.owner]!.gold += gold;
  ev.push({ type: 'sold', unit: u.id, gold });
  return null;
};
