// rules 12: a Fishery's fishing boat takes the place of its tile's fish in the 3D look.
import { expect, test } from 'vitest';
import { BOAT, BOB, boatBob, boatSpots } from './boatLayout';
import { boatParts } from './boats';
import { GL_BUILDING } from './input';
import type { GlMap, GlTile } from './input';
import { centre, INR, shownResource, tileSetup, WATER_Y } from './layout';
import { fishSpots } from './waterLayout';

const bare: GlTile = { terrain: 'field', resource: null, harvested: false, building: null, village: false, treasure: false, road: false, city: false, town: null };
const water = (t: Partial<GlTile> = {}): GlTile => ({ ...bare, terrain: 'water', ...t });

/** A lake round 0,0: a Fishery at the middle, an unbuilt fish tile beside it, fields round. */
function lake(): GlMap {
  const tiles: Record<string, GlTile> = {};
  for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (Math.abs(q + r) <= 3) tiles[`${q},${r}`] = { ...bare };
  for (const k of ['1,0', '-1,0', '0,1', '0,-1', '1,-1', '-1,1']) tiles[k] = water();
  tiles['0,0'] = water({ resource: 'fish', building: 'fishery' });
  tiles['1,0'] = water({ resource: 'fish' });
  return { radius: 4, tiles, fog: [] };
}

test('the boat replaces the fish: a boat on the Fishery, fish only on the unbuilt fish tile', () => {
  const map = lake();
  expect(boatSpots(map).map((b) => b.key)).toEqual(['0,0']);
  expect(fishSpots(map).map((f) => f.key)).toEqual(['1,0']);
  expect(shownResource(map.tiles['0,0']!)).toBeNull();
  expect(tileSetup(map, '0,0').props.filter((p) => p.kind === 'fish')).toEqual([]);
  expect(tileSetup(map, '1,0').props.filter((p) => p.kind === 'fish')).toHaveLength(1);
  expect(GL_BUILDING.has('fishery')).toBe(true);   // the svg leaves the tile to the 3D look
});

test('the boat floats on the water, on its tile, and nowhere but a Fishery', () => {
  const [b] = boatSpots(lake());
  const c = centre(0, 0);
  expect(b!.y).toBe(WATER_Y);
  expect(Math.hypot(b!.x - c.x, b!.z - c.z)).toBeLessThan(INR / 3);
  const none = lake();
  none.tiles['0,0'] = water({ resource: 'fish' });
  none.tiles['-1,0'] = { ...bare, building: 'farm' };
  expect(boatSpots(none)).toEqual([]);
});

test('the boat bobs gently and stands still with the clock', () => {
  expect(boatBob(0, 0)).toEqual({ rise: 0, roll: BOB.roll * Math.sin(1.1), pitch: BOB.pitch * Math.sin(2.3) });
  for (let t = 0; t < 20; t += 0.37) {
    const p = boatBob(t, 1.3);
    expect(Math.abs(p.rise)).toBeLessThanOrEqual(BOB.rise);
    expect(Math.abs(p.roll)).toBeLessThanOrEqual(BOB.roll);
    expect(Math.abs(p.pitch)).toBeLessThanOrEqual(BOB.pitch);
  }
  expect(boatBob(5, 0.4)).toEqual(boatBob(5, 0.4));
  expect(boatBob(5, 0.4)).not.toEqual(boatBob(5, 2.4));   // two boats do not rock in step
});

test('the boat: a hull about its length, sitting on the waterline, with the rod tip high over the stern', () => {
  const { parts, still } = boatParts();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of parts) {
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    x0 = Math.min(x0, bb.min.x); x1 = Math.max(x1, bb.max.x); y0 = Math.min(y0, bb.min.y); y1 = Math.max(y1, bb.max.y);
    expect(g.attributes.color).toBeDefined();
    expect(g.attributes.aOut).toBeDefined();
  }
  const s = BOAT.size;
  expect(x1).toBeCloseTo((BOAT.length / 2) * s, 0);                 // the stem
  expect(x0).toBeLessThan(-(BOAT.length / 2 + 5) * s);              // the rod reaches out past the stern
  expect(y0).toBeGreaterThan(-1 * s);                               // barely under the waterline
  expect(y1).toBeGreaterThan((BOAT.rodTip - 1) * s);
  expect(still.length).toBe(2);                                     // the rings round the hull and the float
  for (const g of [...parts, ...still]) g.dispose();
});
