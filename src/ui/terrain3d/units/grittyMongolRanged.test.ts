import { describe, expect, test } from 'vitest';
import { buildFigure } from './figures';
import type { UnitType } from './figures';
import { CLEAN } from './parts';
import type { Look, Wear } from './parts';

// The Mongols' own Archer and Horseman in Gritty (grittyMongolRanged.ts): built when the Mongols own the unit, on the
// shared figure's frame and moving pieces.

const BLUE: Look = { main: '#2D6DB5', dark: '#1F4F86', accent: '#D4A72C' };
const OTHER: Look = { main: '#3C8A4A', dark: '#2A6434', accent: '#C8963E' };
const MONGOL: Look = { ...BLUE, faction: 'mongols' };

const LOOKS: Wear[] = [
  { stage: 0, blood: 0 }, { stage: 1, blood: 0 }, { stage: 2, blood: 0 }, { stage: 3, blood: 0 }, { stage: 3, blood: 1 },
  { stage: 4, blood: 1 }, { stage: 4, blood: 2 }, { stage: 1, blood: 0, scarred: true }, { stage: 3, blood: 1, scarred: true },
];

const UNITS: readonly [UnitType, number, number][] = [
  // type, budget at the worst, budget clean
  ['archer', 3100, 2650],
  ['horseman', 4200, 3700],
];

type Fig = ReturnType<typeof buildFigure>;
const positions = (f: { fill: { attributes: { position?: { array: ArrayLike<number> } } } }): number[] => Array.from(f.fill.attributes.position!.array);
const all = (f: Fig): number[] => [...positions(f), ...Object.values(f.pieces).flatMap((pc) => Array.from(pc.fill.attributes.position!.array))];
const colours = (f: Fig): number[] => Array.from(f.fill.attributes.color!.array);
const mongol = (t: UnitType, wear: Wear, look: Look = MONGOL): Fig => buildFigure(t, { look: { ...look, faction: 'mongols' }, wear, gritty: true });
const sig = (f: Fig): string => `${f.triangles}|${all(f).reduce((a, v, i) => a + v * ((i % 7) + 1), 0).toFixed(3)}`;

describe.each(UNITS)("the Mongols' Gritty %s", (t, budget, clean) => {
  test('differs from the shared Gritty figure, which the other side still builds', () => {
    const shared = buildFigure(t, { look: BLUE, wear: CLEAN, gritty: true });
    expect(positions(mongol(t, CLEAN))).not.toEqual(positions(shared));
    expect(positions(buildFigure(t, { look: { ...BLUE, faction: 'spartans' }, wear: CLEAN, gritty: true }))).toEqual(positions(shared));
  });

  test('Bright ignores the faction', () => {
    for (const w of [CLEAN, { stage: 4, blood: 2 } as Wear]) {
      expect(all(buildFigure(t, { look: MONGOL, wear: w }))).toEqual(all(buildFigure(t, { look: BLUE, wear: w })));
      expect(all(buildFigure(t, { look: MONGOL, wear: w, gritty: false }))).toEqual(all(buildFigure(t, { look: BLUE, wear: w })));
    }
  });

  test('the same moving pieces, pivots, axes, fwd vectors and parents as the Bright figure', () => {
    for (const w of [CLEAN, { stage: 4, blood: 2 } as Wear, { stage: 1, blood: 0, scarred: true } as Wear]) {
      const b = buildFigure(t, { look: MONGOL, wear: w }).pieces, g = mongol(t, w).pieces;
      expect(Object.keys(g).sort(), JSON.stringify(w)).toEqual(Object.keys(b).sort());
      for (const [name, p] of Object.entries(b)) {
        const q = g[name]!;
        for (let i = 0; i < 3; i++) {
          expect(q.pivot[i], `${name} pivot`).toBeCloseTo(p.pivot[i]!, 4);
          expect(q.axis[i], `${name} axis`).toBeCloseTo(p.axis[i]!, 4);
          expect(q.fwd[i], `${name} fwd`).toBeCloseTo(p.fwd[i]!, 4);
        }
        expect(q.parent, `${name} parent`).toBe(p.parent);
      }
    }
  });

  test('the same twice, from numbers alone', () => {
    for (const w of [CLEAN, { stage: 4, blood: 2 } as Wear, { stage: 3, blood: 1, scarred: true } as Wear]) expect(all(mongol(t, w))).toEqual(all(mongol(t, w)));
  });

  test('every wear look is a different model', () => {
    const seen = new Set<string>();
    for (const w of LOOKS) {
      const s = sig(mongol(t, w));
      expect(seen.has(s), JSON.stringify(w)).toBe(false);
      seen.add(s);
    }
  });

  test('inside the triangle budget at every wear look, and under the clean budget', () => {
    for (const w of LOOKS) expect(mongol(t, w).triangles, JSON.stringify(w)).toBeLessThanOrEqual(budget);
    expect(mongol(t, CLEAN).triangles).toBeLessThanOrEqual(clean);
  });

  test("the owner's colour shows, and changes nothing but colour", () => {
    const a = mongol(t, CLEAN, BLUE), b = mongol(t, CLEAN, OTHER);
    expect(positions(a)).toEqual(positions(b));
    expect(colours(a)).not.toEqual(colours(b));
  });

  test('a broken piece stays gone when scarred', () => {
    // Healed and scarred at a light stage still lacks the headgear lost when broken, so it differs from the same
    // stage never broken, and has fewer parts than it.
    const healed = mongol(t, { stage: 1, blood: 0, scarred: true }), never = mongol(t, { stage: 1, blood: 0 });
    expect(sig(healed)).not.toBe(sig(never));
    expect(healed.triangles).toBeLessThan(never.triangles);
  });

  test('feet or hooves on the ground, no taller than the board allows', () => {
    const p = all(mongol(t, CLEAN));
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < p.length; i += 3) { minY = Math.min(minY, p[i]!); maxY = Math.max(maxY, p[i]!); }
    expect(minY).toBeGreaterThanOrEqual(-0.1);
    expect(minY).toBeLessThan(0.6);
    expect(maxY).toBeLessThan(t === 'horseman' ? 64 : 60);
  });
});
