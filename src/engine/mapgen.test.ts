import { describe, expect, test } from 'vitest';
import { generateMap, generateMap3, isConnected } from './mapgen';
import { distance, key, mirror, neighbors, parseKey, range, rotate } from './hex';
import { CONFIG } from './data/config';
import type { Tile } from './types';

const seeds = [1, 2, 3, 42, 1000, 123456];
test.each(seeds)('seed %i: symmetric, complete, connected', (seed) => {
  const m = generateMap(seed, 6);
  expect(Object.keys(m.tiles)).toHaveLength(127);
  for (const k of Object.keys(m.tiles)) {
    const a = m.tiles[k]!, b = m.tiles[key(mirror(parseKey(k)))]!;
    expect([b.terrain, b.resource, b.village, b.treasure]).toEqual([a.terrain, a.resource, a.village, a.treasure]);
  }
  expect(m.villages).toHaveLength(6);
  expect(m.treasures).toHaveLength(4);
  for (const c of ['-2,5', '2,-5']) expect(m.tiles[c]).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
  expect(m.tiles['0,0']).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
  for (const n of neighbors({ q: -2, r: 5 })) { const t = m.tiles[key(n)]; if (t) expect(t.terrain).not.toBe('water'); }
  for (const v of m.villages) {
    expect(m.tiles[v]).toMatchObject({ terrain: 'field', resource: null, village: true });
    expect(distance(parseKey(v), { q: -2, r: 5 })).toBeGreaterThanOrEqual(3);
    expect(distance(parseKey(v), { q: 2, r: -5 })).toBeGreaterThanOrEqual(3);
  }
  expect(isConnected(m.tiles, '-2,5', ['2,-5', ...m.villages, ...m.treasures])).toBe(true);
});
test('same seed, same map; different seed, different map', () => {
  expect(generateMap(42, 6)).toEqual(generateMap(42, 6));
  expect(generateMap(42, 6).tiles).not.toEqual(generateMap(43, 6).tiles);
});
test('isConnected sees water as a wall', () => {
  const m = generateMap(1, 6);
  for (const n of neighbors({ q: 2, r: -5 })) { const t = m.tiles[key(n)]; if (t) t.terrain = 'water'; }
  expect(isConnected(m.tiles, '-2,5', ['2,-5'])).toBe(false);
});
test('capital tiles are plain fields across many seeds', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const m = generateMap(seed, 6);
    for (const c of ['-2,5', '2,-5']) expect(m.tiles[c], `seed ${seed}`).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
  }
});
describe('spacing and shape', () => {
  test.each(seeds)('seed %i: spacing, treasures, cityId', (seed) => {
    const m = generateMap(seed, 6);
    for (let i = 0; i < m.villages.length; i++) for (let j = i + 1; j < m.villages.length; j++) {
      expect(distance(parseKey(m.villages[i]!), parseKey(m.villages[j]!))).toBeGreaterThanOrEqual(3);
    }
    for (const t of m.treasures) {
      expect(m.tiles[t]).toMatchObject({ treasure: true, resource: null });
      for (const v of m.villages) expect(distance(parseKey(t), parseKey(v))).toBeGreaterThanOrEqual(2);
    }
    for (const t of Object.values(m.tiles)) expect(t.cityId).toBeNull();
    expect(m.attempts).toBeGreaterThanOrEqual(1);
  });
});

// Golden fingerprints of the two seat map: it changes only with a rules version that means it to.
const fnv = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
};
test('the two seat map is unchanged (golden seeds)', () => {
  // rules 16: re-taken for the rarer mountains (the three seat map had not landed when the first set was taken)
  const golden: Record<string, string> = {
    '1/1': '2b7969b7', '1/2': '1182da35', '1/4': '107f5c6a', '7/1': '5d92f5d6', '7/2': 'f8deb41a', '7/4': 'd14389f5',
    '42/1': '71f3bb88', '42/2': '61a6753b', '42/4': 'f0fce1a7', '1000/1': 'c9573524', '1000/2': '6c4a28a6',
    '1000/4': '13d0c614', '123456/1': '18d0b2c5', '123456/2': 'ca1089b8', '123456/4': '5eb0b588',
  };
  for (const [k, want] of Object.entries(golden)) {
    const [seed, per] = k.split('/').map(Number);
    expect(fnv(JSON.stringify(generateMap(seed!, 6, per!))), k).toBe(want);
  }
});

describe('three seat map', () => {
  const caps = CONFIG.capitals3;
  const face = (t: Tile): unknown[] => [t.terrain, t.resource, t.village, t.treasure];
  const tileCount = 3 * CONFIG.mapRadius3 * (CONFIG.mapRadius3 + 1) + 1;

  test('each capital is the 120 degree rotation of the one before', () => {
    for (let i = 0; i < 3; i++) expect(key(rotate(parseKey(caps[i]!)))).toBe(caps[(i + 1) % 3]);
  });

  test.each([1, 2, 3, 42, 1000, 123456])('seed %i: symmetric, capitals, centre, counts, spacing, connected', (seed) => {
    const m = generateMap3(seed);
    expect(Object.keys(m.tiles)).toHaveLength(tileCount);
    for (const k of Object.keys(m.tiles)) {
      const a = m.tiles[k]!;
      const r1 = rotate(parseKey(k));
      expect(face(m.tiles[key(r1)]!), k).toEqual(face(a));
      expect(face(m.tiles[key(rotate(r1))]!), k).toEqual(face(a));
      expect(a.cityId).toBeNull();
    }
    expect(m.tiles['0,0']).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
    for (const c of caps) {
      expect(m.tiles[c]).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
      for (const n of neighbors(parseKey(c))) { const t = m.tiles[key(n)]; if (t) expect(t.terrain).not.toBe('water'); }
    }
    expect(m.villages).toHaveLength(3 * CONFIG.mapgen.villagesPerHalf);
    expect(m.treasures).toHaveLength(3 * CONFIG.mapgen.treasuresPerHalf);
    const g = CONFIG.mapgen;
    for (const v of m.villages) {
      expect(m.tiles[v]).toMatchObject({ terrain: 'field', resource: null, village: true });
      for (const c of caps) expect(distance(parseKey(v), parseKey(c))).toBeGreaterThanOrEqual(g.villageMinDistance);
      for (const w of m.villages) if (w !== v) expect(distance(parseKey(v), parseKey(w))).toBeGreaterThanOrEqual(g.villageMinDistance);
    }
    for (const t of m.treasures) {
      expect(m.tiles[t]).toMatchObject({ treasure: true, resource: null });
      for (const c of caps) expect(distance(parseKey(t), parseKey(c))).toBeGreaterThanOrEqual(g.treasureMinCapitalDistance);
      for (const f of [...m.villages, ...m.treasures]) if (f !== t) expect(distance(parseKey(t), parseKey(f))).toBeGreaterThanOrEqual(g.treasureMinFeatureDistance);
    }
    expect(isConnected(m.tiles, caps[0], [caps[1], caps[2], ...m.villages, ...m.treasures])).toBe(true);
  });

  test('each seat has the same land within 3 of its capital', () => {
    // A capital sits near the rim, so some of the 37 hexes within 3 are off the map: those must match too.
    const look = (t: Tile | undefined): string => (t ? face(t).join('/') : 'off');
    for (let seed = 1; seed <= 20; seed++) {
      const m = generateMap3(seed);
      const tally = caps.map((c) => range(parseKey(c), 3).map((h) => look(m.tiles[key(h)])).sort().join(' '));
      expect(tally[1], `seed ${seed}`).toBe(tally[0]);
      expect(tally[2], `seed ${seed}`).toBe(tally[0]);
      for (const h of range(parseKey(caps[0]), 3)) {
        const a = look(m.tiles[key(h)]);
        expect(look(m.tiles[key(rotate(h))]), `seed ${seed} ${key(h)}`).toBe(a);
        expect(look(m.tiles[key(rotate(rotate(h)))]), `seed ${seed} ${key(h)}`).toBe(a);
      }
    }
  });

  test('chest settings: treasures per third', () => {
    for (const [per, want] of [[CONFIG.mapgen.treasuresFew!, 1], [CONFIG.mapgen.treasuresMany!, 4]] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        const m = generateMap3(seed, per);
        expect(m.treasures.length, `seed ${seed} per ${per}`).toBe(3 * want);
        expect(isConnected(m.tiles, caps[0], [caps[1], caps[2], ...m.treasures])).toBe(true);
      }
    }
  });

  test('same seed, same map; different seed, different map', () => {
    expect(generateMap3(42)).toEqual(generateMap3(42));
    expect(generateMap3(42).tiles).not.toEqual(generateMap3(43).tiles);
  });

  test('50 seeds all make a valid map without the fallback', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const m = generateMap3(seed);
      expect(m.attempts, `seed ${seed}`).toBeLessThan(CONFIG.mapgen.maxAttempts);
      expect(m.villages).toHaveLength(9);
      expect(m.treasures).toHaveLength(6);
      expect(isConnected(m.tiles, caps[0], [caps[1], caps[2], ...m.villages, ...m.treasures]), `seed ${seed}`).toBe(true);
    }
  });
});
