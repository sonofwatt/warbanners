import { describe, expect, test } from 'vitest';
import { CONFIG } from './data/config';
import { distance, key, neighbors, parseKey, turn60 } from './hex';
import { generateMap6, isConnected } from './mapgen';
import { createMatch, seatLayout, MAX_SEATS } from './state';
import type { FactionId, Tile } from './types';

// Four to six player matches (David, 2026-12-05): one map of six starts, each the last turned 60 degrees.

describe('six start map', () => {
  const starts = CONFIG.starts6;
  const face = (t: Tile): unknown[] => [t.terrain, t.resource, t.village, t.treasure];
  const R = CONFIG.mapRadius6;

  test('each start is the 60 degree turn of the one before, nine from the centre, one in from the rim', () => {
    for (let i = 0; i < 6; i++) {
      expect(key(turn60(parseKey(starts[i]!)))).toBe(starts[(i + 1) % 6]);
      expect(distance(parseKey(starts[i]!), { q: 0, r: 0 })).toBe(R - 1);
    }
  });

  test('the land per seat is close to the three seat map', () => {
    const tiles = (r: number): number => 3 * r * (r + 1) + 1;
    const per3 = tiles(CONFIG.mapRadius3) / 3, per6 = tiles(R) / 6;
    expect(Math.abs(per6 - per3) / per3).toBeLessThan(0.05);
  });

  test.each([1, 2, 3, 42, 1000])('seed %i: symmetric, starts clear, counts, spacing, connected', (seed) => {
    const m = generateMap6(seed);
    expect(Object.keys(m.tiles)).toHaveLength(3 * R * (R + 1) + 1);
    for (const k of Object.keys(m.tiles)) expect(face(m.tiles[key(turn60(parseKey(k)))]!), k).toEqual(face(m.tiles[k]!));
    for (const c of starts) {
      expect(m.tiles[c]).toMatchObject({ terrain: 'field', resource: null, village: false, treasure: false });
      for (const n of neighbors(parseKey(c))) { const t = m.tiles[key(n)]; if (t) expect(t.terrain).not.toBe('water'); }
    }
    expect(m.villages).toHaveLength(6 * CONFIG.mapgen.villagesPerHalf);
    expect(m.treasures).toHaveLength(6 * CONFIG.mapgen.treasuresPerHalf);
    for (const v of m.villages) for (const c of starts) expect(distance(parseKey(v), parseKey(c))).toBeGreaterThanOrEqual(CONFIG.mapgen.villageMinDistance);
    expect(isConnected(m.tiles, starts[0]!, [...starts.slice(1), ...m.villages, ...m.treasures])).toBe(true);
  });
});

describe('matches of four to six players', () => {
  const peoples: FactionId[] = ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'];

  test.each([4, 5, 6])('%i players: a capital each on its start, start gold rising by seat', (n) => {
    const s = createMatch({ seed: 7, factions: peoples.slice(0, n) });
    const lay = seatLayout(n);
    expect(s.radius).toBe(CONFIG.mapRadius6);
    expect(s.players.map((p) => p.gold)).toEqual(CONFIG.startGold6.slice(0, n));
    expect(s.players.map((p) => s.cities.find((c) => c.owner === p.id && c.capital)?.pos)).toEqual(lay.capitals);
  });

  test('four players take two facing pairs of starts; an unused start is open land', () => {
    expect(seatLayout(4).capitals).toEqual([0, 1, 3, 4].map((i) => CONFIG.starts6[i]));
    const s = createMatch({ seed: 7, factions: peoples.slice(0, 4) });
    expect(s.cities.some((c) => c.pos === CONFIG.starts6[2])).toBe(false);
    expect(s.tiles[CONFIG.starts6[2]!]!.terrain).toBe('field');
  });

  test('a one against five match: teams 0 to 5 accepted, seven players or a team out of range refused', () => {
    const s = createMatch({ seed: 3, factions: peoples, teams: [0, 1, 1, 1, 1, 1] });
    expect(s.teams).toEqual([0, 1, 1, 1, 1, 1]);
    expect(() => createMatch({ seed: 3, factions: [...peoples, 'spartans'] })).toThrow();
    expect(() => createMatch({ seed: 3, factions: peoples, teams: [0, 1, 1, 1, 1, 6] })).toThrow();
    expect(MAX_SEATS).toBe(6);
  });

  test('two and three player layouts are as before', () => {
    expect(seatLayout(2)).toMatchObject({ radius: CONFIG.mapRadius, capitals: CONFIG.capitals, startGold: CONFIG.startGold });
    expect(seatLayout(3)).toMatchObject({ radius: CONFIG.mapRadius3, capitals: CONFIG.capitals3, startGold: CONFIG.startGold3 });
  });
});
