import { describe, expect, test } from 'vitest';
import { buildFigure } from './figures';
import type { UnitType } from './figures';
import { CLEAN } from './parts';
import type { Look, Wear } from './parts';

// The Mongols' own Swordsman and Defender in Gritty (grittyMongolHeavy.ts): built when the Mongols own the unit.

const UNITS: readonly UnitType[] = ['swordsman', 'defender'];
const BLUE: Look = { main: '#2D6DB5', dark: '#1F4F86', accent: '#D4A72C' };
const OTHER: Look = { main: '#2E8A4E', dark: '#1F6136', accent: '#C8963E' };
const MONGOL: Look = { ...BLUE, faction: 'mongols' };

/** Every look the wear can take: the five stages, blood 1 and 2, scarred, and scarred and wounded again. */
const LOOKS: Wear[] = [
  { stage: 0, blood: 0 }, { stage: 1, blood: 0 }, { stage: 2, blood: 0 }, { stage: 3, blood: 0 }, { stage: 3, blood: 1 },
  { stage: 4, blood: 1 }, { stage: 4, blood: 2 }, { stage: 1, blood: 0, scarred: true }, { stage: 3, blood: 1, scarred: true },
];
const FOOT_BUDGET = 3100;
const CLEAN_BUDGET = 2650;

const positions = (f: { fill: { attributes: { position?: { array: ArrayLike<number> } } } }): number[] => Array.from(f.fill.attributes.position!.array);
const all = (f: ReturnType<typeof buildFigure>): number[] => [...positions(f), ...Object.values(f.pieces).flatMap((pc) => Array.from(pc.fill.attributes.position!.array))];
const mongol = (t: UnitType, wear: Wear, look: Look = MONGOL) => buildFigure(t, { look, wear, gritty: true });
const sig = (f: ReturnType<typeof buildFigure>): string => `${f.triangles}|${all(f).reduce((a, v, i) => a + v * ((i % 7) + 1), 0).toFixed(3)}`;

describe.each(UNITS)("the Mongols' Gritty %s", (t) => {
  test('it differs from the shared Gritty figure; no faction or the Spartans get the shared one', () => {
    const shared = all(buildFigure(t, { look: BLUE, wear: CLEAN, gritty: true }));
    expect(all(mongol(t, CLEAN))).not.toEqual(shared);
    expect(all(buildFigure(t, { look: { ...BLUE, faction: 'spartans' }, wear: CLEAN, gritty: true }))).toEqual(shared);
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
    for (const w of LOOKS) expect(all(mongol(t, w))).toEqual(all(mongol(t, w)));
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
    for (const w of LOOKS) expect(mongol(t, w).triangles, JSON.stringify(w)).toBeLessThanOrEqual(FOOT_BUDGET);
    expect(mongol(t, CLEAN).triangles).toBeLessThanOrEqual(CLEAN_BUDGET);
  });

  test("the owner's colour shows, and nothing else changes with it", () => {
    const a = mongol(t, CLEAN), b = mongol(t, CLEAN, { ...OTHER, faction: 'mongols' });
    expect(all(a)).toEqual(all(b));
    const cols = (f: typeof a): number[] => [...Array.from(f.fill.attributes.color!.array), ...Object.values(f.pieces).flatMap((pc) => Array.from(pc.fill.attributes.color!.array))];
    expect(cols(a)).not.toEqual(cols(b));
  });

  test('a broken piece stays gone when scarred: healed, it differs from the same stage unscarred', () => {
    expect(sig(mongol(t, { stage: 1, blood: 0, scarred: true }))).not.toBe(sig(mongol(t, { stage: 1, blood: 0 })));
    // Healed after breaking, the lost piece is still missing: not the battered figure it was before the break.
    expect(mongol(t, { stage: 3, blood: 0, scarred: true }).triangles).not.toBe(mongol(t, { stage: 3, blood: 0 }).triangles);
  });

  test('feet on the ground, about as tall as the Hoplite', () => {
    for (const w of [CLEAN, { stage: 4, blood: 2 } as Wear]) {
      const p = all(mongol(t, w));
      let minY = Infinity, maxY = -Infinity;
      for (let i = 1; i < p.length; i += 3) { minY = Math.min(minY, p[i]!); maxY = Math.max(maxY, p[i]!); }
      expect(minY).toBeGreaterThanOrEqual(-0.1);
      expect(minY).toBeLessThan(0.6);
      expect(maxY).toBeLessThan(60);
    }
  });
});

test('the two Mongol figures are distinct from each other', () => {
  expect(sig(mongol('swordsman', CLEAN))).not.toBe(sig(mongol('defender', CLEAN)));
});
