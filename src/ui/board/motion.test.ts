import { expect, test } from 'vitest';
import { pathFrames, slideFrames, TURN_LEAD_MS } from './motion';

// A move round an obstacle is played along its path: every keyframe lies on one of the path's legs, never cutting the
// corner across the tile it went round.

const at = (t: Keyframe): { x: number; y: number } => {
  const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(String(t.transform))!;
  return { x: Number(m[1]), y: Number(m[2]) };
};
const tr = (p: { x: number; y: number }): string => `translate(${p.x}px, ${p.y}px)`;
const onLeg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): boolean => {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const along = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len);
  return Math.abs(cross / len) < 0.01 && along > -0.001 && along < 1.001;
};

test('a walk round a corner keeps to its two legs, starts and ends where it should, in time order', () => {
  const pts = [{ x: 0, y: 0 }, { x: 50, y: -40 }, { x: 100, y: 0 }];
  for (const look3d of [false, true]) {
    const f = pathFrames(pts, tr, 700, look3d);
    expect(at(f[0]!)).toEqual(pts[0]);
    expect(at(f.at(-1)!)).toEqual(pts[2]);
    expect(f.at(-1)!.offset).toBe(1);
    for (let i = 1; i < f.length; i++) expect(f[i]!.offset as number).toBeGreaterThanOrEqual(f[i - 1]!.offset as number);
    for (const k of f) expect(onLeg(at(k), pts[0]!, pts[1]!) || onLeg(at(k), pts[1]!, pts[2]!), JSON.stringify(k)).toBe(true);
    expect(f.some((k) => at(k).y < -39), 'it reaches the corner').toBe(true);
  }
});

test('in 3D it holds while it turns, as the plain slide does; a straight move is the plain slide', () => {
  const f = pathFrames([{ x: 0, y: 0 }, { x: 50, y: -40 }, { x: 100, y: 0 }], tr, 700, true);
  expect(f[1]).toEqual({ transform: tr({ x: 0, y: 0 }), offset: Math.round((TURN_LEAD_MS / 700) * 1000) / 1000 });
  expect(pathFrames([{ x: 0, y: 0 }, { x: 100, y: 0 }], tr, 700, true)).toEqual(slideFrames(tr({ x: 0, y: 0 }), tr({ x: 100, y: 0 }), 700, true));
});
