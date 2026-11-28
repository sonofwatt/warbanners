// The AI with three seats and allies: an ally's units are no threat and no target, an ally's cities are no prize.
import { expect, test } from 'vitest';
import { CONFIG, applyAction, areFoes } from '../engine';
import type { FactionId, MatchState } from '../engine';
import { addCity, addUnit, blankMatch, must } from '../engine/testkit';
import { dangerMap, objectives, valueOf } from './assess';
import type { Ctx } from './assess';
import { gapOf } from './adapt';
import { aiInputFor, believedState } from './input';
import { PERSONAS } from './persona';
import { planTurn } from './plan';
import { runMatch } from './sim';
import type { SimOpts } from './sim';
import { skillFor } from './skill';
import { LEVEL_DIAL } from './types';

const THREE: FactionId[] = ['spartans', 'mongols', 'woodland'];

// 2v1 on a blank board: seat 0 alone, seats 1 and 2 allies. Each holds one city.
function pair(teams: number[] = [0, 1, 1]): MatchState {
  const s = blankMatch({ factions: THREE, radius: 5, teams });
  addCity(s, 0, -4, 0); addCity(s, 1, 4, 0); addCity(s, 2, 0, 4);
  s.current = 1;
  return s;
}

function ctxFor(b: MatchState, me: number): Ctx {
  const persona = PERSONAS[b.players[me]!.faction];
  return { me, skill: skillFor(LEVEL_DIAL.normal), persona, danger: dangerMap(b, me), goals: objectives(b, me, persona), hurt: new Set() };
}

test('the input carries the teams, and the believed state keeps them', () => {
  const s = pair();
  const input = aiInputFor(s, 1);
  expect(input.team).toBe(1);
  expect(input.rivals.map((r) => r.team)).toEqual([0, 1]);
  expect(input.view.teams).toEqual([0, 1, 1]);
  const b = believedState(input);
  expect(b.teams).toEqual([0, 1, 1]);
  expect(areFoes(b, 1, 2)).toBe(false);
  expect(areFoes(b, 1, 0)).toBe(true);
});

test('two seats: no team anywhere in the input or the believed state', () => {
  const s = blankMatch();
  addCity(s, 0, 0, 3); addCity(s, 1, 0, -3);
  const input = aiInputFor(s, 0);
  expect('team' in input).toBe(false);
  expect(input.rivals.every((r) => !('team' in r))).toBe(true);
  expect('teams' in believedState(input)).toBe(false);
});

test('an ally unit is no danger and no reason to defend; a foe unit is', () => {
  const s = pair();
  addUnit(s, 'warrior', 2, 3, 0);              // the ally beside seat 1's city
  const b = believedState(aiInputFor(s, 1));
  expect(Object.values(dangerMap(b, 1)).every((v) => v === 0)).toBe(true);
  expect(objectives(b, 1, PERSONAS.mongols).some((g) => g.kind === 'defend')).toBe(false);
  const t = pair();
  addUnit(t, 'warrior', 0, 3, 0);              // a foe there instead
  const bt = believedState(aiInputFor(t, 1));
  expect(dangerMap(bt, 1)['4,0']).toBeGreaterThan(0);
  expect(objectives(bt, 1, PERSONAS.mongols).some((g) => g.kind === 'defend' && g.at === '4,0')).toBe(true);
});

test('an ally city is no objective; a foe city and a resigned ally city are', () => {
  const s = pair();
  const b = believedState(aiInputFor(s, 1));
  const prizes = objectives(b, 1, PERSONAS.mongols).filter((g) => g.kind === 'enemyCity' || g.kind === 'enemyCapital').map((g) => g.at);
  expect(prizes).not.toContain('0,4');
  expect(prizes).toContain('-4,0');
  const out = must(applyAction(pair(), { type: 'resign', player: 2 }));
  out.current = 1;
  const after = believedState(aiInputFor(out, 1));
  const open = objectives(after, 1, PERSONAS.mongols).filter((g) => g.kind === 'enemyCity').map((g) => g.at);
  expect(open).toContain('0,4');
});

test('an ally unit and city neither add to nor take from the value', () => {
  const s = pair();
  const b = believedState(aiInputFor(s, 1));
  const v = valueOf(b, ctxFor(b, 1));
  const t = pair();
  addUnit(t, 'warrior', 2, 0, 2);
  t.cities = t.cities.filter((c) => c.owner !== 2);
  const bt = believedState(aiInputFor(t, 1));
  expect(valueOf(bt, ctxFor(bt, 1))).toBeCloseTo(v, 9);
});

test('the planner never plans against an ally, and the plan is legal', () => {
  const s = pair();
  s.players[1]!.techs.push('riding');
  const rider = addUnit(s, 'horseman', 1, 1, 0);
  addUnit(s, 'warrior', 2, 2, 0, { hp: 2 });   // a weak ally beside it
  const plan = planTurn(aiInputFor(s, 1), { dial: LEVEL_DIAL.hard, seed: 5, refused: [] });
  expect(plan.actions.some((a) => a.type === 'attack')).toBe(false);
  let state = s;
  for (const a of plan.actions) state = must(applyAction(state, a));
  expect(state.units.find((u) => u.owner === 2)!.hp).toBe(2);
  expect(state.units.some((u) => u.id === rider.id)).toBe(true);
});

test('the adaptive gap sets the team against the average foe team', () => {
  const s = pair();
  const two = blankMatch(); addCity(two, 0, 0, 3); addCity(two, 1, 0, -3);
  expect(gapOf(two, 0)).toBeCloseTo(0, 9);
  expect(gapOf(s, 1)).toBeGreaterThan(0);      // two cities against one
  expect(gapOf(s, 0)).toBeLessThan(0);
});

test('a short three seat sim runs, 1v1v1 and 2v1, and is repeatable', () => {
  const o: SimOpts = { seed: 2, factions: ['spartans', 'mongols', 'woodland'], seats: [{ level: 'easy' }, { level: 'easy' }, { level: 'easy' }], maxRounds: 4 };
  const free = runMatch(o);
  expect(free.sides).toHaveLength(3);
  expect(free.teams).toEqual([0, 1, 2]);
  expect(free.rounds).toBe(4);
  const duo = runMatch({ ...o, teams: [0, 0, 1] });
  expect(duo).toEqual(runMatch({ ...o, teams: [0, 0, 1] }));
  expect(duo.winners!.length === 0 || duo.winners!.length === 1 || duo.winners!.length === 2).toBe(true);
  expect(CONFIG.capitals3).toHaveLength(3);
});
