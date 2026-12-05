import { expect, test } from 'vitest';
import { applyAction } from './apply';
import { addCity, addUnit, blankMatch, setTile } from './testkit';

// The moved event carries the tiles the move went through, so the board walks the unit round an obstacle.

test('a move round water says which tiles it went through, ending on its target', () => {
  const s = blankMatch();
  addCity(s, 0, 0, 4);
  addCity(s, 1, 0, -4);
  const rider = addUnit(s, 'horseman', 0, 0, 0, { mp: 5 }).id;
  setTile(s, 1, 0, { terrain: 'water' });
  const r = applyAction(s, { type: 'move', unit: rider, to: '2,-1' });
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.events).toContainEqual({ type: 'moved', unit: rider, from: '0,0', to: '2,-1', path: ['1,-1', '2,-1'] });
});

test('a one tile move has a one tile path', () => {
  const s = blankMatch();
  addCity(s, 0, 0, 4);
  addCity(s, 1, 0, -4);
  const w = addUnit(s, 'warrior', 0, 0, 0).id;
  const r = applyAction(s, { type: 'move', unit: w, to: '1,0' });
  expect(r.ok && r.events).toContainEqual({ type: 'moved', unit: w, from: '0,0', to: '1,0', path: ['1,0'] });
});
