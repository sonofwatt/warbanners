import { expect, test } from 'vitest';
import type { MatchState } from '../../engine';
import { addCity, addUnit, blankMatch, setTile } from '../../engine/testkit';
import { hiddenNow, matchData } from './Match';

// The slashed eye (David, 2026-12-04): only on an own unit that can hide, stands in cover and no enemy sees right now.

function setup(terrain: 'field' | 'forest' | 'mountain'): { s: MatchState; scout: number } {
  const s = blankMatch();
  addCity(s, 0, 0, 4);
  addCity(s, 1, 0, -4);
  setTile(s, 0, 0, { terrain });
  const scout = addUnit(s, 'scout', 0, 0, 0).id;
  return { s, scout };
}
const unit = (s: MatchState, id: number) => s.units.find((u) => u.id === id)!;

test('a scout in a forest or on a mountain with no enemy near shows the eye; on open ground it does not', () => {
  for (const t of ['forest', 'mountain'] as const) {
    const { s, scout } = setup(t);
    expect(hiddenNow(s, unit(s, scout)), t).toBe(true);
    expect(matchData(s, 0, { kind: 'none' }).hidden.has(scout), t).toBe(true);
  }
  const { s, scout } = setup('field');
  expect(hiddenNow(s, unit(s, scout))).toBe(false);
  expect(matchData(s, 0, { kind: 'none' }).hidden.has(scout)).toBe(false);
});

test('an enemy next to it, or one that has found it, takes the eye away', () => {
  const near = setup('forest');
  addUnit(near.s, 'warrior', 1, 1, 0);
  expect(hiddenNow(near.s, unit(near.s, near.scout))).toBe(false);

  const found = setup('forest');
  unit(found.s, found.scout).found = { by: [1], at: '0,0' };
  expect(hiddenNow(found.s, unit(found.s, found.scout))).toBe(false);
});

test('a unit that cannot hide shows no eye, even in a forest', () => {
  const { s } = setup('forest');
  const w = addUnit(s, 'warrior', 0, 0, 1);
  setTile(s, 0, 1, { terrain: 'forest' });
  expect(hiddenNow(s, unit(s, w.id))).toBe(false);
});
