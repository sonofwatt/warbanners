// rules 12: the AI researches Boats and builds a Fishery (a fishing boat) on a fish tile in its territory, as it does
// the other improvements: the planner reads the buildings and techs from the engine's data.
import { expect, test } from 'vitest';
import { TECHS } from '../engine';
import type { MatchState, TechId } from '../engine';
import { addCity, blankMatch, give, setTile } from '../engine/testkit';
import { aiInputFor } from './input';
import { planTurn } from './plan';

function fishCoast(techs: TechId[]): MatchState {
  const s = blankMatch();
  addCity(s, 0, 0, 2); addCity(s, 1, 0, -3);
  setTile(s, 1, 2, { terrain: 'water', resource: 'fish' });
  give(s, 0, ...techs);
  s.players[0]!.gold = 40;
  return s;
}

const allBut = (t: TechId): TechId[] => (Object.keys(TECHS) as TechId[]).filter((x) => x !== t);

test('with a fish tile at home and everything else known, the AI researches Boats', () => {
  for (const dial of [0.5, 1]) {
    const plan = planTurn(aiInputFor(fishCoast(allBut('boats')), 0), { dial, seed: 3, refused: [] });
    expect(plan.actions).toContainEqual({ type: 'research', tech: 'boats' });
  }
});

test('with Boats known, the AI builds a Fishery on its fish tile', () => {
  for (const dial of [0.5, 1]) {
    const plan = planTurn(aiInputFor(fishCoast(Object.keys(TECHS) as TechId[]), 0), { dial, seed: 3, refused: [] });
    expect(plan.actions).toContainEqual({ type: 'build', at: '1,2', building: 'fishery' });
  }
});

test('without a fish tile Boats gives nothing, so the AI leaves it', () => {
  const s = fishCoast(allBut('boats'));
  setTile(s, 1, 2, { terrain: 'water', resource: null });
  const plan = planTurn(aiInputFor(s, 0), { dial: 1, seed: 3, refused: [] });
  expect(plan.actions).not.toContainEqual({ type: 'research', tech: 'boats' });
});
