import { applyAction, areFoes, createMatch } from '../engine';
import type { Action, GameEvent, MatchSettings, MatchState, PlayerId } from '../engine';
import { roundOf } from './record';
import type { MatchRecord } from './record';

// One side's numbers for one match. `taken` is the damage the others dealt to this side.
export interface Tally { dealt: number; taken: number; kills: number; deaths: number; cities: number; heroes: number; treasures: number }
export interface MatchTallies { tallies: Tally[]; rounds: number; winner: PlayerId | null; alive: boolean[] }   // tallies and alive: one per seat

export const emptyTally = (): Tally => ({ dealt: 0, taken: 0, kills: 0, deaths: 0, cities: 0, heroes: 0, treasures: 0 });

// Replays a match from its settings and counts the engine's own events for each seat. Owners are read from the state
// before each action, since a unit that dies is gone after it. A refused action ends the count: the match stopped there.
export function matchTallies(settings: MatchSettings, actions: readonly Action[]): MatchTallies {
  const t: Tally[] = settings.factions.map(() => emptyTally());
  let s: MatchState = createMatch(settings);
  for (const a of actions) {
    const r = applyAction(s, a);
    if (!r.ok) break;
    tallyStep(t, s, r.state, r.events);
    s = r.state;
  }
  return { tallies: t, rounds: roundOf(s), winner: s.winner, alive: s.players.map(p => p.alive) };
}

// One action's events added to the counts. Damage dealt is taken by the side it hit. With two seats "the other side"
// is always the one seat left; with three, the killer of a unit is the side acting, or (a counter or a snare on its
// own turn) the side it fought or whose snare it found.
export function tallyStep(t: Tally[], before: MatchState, after: MatchState, events: readonly GameEvent[]): void {
  const side = (p: PlayerId): Tally | undefined => t[p];
  const ownerOf = (id: number): PlayerId =>
    before.units.find(u => u.id === id)?.owner ?? after.units.find(u => u.id === id)?.owner ?? before.current;
  const snareOwner = (at: string, unitOwner: PlayerId): PlayerId | null => {
    const found = before.snares?.find(n => n.at === at && areFoes(before, n.owner, unitOwner))?.owner;
    if (found !== undefined) return found;
    return t.length === 2 ? (unitOwner === 0 ? 1 : 0) : null;
  };
  const deal = (by: PlayerId | null, to: PlayerId, n: number): void => {
    if (by !== null) { const d = side(by); if (d !== undefined) d.dealt += n; }
    const h = side(to); if (h !== undefined) h.taken += n;
  };
  let fought: PlayerId | null = null;     // the side the acting side fought this action, for a death on its own turn
  for (const e of events) {
    switch (e.type) {
      case 'attacked': {
        const atk = ownerOf(e.unit);
        const def = ownerOf(e.target);
        deal(atk, def, e.damage);
        deal(def, atk, e.counter);
        if (fought === null) fought = atk === before.current ? def : atk;
        break;
      }
      case 'splashed': deal(before.current, ownerOf(e.target), e.damage); break;
      // rules 11: a snare's damage is dealt by its owner
      case 'snared': {
        const victim = ownerOf(e.unit);
        const by = snareOwner(e.at, victim);
        deal(by, victim, e.damage);
        if (fought === null && by !== null) fought = by;
        break;
      }
      case 'died': {
        const owner = ownerOf(e.unit);
        const killer = owner !== before.current ? before.current : fought ?? (t.length === 2 ? (owner === 0 ? 1 : 0) : null);
        const dead = side(owner); if (dead !== undefined) dead.deaths += 1;
        if (killer !== null && killer !== owner) { const k = side(killer); if (k !== undefined) k.kills += 1; }
        break;
      }
      case 'captured': { const c = side(e.by); if (c !== undefined) c.cities += 1; break; }
      case 'heroTrait': if (e.hero) { const h = side(ownerOf(e.unit)); if (h !== undefined) h.heroes += 1; } break;
      case 'treasure': { const c = side(before.current); if (c !== undefined) c.treasures += 1; break; }
      default: break;
    }
  }
}

// The last few counts, by match and length, so the end of a match is replayed once for both the stats and the result
// screen, and an online result redrawn on every session update is not replayed again.
const CACHE_SIZE = 4;
const cache = new Map<string, MatchTallies>();
export function cachedTallies(record: MatchRecord): MatchTallies {
  const key = `${record.id}@${record.createdAt}#${record.actions.length}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const t = matchTallies(record.settings, record.actions);
  cache.set(key, t);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return t;
}
