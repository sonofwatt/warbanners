import { CONFIG } from './data/config';
import { UNITS } from './data/units';
import { distance, key, parseKey, range } from './hex';
import type { HexKey } from './hex';
import { freshDeeds } from './heroes';
import { tileAt } from './state';
import { isHidden } from './woodland';
import { areFoes, sightMates } from './teams';
import type { City, MatchState, PlayerId, Snare, Tile, Unit } from './types';

function addAround(s: MatchState, out: Set<HexKey>, center: HexKey, radius: number): void {
  for (const h of range(parseKey(center), radius)) {
    const k = key(h);
    if (tileAt(s, k) !== undefined) out.add(k);
  }
}

export function unitSight(s: MatchState, u: Unit): number {
  const bonus = tileAt(s, u.pos)?.terrain === 'mountain' ? CONFIG.mountainSightBonus : 0;
  return UNITS[u.type].sight + (u.heroTraits.includes('watchful') ? CONFIG.heroes.watchfulSight : 0) + bonus;
}

// What `player` sees: the sight of its own units and cities, and (three player matches) of every living teammate's.
// rules 15: a unit also sees CONFIG.exploredSightExtra tiles farther over ground `player` has already explored, so the
// extra ring only keeps known tiles live and never reveals new ones.
export function visibleTiles(s: MatchState, player: PlayerId): Set<HexKey> {
  const out = new Set<HexKey>();
  const mates = sightMates(s, player);
  const extra = CONFIG.exploredSightExtra;
  const explored = extra > 0 ? new Set<HexKey>(s.players[player]?.explored ?? []) : null;
  for (const u of s.units) {
    if (!mates.has(u.owner) || u.blinded) continue;
    const sight = unitSight(s, u);
    addAround(s, out, u.pos, sight);
    if (explored === null) continue;
    for (const h of range(parseKey(u.pos), sight + extra)) {
      const k = key(h);
      if (explored.has(k)) out.add(k);
    }
  }
  for (const c of s.cities) {
    if (mates.has(c.owner)) addAround(s, out, c.pos, c.radius + CONFIG.citySightExtra);
  }
  return out;
}

export function refreshExplored(s: MatchState, player: PlayerId): void {
  const p = s.players[player];
  if (p === undefined) return;
  const all = new Set<HexKey>(p.explored);
  for (const k of visibleTiles(s, player)) all.add(k);
  p.explored = [...all].sort();
}

// A unit or city of `player` (or of a living teammate, who shares its sight) close enough to reveal a hidden unit on
// `pos`: a city also sees one on its own tile.
function hasSpotterNextTo(s: MatchState, player: PlayerId, pos: HexKey): boolean {
  const at = parseKey(pos);
  const mates = sightMates(s, player);
  for (const u of s.units) {
    if (mates.has(u.owner) && !u.blinded && distance(parseKey(u.pos), at) <= CONFIG.hiddenRevealRange) return true;
  }
  for (const c of s.cities) {
    if (mates.has(c.owner) && distance(parseKey(c.pos), at) <= CONFIG.hiddenRevealRange) return true;
  }
  return false;
}

// rules 14: `player` (or a teammate) ran into this unit while unable to see it, and it has not moved since.
export function foundBy(s: MatchState, u: Unit, player: PlayerId): boolean {
  if (u.found === undefined || u.found.at !== u.pos) return false;
  const mates = sightMates(s, player);
  return u.found.by.some((p) => mates.has(p));
}

// `visible` is visibleTiles(s, player); callers checking many units compute it once and pass it in.
export function canSeeUnit(
  s: MatchState, player: PlayerId, u: Unit, visible: ReadonlySet<HexKey> = visibleTiles(s, player),
): boolean {
  if (!areFoes(s, u.owner, player)) return true;     // its own units, and an ally's (who shares its sight)
  if (foundBy(s, u, player)) return true;            // rules 14: run into, and not moved since
  if (!visible.has(u.pos)) return false;
  if (isHidden(s, u)) return hasSpotterNextTo(s, player, u.pos);
  return true;
}

export interface PlayerView {
  player: PlayerId; tiles: Record<HexKey, Tile>; cities: City[]; units: Unit[]; visible: HexKey[];
  snares?: Snare[];          // rules 11: the viewer's own snares (and its teammates'), oldest first; absent when none
  teams?: number[];          // the match's teams, public; absent when the match has none (every two player match)
}

// The view is a copy that shares nothing with the match. It is made field by field rather than with structuredClone,
// which costs several times more and is paid on the phone's main thread after every action.
export function playerView(s: MatchState, player: PlayerId): PlayerView {
  const explored = s.players[player]?.explored ?? [];
  const tiles: Record<HexKey, Tile> = {};
  for (const k of explored) {
    const t = tileAt(s, k);
    if (t !== undefined) tiles[k] = { ...t };
  }
  const visible = visibleTiles(s, player);
  const units = s.units
    .filter((u) => !areFoes(s, u.owner, player) || canSeeUnit(s, player, u, visible))
    .map((u) => ({
      ...u, lure: u.lure === null ? null : { ...u.lure }, heroTraits: [...u.heroTraits],
      ...(u.found !== undefined ? { found: { by: [...u.found.by], at: u.found.at } } : {}),
      deeds: u.owner === player ? { ...u.deeds } : freshDeeds(),   // deeds are private; traits and items are public
    }));
  const cities = s.cities.filter((c) => tiles[c.pos] !== undefined).map((c) => ({ ...c, pendingRewards: [...c.pendingRewards] }));
  const view: PlayerView = { player, tiles, cities, units, visible: [...visible].sort() };
  // rules 11: a snare is seen only by its owner (and the owner's teammates); a viewer with none gets no key, so nothing
  // says the enemy has any
  const snares = (s.snares ?? []).filter((n) => !areFoes(s, n.owner, player)).map((n) => ({ ...n }));
  if (snares.length > 0) view.snares = snares;
  if (s.teams !== undefined) view.teams = [...s.teams];
  return view;
}
