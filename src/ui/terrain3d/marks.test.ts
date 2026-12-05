import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { expect, test } from 'vitest';
import { Highlight } from '../art/tiles';
import { markShapes, marksShown } from './marks';
import type { GlMap } from './input';

// The 3D marks (marks.ts) draw the svg's shapes on the ground, where what stands in front hides them.

test('every mark and the ready glow make triangles, each corner with a colour, in the svg colours', () => {
  for (const mark of ['move', 'moveEnds', 'attack', 'ability', 'selected'] as const) {
    const s = markShapes({ mark, ready: false });
    expect(s.xy.length, mark).toBeGreaterThan(0);
    expect(s.xy.length % 6, mark).toBe(0);
    expect(s.col.length / 4, mark).toBe(s.xy.length / 2);
  }
  const ready = markShapes({ mark: null, ready: true });
  expect(ready.col.slice(0, 4).map((v) => Math.round(v * 100) / 100)).toEqual([1, 0.78, 0.1, 0.3]);   // #FFC81A at 0.3
  expect(markShapes({ mark: null, ready: false }).xy).toEqual([]);
});

test('a dashed ring has gaps: the ability ring adds fewer pieces than a whole ring would', () => {
  const whole = 120 * 2 * 3 * 2;   // ELLIPSE_STEPS quads of two triangles, x and y per corner
  const added = markShapes({ mark: 'ability', ready: false }).xy.length - markShapes({ mark: 'attack', ready: false }).xy.length;
  expect(added).toBeGreaterThan(whole * 0.3);
  expect(added).toBeLessThan(whole * 0.7);
});

test('the shapes stay on the tile: within its top face', () => {
  for (const mark of ['move', 'attack', 'selected'] as const) {
    const s = markShapes({ mark, ready: true });
    for (let i = 0; i < s.xy.length; i += 2) {
      expect(Math.abs(s.xy[i]!)).toBeLessThan(28);
      expect(Math.abs(s.xy[i + 1]!)).toBeLessThan(20);
    }
  }
});

test('only tiles the 3D look draws get 3D marks; the svg keeps those on fog', () => {
  const map = { radius: 2, tiles: { '0,0': { terrain: 'field' } }, fog: ['1,0'], borders: [], seed: 0 } as unknown as GlMap;
  expect(marksShown(map, [
    { key: '0,0', mark: 'move', ready: false }, { key: '1,0', mark: 'move', ready: false }, { key: '0,0', mark: null, ready: false },
  ])).toEqual([{ key: '0,0', mark: 'move', ready: false }]);
});

test('the move ring is the svg one: the same size', () => {
  const svg = renderToStaticMarkup(createElement(Highlight, { mark: 'move' }));
  expect(svg).toContain('rx="7.6" ry="4.7"');
});
