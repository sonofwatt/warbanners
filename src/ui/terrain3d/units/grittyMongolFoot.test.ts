import { describe, expect, test } from 'vitest';
import { buildFigure } from './figures';
import type { UnitType } from './figures';
import { CLEAN } from './parts';
import type { Look, Wear } from './parts';

// The Mongols' own Warrior and Spearman in Gritty (grittyMongolFoot.ts).

const BLUE: Look = { main: '#2D6DB5', dark: '#1F4F87', accent: '#D4A72C' };
const OTHER: Look = { main: '#3C8A5A', dark: '#2A6340', accent: '#C8963E' };
const MONGOL: Look = { ...BLUE, faction: 'mongols' };
const TYPES: readonly UnitType[] = ['warrior', 'spearman'];

const LOOKS: Wear[] = [
  { stage: 0, blood: 0 }, { stage: 1, blood: 0 }, { stage: 2, blood: 0 }, { stage: 3, blood: 0 }, { stage: 3, blood: 1 },
  { stage: 4, blood: 1 }, { stage: 4, blood: 2 }, { stage: 1, blood: 0, scarred: true }, { stage: 3, blood: 1, scarred: true },
];
/** A foot figure's budget at its most worn, and about what it may weigh clean. */
const FOOT_BUDGET = 3100;
const CLEAN_BUDGET = 2650;

const positions = (f: { fill: { attributes: { position?: { array: ArrayLike<number> } } } }): number[] => Array.from(f.fill.attributes.position!.array);
const all = (f: ReturnType<typeof buildFigure>): number[] => [...positions(f), ...Object.values(f.pieces).flatMap((pc) => Array.from(pc.fill.attributes.position!.array))];
const sig = (f: ReturnType<typeof buildFigure>): string => `${f.triangles}|${all(f).reduce((a, v, i) => a + v * ((i % 7) + 1), 0).toFixed(3)}`;
const mongol = (t: UnitType, wear: Wear, look: Look = MONGOL) => buildFigure(t, { look: { ...look, faction: 'mongols' }, wear, gritty: true });

describe.each(TYPES)("the Mongols' Gritty %s", (t) => {
  test('it differs from the shared Gritty figure; no faction, or the Spartans, keep the shared one', () => {
    const shared = buildFigure(t, { look: BLUE, wear: CLEAN, gritty: true });
    expect(positions(mongol(t, CLEAN))).not.toEqual(positions(shared));
    expect(positions(buildFigure(t, { look: { ...BLUE, faction: 'spartans' }, wear: CLEAN, gritty: true }))).toEqual(positions(shared));
  });

  test('Bright ignores the faction', () => {
    expect(positions(buildFigure(t, { look: MONGOL, wear: CLEAN }))).toEqual(positions(buildFigure(t, { look: BLUE, wear: CLEAN })));
    expect(positions(buildFigure(t, { look: MONGOL, wear: CLEAN, gritty: false }))).toEqual(positions(buildFigure(t, { look: BLUE, wear: CLEAN })));
  });

  test('the same moving pieces, pivots, axes, fwd vectors and parents as the Bright figure', () => {
    for (const w of [CLEAN, { stage: 4, blood: 2 } as Wear, { stage: 1, blood: 0, scarred: true } as Wear]) {
      const b = buildFigure(t, { look: BLUE, wear: w }).pieces, g = mongol(t, w).pieces;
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

  test('inside the budget at every wear look, and under the clean budget', () => {
    for (const look of [BLUE, OTHER]) for (const w of LOOKS) expect(mongol(t, w, look).triangles, JSON.stringify(w)).toBeLessThanOrEqual(FOOT_BUDGET);
    expect(mongol(t, CLEAN).triangles).toBeLessThanOrEqual(CLEAN_BUDGET);
  });

  test("the owner's colour shows, and changes nothing else", () => {
    const a = mongol(t, CLEAN, BLUE), b = mongol(t, CLEAN, OTHER);
    expect(all(a)).toEqual(all(b));
    const cols = (f: typeof a): number[] => [...Array.from(f.fill.attributes.color!.array), ...Object.values(f.pieces).flatMap((pc) => Array.from(pc.fill.attributes.color!.array))];
    expect(cols(a)).not.toEqual(cols(b));
  });

  test('a broken piece stays gone when scarred: a healed figure differs from the same stage unscarred', () => {
    for (const stage of [1, 3] as const) {
      const healed = mongol(t, { stage, blood: 0, scarred: true }), fresh = mongol(t, { stage, blood: 0 });
      expect(sig(healed)).not.toBe(sig(fresh));
    }
    // The headgear lost when broken stays lost when healed: the scarred figure has no more of it than the broken one.
    const broken = mongol(t, { stage: 4, blood: 0 }), scarredLow = mongol(t, { stage: 1, blood: 0, scarred: true });
    const top = (f: ReturnType<typeof buildFigure>): number => { const p = all(f); let m = -Infinity; for (let i = 1; i < p.length; i += 3) if (Math.abs(p[i - 1]!) < 6) m = Math.max(m, p[i]!); return m; };
    if (t === 'warrior') {
      // The cap: gone when broken and when healed, so the head is lower than the capped figure's.
      expect(top(broken)).toBeLessThan(top(mongol(t, CLEAN)) - 2);
      expect(top(scarredLow)).toBeLessThan(top(mongol(t, CLEAN)) - 2);
    }
  });

  test('its feet stand on the ground and it stands no taller than the board allows', () => {
    // Clean, as the shared figures are checked (blood drops on the ground lie a hair under it when bleeding).
    const p = all(mongol(t, CLEAN));
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < p.length; i += 3) { minY = Math.min(minY, p[i]!); maxY = Math.max(maxY, p[i]!); }
    expect(minY).toBeGreaterThanOrEqual(-0.1);
    expect(minY).toBeLessThan(0.6);
    expect(maxY).toBeLessThan(60);
  });
});

test('the Mongol Warrior and Spearman are distinct figures', () => {
  expect(positions(mongol('warrior', CLEAN))).not.toEqual(positions(mongol('spearman', CLEAN)));
  expect(mongol('warrior', CLEAN).triangles).not.toBe(mongol('spearman', CLEAN).triangles);
});
