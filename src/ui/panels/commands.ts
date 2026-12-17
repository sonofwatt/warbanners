// What a player can do with a selected unit, city or tile. Everything offered comes from the engine's legal
// actions; a refusal from the engine becomes a disabled command with its reason, or is hidden when it would be noise.
import {
  CONFIG, TECHS, UNITS, maxHpOf, buildRefusal, factionUnits, buildingTech, harvestRefusal, harvestTech, rewardOptions, roadRefusal, roadTech, techPrice, trainRefusal,
  sellPrice, unitCost, unitTech, wallsRefusal, wallsTech,
} from '../../engine';
import type {
  AbilityId, Action, BranchId, BuildingId, FactionId, HexKey, MatchState, TechId, UnitTypeId,
} from '../../engine';
import type { ActionIndex, Armed, Selection } from '../interaction';
import { T, reasonText, techName, unlocks } from '../text';

export interface Command {
  id: string; label: string; cost: number | null; enabled: boolean; why: string | null;
  action: Action | null; arm: Armed | null;
  /** Refused only for want of gold: drawn red, so a price the player cannot pay yet shows at a glance. */
  short?: boolean;
  /** A city's train command names the unit, so the city card can show it in its row of units. */
  unit?: UnitTypeId;
  /** Help text for the button (its title), where the label alone does not say what it does. */
  hint?: string;
  /** Set when a missing tech is all that stands in the way: tapping the command opens the tech tree at it. */
  tech?: TechId;
  /** rules 9: a toggle that is on now (Unhunker on a hunkered unit): drawn pressed in, with aria-pressed. */
  pressed?: boolean;
  /** Hunker until healed: run through the store's hunkerUntilHealed, which marks the unit as it hunkers. */
  untilHealed?: boolean;
}

// The tech as the faction names it, where one is given (rules 11: the Woodland Nations' walls are a Palisade).
const needs = (t: TechId, faction?: FactionId): string => `${T.ui.needs} ${techName(t, faction)}`;
const unitTypes = Object.keys(UNITS) as UnitTypeId[];
const abilityIds = Object.keys(T.ability) as AbilityId[];

function sameArm(a: Armed | null, b: Armed): boolean {
  if (a === null || a.kind !== b.kind) return false;
  if (a.kind === 'sell') return true;
  return a.kind === 'ability' ? a.ability === (b as typeof a).ability : a.unitType === (b as typeof a).unitType;
}

export function unitCommands(sel: Extract<Selection, { kind: 'unit' }>, state: MatchState, ix: ActionIndex): Command[] {
  const unit = state.units.find((u) => u.id === sel.id);
  if (unit === undefined || unit.owner !== state.current) return [];
  if (sel.askLure !== null) {
    const target = sel.askLure;
    // The plain attack first (a second tap on the target takes it), then each other way the engine offers.
    const dash = (ix.dashes[unit.id] ?? []).includes(target);
    const out: Command[] = [{ id: 'attack', label: dash ? T.ui.shoot : T.ui.attack, cost: null, enabled: true, why: null, action: { type: 'attack', unit: unit.id, target }, arm: null }];
    if ((ix.lures[unit.id] ?? []).includes(target)) out.push({ id: 'attack-lure', label: T.ui.attackLure, cost: null, enabled: true, why: null, action: { type: 'attack', unit: unit.id, target, lure: true }, arm: null });
    if (dash) out.push({ id: 'attack-dash', label: T.ui.attackDash, cost: null, enabled: true, why: null, action: { type: 'attack', unit: unit.id, target, dash: true }, arm: null });
    return out;
  }
  // rules 18: a sale cannot be taken back, so the card asks first: only the sale and Cancel show.
  if (sel.armed?.kind === 'sell' && ix.sells.includes(unit.id)) {
    return [
      { id: 'sell-confirm', label: T.ui.sellConfirm(sellPrice(state, unit)), cost: null, enabled: true, why: null, action: { type: 'sell', unit: unit.id }, arm: null },
      { id: 'sell-cancel', label: T.ui.cancel, cost: null, enabled: true, why: null, action: null, arm: null },
    ];
  }
  const out: Command[] = [];
  // An armed command turns into Cancel, which disarms: tapping it again must not arm the same thing once more.
  const arming = (id: string, label: string, cost: number | null, arm: Armed): Command => {
    const armed = sameArm(sel.armed, arm);
    return { id, label: armed ? T.ui.cancel : label, cost, enabled: true, why: null, action: null, arm: armed ? null : arm };
  };
  if (ix.captures.includes(unit.id)) {
    out.push({ id: 'capture', label: T.ui.capture, cost: null, enabled: true, why: null, action: { type: 'capture', unit: unit.id }, arm: null });
  }
  if (ix.claims.includes(unit.id)) {
    out.push({ id: 'claimTreasure', label: T.ui.claimTreasure, cost: null, enabled: true, why: null, action: { type: 'claimTreasure', unit: unit.id }, arm: null });
  }
  if (ix.items.includes(unit.id)) {
    out.push({ id: 'useItem', label: T.ui.drink, cost: null, enabled: true, why: null, action: { type: 'useItem', unit: unit.id }, arm: null });
  }
  const per = ix.abilities[unit.id] ?? {};
  for (const ability of abilityIds) {
    if ((per[ability] ?? []).length > 0) out.push(arming(`ability-${ability}`, T.ability[ability].name, null, { kind: 'ability', ability }));
  }
  const camp = ix.campTrain[unit.id] ?? {};
  for (const unitType of unitTypes) {
    if ((camp[unitType] ?? []).length > 0) {
      out.push(arming(`camp-${unitType}`, `${T.ui.train} ${T.unit[unitType].name}`, unitCost(state, unit.owner, unitType), { kind: 'campTrain', unitType }));
    }
  }
  // rules 7: last, so a unit's own moves and abilities come first
  if (ix.hunkers.includes(unit.id)) {
    out.push({ id: 'hunker', label: T.ui.hunker, cost: null, enabled: true, why: null, action: { type: 'hunker', unit: unit.id }, arm: null, hint: T.ui.hunkerHint });
    // Hunker until healed: only for a hurt unit, as the same hunker plus the screen's mark that Next unit skips
    if (unit.hp < maxHpOf(unit)) {
      out.push({ id: 'hunkerHeal', label: T.ui.hunkerHeal, cost: null, enabled: true, why: null, action: { type: 'hunker', unit: unit.id }, arm: null, hint: T.ui.hunkerHealHint, untilHealed: true });
    }
  }
  // rules 9: a hunkered unit shows Unhunker in the same place, drawn pressed in, so the card says it is hunkered
  if (ix.unhunkers.includes(unit.id)) {
    out.push({ id: 'unhunker', label: T.ui.unhunker, cost: null, enabled: true, why: null, action: { type: 'unhunker', unit: unit.id }, arm: null, hint: T.ui.unhunkerHint, pressed: true });
  }
  // rules 18: after everything else, and only while the unit has its whole turn
  if (ix.sells.includes(unit.id)) {
    out.push({ id: 'sell', label: T.ui.sell(sellPrice(state, unit)), cost: null, enabled: true, why: null, action: null, arm: { kind: 'sell' }, hint: T.ui.sellHint });
  }
  return out;
}

export function cityCommands(cityId: number, state: MatchState, ix: ActionIndex): Command[] {
  const city = state.cities.find((c) => c.id === cityId);
  if (city === undefined || city.owner !== state.current) return [];
  const player = state.players[city.owner]!;
  const out: Command[] = [];
  // rules 11: only what this faction can ever train (the Woodland Nations replace the Warrior and the Archer)
  for (const type of factionUnits(player.faction)) {
    const cost = unitCost(state, city.owner, type);
    const label = `${T.ui.train} ${T.unit[type].name}`;
    const action: Action = { type: 'train', city: cityId, unitType: type };
    if ((ix.train[cityId] ?? []).includes(type)) {
      out.push({ id: `train-${type}`, label, cost, enabled: true, why: null, action, arm: null, unit: type });
    } else {
      const tech = unitTech(type);
      const missing = tech !== null && !player.techs.includes(tech) ? tech : null;
      const refusal = missing !== null ? null : trainRefusal(state, cityId, type) ?? 'cannot train that';
      const why = missing !== null ? needs(missing) : reasonText(refusal!);
      out.push({ id: `train-${type}`, label, cost, enabled: false, why, action: null, arm: null, unit: type, ...(missing !== null ? { tech: missing } : {}), ...(refusal === 'not enough gold' ? { short: true } : {}) });
    }
  }
  // The row of units to train: what the city can train now first, then the rest, each part cheapest first (a stable
  // sort, so equal costs keep the units' own order).
  out.sort((a, b) => Number(b.enabled) - Number(a.enabled) || (a.cost ?? 0) - (b.cost ?? 0));
  const walls = { id: 'walls', label: T.ui.walls, cost: CONFIG.walls.cost, arm: null };
  if (ix.walls.includes(cityId)) {
    out.push({ ...walls, enabled: true, why: null, action: { type: 'buildWalls', city: cityId } });
  } else {
    const refusal = wallsRefusal(state, cityId);
    if (refusal === 'missing tech') out.push({ ...walls, enabled: false, why: needs(wallsTech(), player.faction), action: null, tech: wallsTech() });
    else if (refusal === 'not enough gold') out.push({ ...walls, enabled: false, why: reasonText(refusal), action: null, short: true });
  }
  if (ix.rewards.includes(cityId) && city.pendingRewards[0] !== undefined) {
    const pair = rewardOptions(state, city, city.pendingRewards[0]);
    for (const choice of [0, 1] as const) {
      out.push({ id: `reward-${choice}`, label: T.reward[pair[choice]].name, cost: null, enabled: true, why: null, action: { type: 'chooseReward', city: cityId, choice }, arm: null });
    }
  }
  return out;
}

export function tileCommands(at: HexKey, state: MatchState, ix: ActionIndex): Command[] {
  const tile = state.tiles[at];
  if (tile === undefined) return [];
  const out: Command[] = [];
  // One rule for all three kinds: legal, or refused for gold, or (when allowed) refused for a missing tech.
  const offer = (id: string, label: string, cost: number, tech: TechId, legal: boolean, action: Action, refusal: string | null, showTech: boolean): void => {
    const base = { id, label, cost, arm: null };
    if (legal) out.push({ ...base, enabled: true, why: null, action });
    else if (refusal === 'not enough gold') out.push({ ...base, enabled: false, why: reasonText(refusal), action: null, short: true });
    else if (refusal === 'missing tech' && showTech) out.push({ ...base, enabled: false, why: needs(tech), action: null, tech });
  };
  const harvest = tile.resource === null ? null : harvestTech(tile.resource);
  if (tile.resource !== null && tile.resource !== 'ore' && harvest !== null) {
    const rule = CONFIG.harvest[tile.resource];
    offer('harvest', T.harvestVerb[tile.resource], rule.cost, harvest, ix.harvest.includes(at), { type: 'harvest', at }, harvestRefusal(state, at), true);
  }
  for (const b of Object.keys(CONFIG.buildings) as BuildingId[]) {
    const tech = buildingTech(b);
    if (tech === null) continue;
    const rule = CONFIG.buildings[b];
    offer(`build-${b}`, `${T.ui.build} ${T.building[b]}`, rule.cost, tech, (ix.build[at] ?? []).includes(b), { type: 'build', at, building: b }, buildRefusal(state, at, b), true);
  }
  offer('road', T.ui.road, CONFIG.road.cost, roadTech(), ix.road.includes(at), { type: 'road', at }, roadRefusal(state, at), false);
  return out;
}

// rules 8: branch and row place the tech on the screen (a column 1 tech heads its branch; row top or bottom after it).
export interface TechRow {
  tech: TechId; name: string; branch: BranchId; row: 'top' | 'bottom' | null; tier: 1 | 2 | 3; status: 'owned' | 'ready' | 'costly' | 'locked'; price: number; unlocks: string[];
}

export function techRows(state: MatchState, ix: ActionIndex): TechRow[] {
  const me = state.current, player = state.players[me]!;
  return (Object.keys(TECHS) as TechId[]).map((tech) => {
    const def = TECHS[tech]!;
    const status: TechRow['status'] = player.techs.includes(tech) ? 'owned'
      : ix.research.includes(tech) ? 'ready'
        : def.requires !== null && !player.techs.includes(def.requires) ? 'locked' : 'costly';
    return { tech, name: techName(tech, player.faction), branch: def.branch, row: def.row, tier: def.tier, status, price: techPrice(state, me, tech), unlocks: unlocks(tech, player.faction) };
  });
}
