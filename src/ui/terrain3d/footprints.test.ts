import { expect, test } from 'vitest';
import { matterhorn } from './build';
import { inFootprint, peakRings } from './footprints';

test("a peak's two lowest rings are exactly its rock's", () => {
  for (const [b, rot, seed] of [[21, 0.3, 1.234], [11, -1.2, 4.5], [23, 2.0, 0.07]] as const) {
    const P = { x: 0, z: 0, h: 46, b, rot, shoulder: 2, snow: 2 as const };
    const pos = matterhorn(5, 7, 0, P, seed)[0]!.attributes.position!;
    const rings = peakRings(5, 7, P, seed);
    const pts = rings.flatMap((c) => [c.slice(0, 3), c.slice(3)]);
    // Every corner the rings give is a corner of the rock.
    for (const [x, z, y] of pts) {
      let best = Infinity;
      for (let i = 0; i < pos.count; i++) best = Math.min(best, Math.hypot(pos.getX(i) - x!, pos.getY(i) - y!, pos.getZ(i) - z!));
      expect(best).toBeLessThan(1e-4);
    }
  }
});

test('inside, near the outline, and well clear', () => {
  const sq = [0, 0, 10, 0, 10, 10, 0, 10];
  expect(inFootprint(sq, 5, 5, 0)).toBe(true);
  expect(inFootprint(sq, 10.5, 5, 0.7)).toBe(true);
  expect(inFootprint(sq, 12, 5, 0.7)).toBe(false);
});
