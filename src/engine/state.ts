import { CONFIG } from './data/config';
import { FACTIONS } from './data/factions';
import { TECH_TREE } from './data/techs';
import { UNITS } from './data/units';
import { DIRS, add, key, parseKey, range } from './hex';
import type { HexKey } from './hex';
import { generateMap, generateMap3, generateMap6 } from './mapgen';
import { ABILITIES, RULES_VERSION } from './types';
import { maxMp, ridingBonus } from './movement';
import { freshDeeds } from './heroes';
import { refreshExplored } from './vision';
import type { City, MatchSettings, MatchState, PlayerId, Tile, Trait, Unit, UnitTypeId } from './types';

export function hasTrait(u: Unit, t: Trait): boolean {
  return UNITS[u.type].traits.includes(t);
}

export function unitById(s: MatchState, id: number): Unit | undefined {
  return s.units.find((u) => u.id === id);
}

export function unitAt(s: MatchState, k: HexKey): Unit | undefined {
  return s.units.find((u) => u.pos === k);
}

export function cityById(s: MatchState, id: number): City | undefined {
  return s.cities.find((c) => c.id === id);
}

export function cityAt(s: MatchState, k: HexKey): City | undefined {
  return s.cities.find((c) => c.pos === k);
}

export function hasOwn(obj: object, k: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, k);
}

// A tile by key. Inherited names such as 'constructor' are not tiles.
export function tileAt(s: MatchState, k: HexKey): Tile | undefined {
  return typeof k === 'string' && hasOwn(s.tiles, k) ? s.tiles[k] : undefined;
}

export function isEnterable(s: MatchState, k: HexKey): boolean {
  const t = tileAt(s, k);
  return t !== undefined && t.terrain !== 'water';
}

export function firstFreeNeighbor(s: MatchState, k: HexKey): HexKey | null {
  const from = parseKey(k);
  for (const d of DIRS) {
    const n = key(add(from, d));
    if (isEnterable(s, n) && unitAt(s, n) === undefined) return n;
  }
  return null;
}

export function freshAttacks(type: UnitTypeId): number {
  const def = UNITS[type];
  if (def.traits.includes('doubleStrike')) return CONFIG.attacksPerTurn.doubleStrike;
  if (def.atk === 0 && !def.traits.some((t) => (ABILITIES as readonly Trait[]).includes(t))) return 0;
  return CONFIG.attacksPerTurn.base;
}

// rules 7, momentum: a type's momentum at the start of each of its owner's turns (0 for a type without chain).
export function momentumStart(type: UnitTypeId): number {
  if (!UNITS[type].traits.includes('chain')) return 0;
  const start = CONFIG.momentum.start[type];
  if (start === undefined) throw new Error(`no momentum start for ${type}`);
  return start;
}

export function spawnUnit(
  s: MatchState, type: UnitTypeId, owner: PlayerId, pos: HexKey, home: number | null,
): Unit {
  const u: Unit = {
    id: s.nextUnitId, type, owner, pos, hp: UNITS[type].hp, mp: 0, bonusMp: 0, attacks: 0, home,
    enteredTurn: s.stamp, moved: false, acted: false, rested: false,
    taunted: false, blinded: false, lure: null, fresh: true,
    deeds: freshDeeds(), heroTraits: [], item: null, itemTurn: null, hunkered: false, momentum: momentumStart(type), turnEnded: false,
  };
  s.nextUnitId += 1;
  s.units.push(u);
  return u;
}

export function removeUnit(s: MatchState, id: number): void {
  s.units = s.units.filter((u) => u.id !== id);
  for (const u of s.units) {
    if (u.lure !== null && u.lure.target === id) u.lure = null;
  }
}

export function claimTerritory(s: MatchState, city: City): void {
  for (const h of range(parseKey(city.pos), city.radius)) {
    const t = tileAt(s, key(h));
    if (t !== undefined && t.cityId === null) t.cityId = city.id;
  }
}

export function foundCity(s: MatchState, owner: PlayerId, pos: HexKey, capital: boolean): City {
  const c: City = {
    id: s.nextCityId, pos, owner, capital, level: CONFIG.newCity.level, growth: CONFIG.newCity.growth,
    radius: CONFIG.newCity.radius, walls: false, market: false,
    incomeBonus: 0, capacityBonus: 0, pendingRewards: [], linked: capital,
  };
  s.nextCityId += 1;
  s.cities.push(c);
  claimTerritory(s, c);
  return c;
}

// The chest setting as treasures per half of the map; absent or 'normal' is today's count.
export function treasuresPerHalf(chests: MatchSettings['chests']): number {
  const m = CONFIG.mapgen;
  return chests === 'few' ? m.treasuresFew! : chests === 'many' ? m.treasuresMany! : m.treasuresPerHalf!;
}

/** The most players a match can have (David, 2026-12-05: up to six, against the AI or at one device). */
export const MAX_SEATS = 6;

/** The map for `n` players: its radius, each seat's capital and start gold, and every start the map keeps clear. */
export interface SeatLayout { radius: number; capitals: readonly HexKey[]; startGold: readonly number[]; starts: readonly HexKey[] }
export function seatLayout(n: number): SeatLayout {
  if (n === 2) return { radius: CONFIG.mapRadius, capitals: CONFIG.capitals, startGold: CONFIG.startGold, starts: CONFIG.capitals };
  if (n === 3) return { radius: CONFIG.mapRadius3, capitals: CONFIG.capitals3, startGold: CONFIG.startGold3, starts: CONFIG.capitals3 };
  const use = n === 4 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5].slice(0, n);
  return { radius: CONFIG.mapRadius6, capitals: use.map((i) => CONFIG.starts6[i]!), startGold: CONFIG.startGold6.slice(0, n), starts: CONFIG.starts6 };
}

// Throws unless the settings name two to six factions and, when given, one team per seat (each 0 to seats - 1)
// making at least two distinct teams.
function checkSeats(settings: MatchSettings): void {
  const n = settings.factions.length;
  if (!Number.isInteger(n) || n < 2 || n > MAX_SEATS) throw new Error(`a match has 2 to ${MAX_SEATS} players, not ${n}`);
  const teams = settings.teams;
  if (teams === undefined) return;
  if (!Array.isArray(teams) || teams.length !== n) throw new Error('teams must give one team per player');
  if (teams.some((t) => !Number.isInteger(t) || t < 0 || t >= n)) throw new Error(`a team is 0 to ${n - 1}`);
  if (new Set(teams).size < 2) throw new Error('a match needs at least two teams');
}

export function createMatch(settings: MatchSettings): MatchState {
  checkSeats(settings);
  const seed = settings.seed >>> 0;                    // -1 and 4294967295 are the same match
  const n = settings.factions.length;
  const { radius, capitals, startGold } = seatLayout(n);
  const chests = treasuresPerHalf(settings.chests);
  const map = n === 2 ? generateMap(seed, CONFIG.mapRadius, chests) : n === 3 ? generateMap3(seed, chests) : generateMap6(seed, chests);
  const s: MatchState = {
    rulesVersion: RULES_VERSION, seed, rng: map.rng, radius,
    tiles: map.tiles, cities: [], units: [],
    players: settings.factions.map((faction, i) => ({
      id: i, faction, gold: startGold[i]!, techs: [TECH_TREE.start[faction]],
      explored: [], alive: true, turnsTaken: 0,
    })),
    current: 0, stamp: 0, nextUnitId: 0, nextCityId: 0, winner: null,
  };
  if (settings.teams !== undefined) s.teams = [...settings.teams];
  for (const p of s.players) foundCity(s, p.id, capitals[p.id]!, true);
  // rules 9: a capital may start above level 1 (the Spartans' at 2), set directly: no level-up, so no reward
  for (const p of s.players) s.cities[p.id]!.level = FACTIONS[p.faction].capitalStartLevel;
  // rules 17: and may start with extra unit room (the Spartans' 1)
  for (const p of s.players) s.cities[p.id]!.capacityBonus += FACTIONS[p.faction].capitalStartCapacity;
  for (const p of s.players) {
    const city = s.cities[p.id]!;
    const type = FACTIONS[p.faction].startUnit;
    const u = spawnUnit(s, type, p.id, city.pos, city.id);
    u.mp = maxMp(s, u); u.bonusMp = ridingBonus(s, u);
    u.attacks = freshAttacks(type);
    u.fresh = false;
    // rules 11: a second start unit next to the capital, set up the same way; none when there is no room
    const extra = FACTIONS[p.faction].extraStartUnit;
    const spot = extra === null ? null : firstFreeNeighbor(s, city.pos);
    if (extra !== null && spot !== null) {
      const x = spawnUnit(s, extra, p.id, spot, city.id);
      x.mp = maxMp(s, x); x.bonusMp = ridingBonus(s, x);
      x.attacks = freshAttacks(extra);
      x.fresh = false;
    }
  }
  for (const p of s.players) refreshExplored(s, p.id);
  return s;
}
