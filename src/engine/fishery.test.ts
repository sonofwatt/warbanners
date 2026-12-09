// rules 12: the Boats tech and the Fishery (a fishing boat) on a fish tile.
import { expect, test } from 'vitest';
import { applyAction, legalActions } from './apply';
import { CONFIG } from './data/config';
import { TECHS } from './data/techs';
import { techPrice } from './tech';
import { cityById } from './state';
import { addCity, blankMatch, give, must, setTile } from './testkit';
import { RULES_VERSION } from './types';

test('rules 12', () => {
  expect(RULES_VERSION).toBeGreaterThanOrEqual(12);   // rules 13 raised the Hoplite's cost
  expect(TECHS.boats).toEqual({ tier: 2, requires: 'fishing', branch: 'waters', row: 'bottom' });
});

test('Boats needs Fishing and costs a column 2 price', () => {
  const s = blankMatch(); addCity(s, 0, 0, 0);
  expect(legalActions(s)).not.toContainEqual({ type: 'research', tech: 'boats' });
  give(s, 0, 'fishing');
  expect(legalActions(s)).toContainEqual({ type: 'research', tech: 'boats' });
  const t = must(applyAction(s, { type: 'research', tech: 'boats' }));
  expect(t.players[0]!.techs).toContain('boats');
  expect(t.players[0]!.gold).toBe(s.players[0]!.gold - techPrice(s, 0, 'boats'));
});

test('a Fishery goes on a fish tile in your territory, for 4 gold and 2 growth', () => {
  const s = blankMatch(); const c = addCity(s, 0, 0, 0);
  setTile(s, 1, 0, { terrain: 'water', resource: 'fish' });
  setTile(s, 0, 1, { terrain: 'water', resource: null });
  setTile(s, 3, 0, { terrain: 'water', resource: 'fish' });   // outside the territory
  expect(applyAction(s, { type: 'build', at: '1,0', building: 'fishery' })).toEqual({ ok: false, reason: 'missing tech' });
  give(s, 0, 'fishing', 'boats');
  expect(legalActions(s).filter((a) => a.type === 'build' && a.building === 'fishery')).toEqual([{ type: 'build', at: '1,0', building: 'fishery' }]);
  expect(applyAction(s, { type: 'build', at: '0,1', building: 'fishery' })).toEqual({ ok: false, reason: 'wrong tile' });   // water, no fish
  expect(applyAction(s, { type: 'build', at: '-1,0', building: 'fishery' })).toEqual({ ok: false, reason: 'wrong tile' });   // a field
  expect(applyAction(s, { type: 'build', at: '3,0', building: 'fishery' })).toEqual({ ok: false, reason: 'not your territory' });
  const gold = s.players[0]!.gold;
  const t = must(applyAction(s, { type: 'build', at: '1,0', building: 'fishery' }));
  expect(CONFIG.buildings.fishery).toMatchObject({ cost: 4, growth: 2, income: 0 });   // rules 17: 4 (was 5)
  expect(t.players[0]!.gold).toBe(gold - 4);
  expect(t.tiles['1,0']).toMatchObject({ terrain: 'water', resource: 'fish', building: 'fishery' });
  expect(cityById(t, c.id)).toMatchObject({ level: 2, growth: 0 });   // the 2 growth fills level 1's bar of 2
  expect(applyAction(t, { type: 'build', at: '1,0', building: 'fishery' })).toEqual({ ok: false, reason: 'already built' });
  expect(legalActions(t)).not.toContainEqual({ type: 'harvest', at: '1,0' });   // a built tile takes no harvest
});

test('a harvested fish tile still takes its Fishery; a Fishery tile takes no harvest', () => {
  const s = blankMatch(); addCity(s, 0, 0, 0); give(s, 0, 'fishing', 'boats');
  setTile(s, 1, 0, { terrain: 'water', resource: 'fish' });
  let t = must(applyAction(s, { type: 'harvest', at: '1,0' }));
  expect(t.tiles['1,0']).toMatchObject({ resource: 'fish', harvested: true });
  t = must(applyAction(t, { type: 'build', at: '1,0', building: 'fishery' }));
  expect(t.tiles['1,0']!.building).toBe('fishery');
  const u = blankMatch(); addCity(u, 0, 0, 0); give(u, 0, 'fishing', 'boats');
  setTile(u, 1, 0, { terrain: 'water', resource: 'fish' });
  const b = must(applyAction(u, { type: 'build', at: '1,0', building: 'fishery' }));
  expect(applyAction(b, { type: 'harvest', at: '1,0' }).ok).toBe(false);
});
