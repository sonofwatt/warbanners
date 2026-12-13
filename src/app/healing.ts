// Hunker until healed: the units a person set resting until they are at full health, kept on this phone for each
// match. A mark is the screen's alone (the engine knows only that the unit is hunkered): Next unit skips a marked
// unit, and the mark goes once the unit is healed, is no longer hunkered or is gone, so it never comes back by itself.
import { maxHpOf } from '../engine';
import type { MatchState } from '../engine';
import type { KeyValue } from './saves';

export const HEALING_KEY = 'warbanners.healing.v1';
// Marks for at most this many matches are kept; the oldest written go first.
const MAX_MATCHES = 20;

function readAll(kv: KeyValue): Record<string, number[]> {
  try {
    const raw = kv.getItem(HEALING_KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) out[k] = v.filter((x): x is number => Number.isInteger(x));
    }
    return out;
  } catch {
    return {};
  }
}

export function readHealing(kv: KeyValue, match: string): number[] {
  const all = readAll(kv);
  return Object.hasOwn(all, match) ? all[match]! : [];
}

export function writeHealing(kv: KeyValue, match: string, ids: readonly number[]): void {
  try {
    const all = readAll(kv);
    delete all[match];                      // re-added last, so it counts as the newest
    if (ids.length > 0) all[match] = [...ids];
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_MATCHES))) delete all[k];
    kv.setItem(HEALING_KEY, JSON.stringify(all));
  } catch {
    // storage refused: the marks last only while the match is open
  }
}

// The marks that still hold in this state: the unit is there, hunkered and below full health.
export function stillHealing(state: MatchState, ids: readonly number[]): number[] {
  return ids.filter((id) => {
    const u = state.units.find((x) => x.id === id);
    return u !== undefined && u.hunkered && u.hp < maxHpOf(u);
  });
}
