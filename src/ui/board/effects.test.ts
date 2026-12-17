import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import { CONFIG, applyAction, playerView } from '../../engine';
import type { GameEvent, MatchState } from '../../engine';
import { addCity, addUnit, blankMatch } from '../../engine/testkit';
import { T } from '../text';
import { EFFECT_MS, MAX_TOTAL_MS, SOLD_MS, TREASURE_TEXT_MS, claimsOf, effectsFor, seenBy, watchMs } from './effects';
import { TURN_LEAD_MS } from './motion';

/** Every unit in either state: for the tests about tiles, where every unit is in sight. */
const everyone = (...states: MatchState[]): Set<number> => new Set(states.flatMap((x) => x.units.map((u) => u.id)));

function killPosition() {
  const s = blankMatch();
  addCity(s, 0, 0, 3);
  addCity(s, 1, 0, -3);
  const rider = addUnit(s, 'horseman', 0, 0, 0);
  addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
  addUnit(s, 'defender', 1, 0, -1);
  return { s, rider };
}

test('a killing blow: lunge, number, fall, in order', () => {
  const { s, rider } = killPosition();
  const r = applyAction(s, { type: 'attack', unit: rider.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const dmg = (r.events.find((e) => e.type === 'attacked') as { damage: number }).damage;
  const fx = effectsFor(r.events, s, r.state, new Set(Object.keys(s.tiles)), everyone(s, r.state), 0);
  expect(fx).toContainEqual({ kind: 'lunge', unit: rider.id, from: '0,0', toward: '1,0', delay: 0, target: s.units[1]!.id, counter: false });
  expect(fx).toContainEqual({ kind: 'number', at: '1,0', text: `-${dmg}`, tone: 'hurt', delay: 0 });
  expect(fx.find((f) => f.kind === 'fall')).toMatchObject({ unitType: 'warrior', owner: 1, at: '1,0' });
  expect(effectsFor(r.events, s, r.state, new Set(['0,0']), everyone(s, r.state), 0).filter((f) => 'at' in f && f.at === '1,0')).toEqual([]);
});

test('a knight kill shows the momentum it paid in the hero tone on the tile it rode into', () => {
  const s = blankMatch();
  const knight = addUnit(s, 'knight', 0, 0, 0);
  addUnit(s, 'warrior', 1, 1, 0, { hp: 1 });
  const r = applyAction(s, { type: 'attack', unit: knight.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const fx = effectsFor(r.events, s, r.state, new Set(Object.keys(s.tiles)), everyone(s, r.state), 0);
  expect(fx.at(-1)).toMatchObject({ kind: 'number', at: '1,0', text: T.ui.momentumSpent(CONFIG.momentum.price.warrior), tone: 'hero' });
  expect(T.ui.momentumSpent(2)).toBe('-2 momentum');
});

test('the fall comes 120 ms after the blow', () => {
  const { s, rider } = killPosition();
  const r = applyAction(s, { type: 'attack', unit: rider.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const fx = effectsFor(r.events, s, r.state, new Set(Object.keys(s.tiles)), everyone(s, r.state), 0);
  expect(fx.find((f) => f.kind === 'fall')?.delay).toBe(120);
});

test('a counter-attack gives a number on the attacker 150 ms later', () => {
  const s = blankMatch();
  const a = addUnit(s, 'warrior', 0, 0, 0);
  addUnit(s, 'warrior', 1, 1, 0);
  const events: GameEvent[] = [{ type: 'attacked', unit: a.id, target: s.units[1]!.id, damage: 4, counter: 2 }];
  const fx = effectsFor(events, s, s, new Set(['0,0', '1,0']), everyone(s, s), 0);
  expect(fx).toContainEqual({ kind: 'number', at: '1,0', text: '-4', tone: 'hurt', delay: 0 });
  expect(fx).toContainEqual({ kind: 'number', at: '0,0', text: '-2', tone: 'hurt', delay: 150 });
});

test('a heal shows the health actually gained', () => {
  const s = blankMatch();
  const healer = addUnit(s, 'warrior', 0, 0, 0);
  const hurt = addUnit(s, 'warrior', 0, 1, 0, { hp: 3 });
  const after: MatchState = structuredClone(s);
  after.units.find((u) => u.id === hurt.id)!.hp = 7;
  const events: GameEvent[] = [{ type: 'ability', unit: healer.id, ability: 'heal', target: '1,0' }];
  const fx = effectsFor(events, s, after, new Set(['1,0']), everyone(s, after), 0);
  expect(fx).toEqual([{ kind: 'number', at: '1,0', text: '+4', tone: 'heal', delay: 0 }]);
});

test('rules 8: a hunkered unit healed at the end of the turn shows the number, only where the viewer sees it', () => {
  const s = blankMatch(); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const dug = addUnit(s, 'warrior', 0, -3, 0, { hp: 3 });
  const h = applyAction(s, { type: 'hunker', unit: dug.id }); if (!h.ok) throw new Error(h.reason);
  const r = applyAction(h.state, { type: 'endTurn' }); if (!r.ok) throw new Error(r.reason);
  const gain = r.state.units.find((u) => u.id === dug.id)!.hp - 3;
  expect(gain).toBeGreaterThan(0);
  const fx = effectsFor(r.events, h.state, r.state, new Set(Object.keys(s.tiles)), everyone(h.state, r.state), 0);
  expect(fx).toContainEqual({ kind: 'number', at: '-3,0', text: `+${gain}`, tone: 'heal', delay: expect.any(Number) as number });
  expect(effectsFor(r.events, h.state, r.state, new Set(['0,0']), everyone(h.state, r.state), 1).some((f) => f.kind === 'number')).toBe(false);
});

test('the fall follows a unit that moved earlier in the list', () => {
  const s = blankMatch();
  const u = addUnit(s, 'archer', 1, 0, 0);
  const events: GameEvent[] = [
    { type: 'moved', unit: u.id, from: '0,0', to: '1,0' },
    { type: 'died', unit: u.id },
  ];
  const fx = effectsFor(events, s, s, new Set(['0,0', '1,0']), everyone(s, s), 0);
  expect(fx).toEqual([
    { kind: 'move', unit: u.id, unitType: 'archer', from: '0,0', to: '1,0', delay: 0 },
    { kind: 'fall', unit: u.id, unitType: 'archer', owner: 1, at: '1,0', delay: 0 },
  ]);
});

test('a move takes no slot: the effects after it keep their timing', () => {
  const s = blankMatch();
  const u = addUnit(s, 'warrior', 0, 0, 0);
  const events: GameEvent[] = [
    { type: 'moved', unit: u.id, from: '0,0', to: '1,0' },
    { type: 'built', at: '1,0', what: 'farm' },
  ];
  const fx = effectsFor(events, s, s, new Set(['0,0', '1,0']), everyone(s, s), 0);
  expect(fx).toEqual([
    { kind: 'move', unit: u.id, unitType: 'warrior', from: '0,0', to: '1,0', delay: 0 },
    { kind: 'burst', at: '1,0', tone: 'build', delay: 0 },
  ]);
});

test('an advance after a kill waits for the blow and the fall', () => {
  const { s, rider } = killPosition();
  const r = applyAction(s, { type: 'attack', unit: rider.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const fx = effectsFor(r.events, s, r.state, new Set(Object.keys(s.tiles)), everyone(s, r.state), 0);
  const move = fx.find((f) => f.kind === 'move');
  if (!r.events.some((e) => e.type === 'advanced')) return; // the horseman does not advance in these rules
  expect(move).toMatchObject({ unit: rider.id, from: '0,0', to: '1,0' });
  expect(move!.delay).toBeGreaterThanOrEqual(fx.find((f) => f.kind === 'fall')!.delay);
});

test('a move out of the fog does not tell where it started', () => {
  const s = blankMatch();
  const u = addUnit(s, 'warrior', 1, 1, 0);
  const events: GameEvent[] = [{ type: 'moved', unit: u.id, from: '0,0', to: '1,0' }];
  expect(effectsFor(events, s, s, new Set(['1,0']), everyone(s, s), 0)).toEqual([
    { kind: 'move', unit: u.id, unitType: 'warrior', from: '1,0', to: '1,0', delay: 0 },
  ]);
  // Into the fog: nothing.
  expect(effectsFor(events, s, s, new Set(['0,0']), everyone(s, s), 0)).toEqual([]);
});

test('the 3D look watches a move until its walk ends; the svg look as before', () => {
  const s = blankMatch();
  const u = addUnit(s, 'warrior', 0, 0, 0);
  addUnit(s, 'warrior', 0, -1, 0); // keeps the start in sight
  const after = structuredClone(s);
  after.units[0]!.pos = '3,0';
  const events: GameEvent[] = [{ type: 'moved', unit: u.id, from: '0,0', to: '3,0' }];
  expect(watchMs(events, s, after, 0)).toBe(EFFECT_MS);
  expect(watchMs(events, s, after, 0, true)).toBe(TURN_LEAD_MS + 720);
});

test('building gives a burst and an unseen tile gives nothing', () => {
  const s = blankMatch();
  const events: GameEvent[] = [{ type: 'built', at: '2,0', what: 'road' }];
  expect(effectsFor(events, s, s, new Set(['2,0']), everyone(s, s), 0)).toEqual([{ kind: 'burst', at: '2,0', tone: 'build', delay: 0 }]);
  expect(effectsFor(events, s, s, new Set(['0,0']), everyone(s, s), 0)).toEqual([]);
});

test('a long list still finishes in time', () => {
  const s = blankMatch();
  const many: GameEvent[] = Array.from({ length: 30 }, () => ({ type: 'built', at: '0,0', what: 'road' as const }));
  const fx = effectsFor(many, s, s, new Set(['0,0']), everyone(s, s), 0);
  expect(fx).toHaveLength(30);
  expect(Math.max(...fx.map((f) => f.delay)) + EFFECT_MS).toBeLessThanOrEqual(MAX_TOTAL_MS);
});

test('no lunge when the target tile is hidden, even if the attacker is seen', () => {
  const s = blankMatch();
  const a = addUnit(s, 'warrior', 0, 0, 0);
  const b = addUnit(s, 'warrior', 1, 1, 0);
  const events: GameEvent[] = [{ type: 'attacked', unit: a.id, target: b.id, damage: 4, counter: 2 }];
  const fx = effectsFor(events, s, s, new Set(['0,0']), everyone(s, s), 0);
  expect(fx.some((f) => f.kind === 'lunge')).toBe(false);
  expect(JSON.stringify(fx)).not.toContain('1,0');
});

test('an event with every effect hidden does not use up a delay slot', () => {
  const s = blankMatch();
  const events: GameEvent[] = [
    { type: 'built', at: '5,0', what: 'road' },
    { type: 'built', at: '0,0', what: 'road' },
  ];
  expect(effectsFor(events, s, s, new Set(['0,0']), everyone(s, s), 0)).toEqual([{ kind: 'burst', at: '0,0', tone: 'build', delay: 0 }]);
});

// A Spartan Scout is hidden: it shows only to a unit or city right next to it, even on a visible tile.
function hiddenScout(spotted: boolean) {
  const s = blankMatch({ factions: ['mongols', 'spartans'] });
  addCity(s, 0, 0, 0);
  const viewer = addUnit(s, 'warrior', 0, 0, 0);
  const archer = addUnit(s, 'archer', 0, 1, 0);
  const scout = addUnit(s, 'scout', 1, 2, 0);
  if (spotted) archer.pos = '1,0';
  else archer.pos = '0,1';
  const view = playerView(s, 0);
  const seen = new Set(view.units.map((u) => u.id));
  return { s, viewer, scout, visible: new Set(view.visible), seen, spotted: view.units.some((u) => u.id === scout.id) };
}

test('a hidden enemy on a visible tile gets no number, lunge or fall', () => {
  const { s, viewer, scout, visible, seen, spotted } = hiddenScout(false);
  expect(visible.has('2,0')).toBe(true);
  expect(spotted).toBe(false);
  const events: GameEvent[] = [
    { type: 'attacked', unit: viewer.id, target: scout.id, damage: 2, counter: 1 },
    { type: 'splashed', target: scout.id, damage: 1 },
    { type: 'died', unit: scout.id },
  ];
  const fx = effectsFor(events, s, s, visible, seen, 0);
  expect(JSON.stringify(fx)).not.toContain('2,0');
  expect(fx.some((f) => f.kind === 'lunge' || f.kind === 'fall')).toBe(false);
  // The counter on the viewer's own unit still shows, in the first slot.
  expect(fx).toEqual([{ kind: 'number', at: '0,0', text: '-1', tone: 'hurt', delay: 150 }]);
});

test('the same hidden enemy, spotted by a unit next to it, gets its number', () => {
  const { s, scout, visible, seen, spotted } = hiddenScout(true);
  expect(spotted).toBe(true);
  const fx = effectsFor([{ type: 'splashed', target: scout.id, damage: 1 }], s, s, visible, seen, 0);
  expect(fx).toEqual([{ kind: 'number', at: '2,0', text: '-1', tone: 'hurt', delay: 0 }]);
});

test('seenBy works an action out once: the store and the match screen ask about the same action and share the answer', () => {
  const { s, rider } = killPosition();
  const r = applyAction(s, { type: 'attack', unit: rider.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const first = seenBy(s, r.state, 0);
  expect(seenBy(s, r.state, 0)).toBe(first);
  expect(first.visible).toEqual(new Set(playerView(r.state, 0).visible));
  expect(first.seenUnits).toEqual(new Set([...playerView(s, 0).units, ...playerView(r.state, 0).units].map((u) => u.id)));
  // Another viewer or another state before is a different question.
  expect(seenBy(s, r.state, 1)).not.toBe(first);
  expect(seenBy(s, r.state, 1).visible).toEqual(new Set(playerView(r.state, 1).visible));
  const other = applyAction(s, { type: 'endTurn' });
  if (!other.ok) throw new Error(other.reason);
  expect(seenBy(other.state, r.state, 0)).not.toBe(seenBy(s, r.state, 0));
});

/** A match played for `actions` turn ends, asking seenBy about each one as the store does. Only the last state is returned. */
function askedChain(actions: number): { last: MatchState; earlier: WeakRef<MatchState>[] } {
  let state = killPosition().s;
  const earlier: WeakRef<MatchState>[] = [];
  for (let i = 0; i < actions; i++) {
    const r = applyAction(state, { type: 'endTurn' });
    if (!r.ok) throw new Error(r.reason);
    seenBy(state, r.state, 0);
    seenBy(state, r.state, 1);
    earlier.push(new WeakRef(state));
    state = r.state;
  }
  return { last: state, earlier };
}

test('seenBy keeps no earlier state alive: while the latest state lives, the states before it can still be freed', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc') as () => void;
  const { last, earlier } = askedChain(6);
  // A WeakRef holds its target until the current job ends.
  await new Promise((r) => setTimeout(r, 0));
  gc();
  expect(earlier.filter((w) => w.deref() !== undefined).length).toBe(0);
  expect(last.units.length).toBeGreaterThan(0);   // the latest state was alive through the collection
});

test('a melee kill slides the killer into the tile: the fall is drawn where the victim stood, and the viewer waits for the slide', () => {
  const { s, rider } = killPosition();
  const r = applyAction(s, { type: 'attack', unit: rider.id, target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  expect(r.events).toContainEqual({ type: 'advanced', unit: rider.id, from: '0,0', to: '1,0' });
  const fx = effectsFor(r.events, s, r.state, new Set(Object.keys(s.tiles)), everyone(s, r.state), 0);
  expect(fx.find((f) => f.kind === 'fall')).toMatchObject({ at: '1,0' });
  expect(watchMs([{ type: 'advanced', unit: rider.id, from: '0,0', to: '1,0' }], s, r.state, 1)).toBe(EFFECT_MS);
});
test('an advance by a unit the viewer never sees is not waited for', () => {
  const s = blankMatch(); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const scout = addUnit(s, 'scout', 0, 3, -1);
  const after = structuredClone(s); after.units.find((u) => u.id === scout.id)!.pos = '3,0';
  expect(playerView(after, 1).units.some((u) => u.id === scout.id)).toBe(false);
  expect(watchMs([{ type: 'advanced', unit: scout.id, from: '3,-1', to: '3,0' }], s, after, 1)).toBe(0);
});

test('a chain the level-up ended says so over the unit, after the trait name', () => {
  const s = blankMatch(); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const k = addUnit(s, 'knight', 0, 1, 0);
  const all = new Set(Object.keys(s.tiles));
  const fx = effectsFor([{ type: 'heroTrait', unit: k.id, trait: 'fierce', hero: false }, { type: 'chainEnded', unit: k.id }], s, s, all, everyone(s), 0);
  expect(fx.map((e) => (e.kind === 'number' ? e.text : e.kind))).toEqual([T.heroTrait.fierce.name, T.ui.chainEnded]);
  expect(fx[1]!.delay).toBeGreaterThan(fx[0]!.delay);
  expect(effectsFor([{ type: 'chainEnded', unit: k.id }], s, s, all, new Set(), 1)).toEqual([]);
});
test('a trait shows its name over the unit; a non-gold find shows its words to the claimer only', () => {
  const s = blankMatch(); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const u = addUnit(s, 'warrior', 0, 1, 0);
  const all = new Set(Object.keys(s.tiles));
  const trait = effectsFor([{ type: 'heroTrait', unit: u.id, trait: 'tireless', hero: false }], s, s, all, everyone(s), 0);
  expect(trait).toEqual([{ kind: 'number', at: '1,0', text: T.heroTrait.tireless.name, tone: 'hero', delay: 0 }]);
  // A unit the viewer cannot see earns nothing on screen.
  expect(effectsFor([{ type: 'heroTrait', unit: u.id, trait: 'tireless', hero: false }], s, s, all, new Set(), 1)).toEqual([]);
  const finds: [GameEvent, string][] = [
    [{ type: 'treasure', at: '2,0', outcome: 'draught' }, T.treasure.draught],
    [{ type: 'treasure', at: '2,0', outcome: 'mercenary' }, T.treasure.mercenary],
    [{ type: 'treasure', at: '2,0', outcome: 'relic', trait: 'fierce' }, T.heroTrait.fierce.name],
  ];
  for (const [e, text] of finds) {
    expect(effectsFor([e], s, s, all, everyone(s), 0)).toEqual([{ kind: 'number', at: '2,0', text, tone: 'find', delay: 0, ms: TREASURE_TEXT_MS }]);
    expect(effectsFor([e], s, s, all, everyone(s), 1)).toEqual([{ kind: 'burst', at: '2,0', tone: 'treasure', delay: 0 }]);
  }
});

test('buildings3d: a claim opens the chest for both sides where it is seen, and nowhere it is not', () => {
  const s = blankMatch(); addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const all = new Set(Object.keys(s.tiles));
  for (const e of [
    { type: 'treasure', at: '2,0', outcome: 'draught' }, { type: 'treasure', at: '2,0', outcome: 'gold' },
  ] as GameEvent[]) {
    for (const viewer of [0, 1] as const) {
      const fx = effectsFor([e], s, s, all, everyone(s), viewer);
      // The claimer sees the find (or the gold, when it shows a sum), the other side the burst: a chest opens either way.
      if (fx.length > 0) expect(claimsOf(fx), `${e.type} ${viewer}`).toEqual([{ at: '2,0', delay: 0 }]);
    }
    expect(claimsOf(effectsFor([e], s, s, new Set(), everyone(s), 1))).toEqual([]);
  }
  // Other numbers and bursts open nothing; a tile is opened once.
  expect(claimsOf([
    { kind: 'number', at: '1,0', text: '-2', tone: 'hurt', delay: 0 }, { kind: 'burst', at: '1,0', tone: 'build', delay: 0 },
    { kind: 'burst', at: '3,0', tone: 'treasure', delay: 120 }, { kind: 'number', at: '3,0', text: 'x', tone: 'find', delay: 240 },
  ])).toEqual([{ at: '3,0', delay: 120 }]);
});

test('what a claimed treasure gave stays up three times as long as other effects', () => {
  expect(TREASURE_TEXT_MS).toBe(EFFECT_MS * 3);
});

test('a blockade shows the gold it cut on the city, to its owner only (rules 8)', () => {
  const s = blankMatch();
  const c = addCity(s, 0, 0, 0, { level: 4 });
  addCity(s, 1, 0, -3);
  addUnit(s, 'warrior', 1, 1, 0); addUnit(s, 'warrior', 1, 0, 1); addUnit(s, 'warrior', 1, -1, 0);
  s.current = 1; s.players[0]!.turnsTaken = 1;
  const r = applyAction(s, { type: 'endTurn' });
  if (!r.ok) throw new Error(r.reason);
  const e = r.events.find((x) => x.type === 'blockaded') as Extract<GameEvent, { type: 'blockaded' }>;
  expect(e.gold).toBe(Math.max(CONFIG.blockade.minCut, Math.floor(4 * CONFIG.blockade.cut)));
  const all = new Set(Object.keys(s.tiles));
  expect(effectsFor(r.events, s, r.state, all, everyone(s, r.state), 0)).toContainEqual(expect.objectContaining({ kind: 'number', at: c.pos, text: T.ui.blockadeCut(e.gold) }));
  expect(effectsFor(r.events, s, r.state, all, everyone(s, r.state), 1).some((f) => f.kind === 'number' && f.at === c.pos)).toBe(false);
});

test('a unit killed takes its sight with it, but the viewer still sees the blow that killed it, and its fall', () => {
  const s = blankMatch();
  const killer = addUnit(s, 'warrior', 1, 0, 0);
  const victim = addUnit(s, 'archer', 0, 1, 0, { hp: 1 });
  const events: GameEvent[] = [
    { type: 'attacked', unit: killer.id, target: victim.id, damage: 5, counter: 0 },
    { type: 'died', unit: victim.id },
  ];
  // After the action the viewer sees neither tile; before it, both.
  const none = new Set<string>();
  const before = new Set(['0,0', '1,0']);
  expect(effectsFor(events, s, s, none, everyone(s), 0)).toEqual([]);
  const fx = effectsFor(events, s, s, none, everyone(s), 0, before);
  expect(fx).toContainEqual({ kind: 'lunge', unit: killer.id, from: '0,0', toward: '1,0', delay: 0, target: victim.id, counter: false });
  expect(fx.some((f) => f.kind === 'fall')).toBe(true);
  // Nothing about a tile seen at neither time.
  expect(effectsFor(events, s, s, none, everyone(s), 0, new Set(['5,5']))).toEqual([]);
});

test('the AI waits no longer for a move whose start the viewer did not see than for a unit appearing', () => {
  const s = blankMatch();
  const u = addUnit(s, 'warrior', 1, -3, 0);
  addUnit(s, 'scout', 0, 4, -1); // the viewer's own unit: it sees the end, not the start
  const after = structuredClone(s);
  after.units[0]!.pos = '3,0';
  const events: GameEvent[] = [{ type: 'moved', unit: u.id, from: '-3,0', to: '3,0' }];
  const { visible, visibleBefore } = seenBy(s, after, 0);
  expect(visible.has('3,0')).toBe(true);
  expect(visibleBefore.has('-3,0') || visible.has('-3,0')).toBe(false);
  expect(watchMs(events, s, after, 0, true)).toBe(EFFECT_MS);
});

test('rules 11: a smoke shows a cloud over each friend it veiled and the word on the tile aimed at, to its owner only', () => {
  const s = blankMatch({ factions: ['woodland', 'mongols'] });
  const keeper = addUnit(s, 'smokeKeeper', 0, 0, 0);
  addUnit(s, 'skirmisher', 0, 1, 0);
  addUnit(s, 'warrior', 0, 2, 0);
  const r = applyAction(s, { type: 'ability', unit: keeper.id, ability: 'smoke', target: '1,0' });
  if (!r.ok) throw new Error(r.reason);
  const all = new Set(Object.keys(r.state.tiles));
  const ids = everyone(s, r.state);
  const fx = effectsFor(r.events, s, r.state, all, ids, 0);
  // The Keeper on 0,0, the Skirmisher on 1,0 and the Warrior on 2,0: all on or next to 1,0.
  expect(fx.filter((f) => f.kind === 'smoke').map((f) => f.at).sort()).toEqual(['0,0', '1,0', '2,0']);
  expect(fx.find((f) => f.kind === 'number')).toMatchObject({ at: '1,0', text: T.ui.veiledWord, tone: 'smoke' });
  expect(effectsFor(r.events, s, r.state, all, ids, 1)).toEqual([]);
});

test('rules 18: a sold unit fades where it stood as a coin floats up, for whoever could see it', () => {
  const s = blankMatch(); addCity(s, 0, 0, 0); addCity(s, 1, 0, -3);
  const u = addUnit(s, 'warrior', 0, 1, 0);
  const r = applyAction(s, { type: 'sell', unit: u.id });
  if (!r.ok) throw new Error(r.reason);
  const all = new Set(Object.keys(s.tiles));
  const fx = effectsFor(r.events, s, r.state, all, everyone(s, r.state), 0);
  expect(fx).toEqual([
    { kind: 'fall', unit: u.id, unitType: 'warrior', owner: 0, at: '1,0', delay: 0, sold: true },
    { kind: 'coin', at: '1,0', delay: 0 },
  ]);
  expect(watchMs(r.events, s, r.state, 0)).toBe(SOLD_MS);
  // the tile went dark with the sale: still watched by one who saw it before
  expect(effectsFor(r.events, s, r.state, new Set(), everyone(s, r.state), 0, all)).toHaveLength(2);
  // out of sight, or hidden from the viewer: nothing at all, so a sale tells a rival nothing
  expect(effectsFor(r.events, s, r.state, new Set(), everyone(s, r.state), 1, new Set())).toEqual([]);
  expect(effectsFor(r.events, s, r.state, all, new Set(), 1)).toEqual([]);
});
