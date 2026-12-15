import { expect, test } from 'vitest';
import { FANION_REST, fanionFrame, fanionFrames } from './fanion';

const pts = (s: string): [number, number][] => s.split(' ').map((p) => p.split(',').map(Number) as [number, number]);

test('the fanion loop closes, starts at rest and keeps its pole edge still', () => {
  const f = fanionFrames(12);
  expect(f).toHaveLength(13);
  expect(f[0]).toEqual(fanionFrame(FANION_REST));
  expect(f[12]!.flag).toBe(f[0]!.flag);
  for (const fr of f) {
    const pole = pts(fr.flag).filter(([x]) => x < 266.5);
    expect(pole.length).toBeGreaterThan(0);
    for (const [x] of pole) expect(x).toBeCloseTo(266, 0);
  }
});

test('the fanion is forked: two tips past the fork, which sits well in from them', () => {
  const p = pts(fanionFrame(FANION_REST).flag);
  const maxX = Math.max(...p.map(([x]) => x));
  const tips = p.filter(([x]) => x > maxX - 12);
  const ys = tips.map(([, y]) => y);
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(60);
  // The fork's inner corner: the outline's innermost point between the tails, well in from the tips.
  const fork = p.filter(([x, y]) => x > 300 && y > 160 && y < 176).map(([x]) => x);
  expect(Math.min(...fork)).toBeLessThan(maxX - 50);
});
