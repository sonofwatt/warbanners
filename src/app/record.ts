import { createMatch, FACTIONS, hashState, legalActions, playerView, replay, RULES_VERSION, MAX_SEATS } from '../engine';
import type { Action, MatchSettings, MatchState, PlayerId } from '../engine';
import type { AdaptState } from '../ai/adapt';
import { LEVEL_DIAL } from '../ai/types';
import type { AiLevel } from '../ai/types';

// Who sits in each seat: a person, or the AI at a level with its own random salt and adaptive dial. `resigned`: a
// person resigned this seat in a three seat match and the AI plays it on under their name; it is never a person's again.
// `resignedAt`, always there with `resigned`: how many actions the record held when the seat was handed over.
export type Seat = { name: string; kind: 'human' }
  | { name: string; kind: 'ai'; level: AiLevel; salt: number; adapt: AdaptState; resigned?: true; resignedAt?: number };

// A seat a person sat in: a person's, or one a person resigned to the AI. These are the people of a match.
export const isPerson = (seat: Seat | undefined): boolean => seat !== undefined && (seat.kind === 'human' || seat.resigned === true);

// The same shape online play will store in plan 4.
export interface MatchRecord {
  id: string;
  rulesVersion: number;
  settings: MatchSettings;
  players: Seat[];
  actions: Action[];
  snapshot: { count: number; hash: string; state: MatchState } | null; // the state after `count` actions
  createdAt: number;
  updatedAt: number;
}

// A plain name is a person's seat. One seat per faction in the settings: two or three.
export function newRecord(id: string, settings: MatchSettings, seats: readonly (string | Seat)[], now: number): MatchRecord {
  return {
    id,
    rulesVersion: RULES_VERSION,
    settings,
    players: seats.map((s): Seat => (typeof s === 'string' ? { name: s, kind: 'human' } : s)),
    actions: [],
    snapshot: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function append(rec: MatchRecord, action: Action, stateAfter: MatchState, now: number): MatchRecord {
  const actions = [...rec.actions, action];
  return {
    ...rec,
    actions,
    snapshot: { count: actions.length, hash: hashState(stateAfter), state: stateAfter },
    updatedAt: now,
  };
}

// A new record whose AI seat `seat` has the given adaptive state. A person's seat is left as it is.
export function setAdapt(rec: MatchRecord, seat: PlayerId, adapt: AdaptState): MatchRecord {
  return { ...rec, players: rec.players.map((p, i) => (i === seat && p.kind === 'ai' ? { ...p, adapt: { ...adapt } } : p)) };
}

// A new record whose person's seat `seat` is handed to the AI, as a resign in a three seat local match does: a Normal
// AI with a fresh salt, under the person's name, marked resigned. Nothing is added to the actions, so the state, the
// replay and the seat's cities and units are as they were. Any other seat, or a seat that is not a person's, is left.
export function resignToAi(rec: MatchRecord, seat: PlayerId, salt: number, now: number): MatchRecord {
  const p = rec.players[seat];
  if (p === undefined || p.kind !== 'human') return rec;
  const ai: Seat = {
    name: p.name, kind: 'ai', level: 'normal', salt, adapt: { dial: LEVEL_DIAL.normal, trend: 0 }, resigned: true, resignedAt: rec.actions.length,
  };
  return { ...rec, players: rec.players.map((x, i) => (i === seat ? ai : x)), updatedAt: now };
}

export type Restored =
  | { ok: true; record: MatchRecord; state: MatchState; repaired: boolean }
  | { ok: false; reason: 'version' | 'corrupt' };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const LEVELS: readonly AiLevel[] = ['easy', 'normal', 'hard', 'adaptive'];
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function seatWellFormed(p: unknown): boolean {
  if (!isObject(p) || typeof p.name !== 'string') return false;
  if (p.kind === 'human') return true;
  if (p.kind !== 'ai' || !LEVELS.includes(p.level as AiLevel) || !finite(p.salt)) return false;
  if (p.resigned !== undefined && p.resigned !== true) return false;
  if (p.resigned === true && !(Number.isInteger(p.resignedAt) && (p.resignedAt as number) >= 0)) return false;
  return isObject(p.adapt) && finite(p.adapt.dial) && finite(p.adapt.trend);
}

// The parts a consumer reads that the snapshot hash does not cover.
function wellFormed(v: Record<string, unknown>): boolean {
  const { players, settings } = v;
  if (!Array.isArray(players) || (players.length < 2 || players.length > MAX_SEATS)) return false;
  if (!players.every(seatWellFormed) || !players.some(p => isPerson(p as Seat))) return false;
  if (!isObject(settings) || typeof settings.seed !== 'number') return false;
  const f = settings.factions;
  if (!Array.isArray(f) || f.length !== players.length || !f.every(x => typeof x === 'string' && Object.hasOwn(FACTIONS, x))) return false;
  // Teams, when the match has them: one per seat (createMatch checks the rest when the match is rebuilt or tried).
  const t = settings.teams;
  return t === undefined || (Array.isArray(t) && t.length === players.length && t.every(x => Number.isInteger(x)));
}

// Never throws, whatever it is given.
export function restore(value: unknown): Restored {
  if (!isObject(value) || typeof value.rulesVersion !== 'number' || !isObject(value.settings) || !Array.isArray(value.actions)) {
    return { ok: false, reason: 'corrupt' };
  }
  if (value.rulesVersion !== RULES_VERSION) return { ok: false, reason: 'version' };
  if (!wellFormed(value)) return { ok: false, reason: 'corrupt' };
  const rec = value as unknown as MatchRecord;

  try {
    const snap = rec.snapshot;
    if (snap === null || snap === undefined) return rebuilt(rec, false);
    if (isObject(snap) && snap.count === rec.actions.length && typeof snap.hash === 'string' && isObject(snap.state)) {
      let trusted = false;
      try { trusted = hashState(snap.state as unknown as MatchState) === snap.hash; } catch { trusted = false; }
      if (trusted && playable(snap.state as unknown as MatchState, rec.settings)) {
        return { ok: true, record: rec, state: snap.state as unknown as MatchState, repaired: false };
      }
    }
    return rebuilt(rec, true);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
}

// Whether every object in `items` has each field that `like` has. An empty `like` proves nothing and passes.
function sameFields(items: unknown[], like: object | undefined): boolean {
  if (like === undefined) return true;
  const keys = Object.keys(like);
  return items.every(x => isObject(x) && keys.every(k => Object.hasOwn(x, k)));
}

// A snapshot's hash proves it is the one that was written, not that this build can read it: a state written before
// a change to MatchState's shape hashes to itself and then throws on the screen. So its fields are checked against
// a fresh match of the same settings, and the screens' first calls are tried on it.
function playable(state: MatchState, settings: MatchSettings): boolean {
  try {
    const fresh = createMatch(settings);
    if (!sameFields([state], fresh)) return false;
    const { players, units, cities, tiles } = state as unknown as Record<string, unknown>;
    if (!Array.isArray(players) || !Array.isArray(units) || !Array.isArray(cities) || !isObject(tiles)) return false;
    if (!sameFields(players, fresh.players[0]) || !sameFields(units, fresh.units[0]) || !sameFields(cities, fresh.cities[0])) return false;
    if (!sameFields(Object.values(tiles), Object.values(fresh.tiles)[0])) return false;
    if (state.players.length !== settings.factions.length) return false;
    if (state.winner !== null && !(Number.isInteger(state.winner) && state.winner >= 0 && state.winner < state.players.length)) return false;
    for (let p = 0; p < state.players.length; p++) playerView(state, p);
    legalActions(state);
    return true;
  } catch {
    return false;
  }
}

function rebuilt(rec: MatchRecord, repaired: boolean): Restored {
  const state = rec.actions.length === 0 ? createMatch(rec.settings) : replay(rec.settings, rec.actions);
  const record: MatchRecord = { ...rec, snapshot: { count: rec.actions.length, hash: hashState(state), state } };
  return { ok: true, record, state, repaired };
}

// Whether the person of seat `i` is out: they resigned (to the AI, or by the engine's resign in a 0.10.0 save) or lost
// their last city.
export const personOut = (record: Pick<MatchRecord, 'players'>, state: { players: readonly { alive: boolean }[] }, i: number): boolean => {
  const seat = record.players[i];
  return (seat?.kind === 'ai' && seat.resigned === true) || state.players[i]?.alive === false;
};

// Every person's seat is out (resigned or lost its last city) while AI seats play on: with three seats the match
// is then over for the people on this phone, though no side has won yet.
export function peopleOut(record: Pick<MatchRecord, 'players'>, state: Pick<MatchState, 'winner' | 'players'>): boolean {
  return state.winner === null && record.players.some(isPerson)
    && record.players.every((p, i) => !isPerson(p) || personOut(record, state, i));
}

// The match is over for the people here: a side has won, or every person is out.
export const overForPeople = (record: Pick<MatchRecord, 'players'>, state: Pick<MatchState, 'winner' | 'players'>): boolean =>
  state.winner !== null || peopleOut(record, state);

// The turn number players see: one round is a turn of every living seat, so it is the turn the player to move is on.
// (It was the turns taken over the seats, which fell behind once a player was out and took no more turns: in a six
// seat match with one out, Turn 2 came only after six more turns, 2026-12-05.)
export function roundOf(state: MatchState): number {
  return (state.players[state.current]?.turnsTaken ?? 0) + 1;
}
