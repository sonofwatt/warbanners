// Where the mountains' rock meets the ground, as outlines on the ground plan (world x, z). A territory border is not
// drawn inside one: a peak's foot reaches over the tile's edge, low and shallow, so a border strip lying there would
// be drawn over the rock and cut off at a slant where the face rises above it. Pure, so it can be tested.
import type { HexKey } from '../../engine';
import type { GlMap } from './input';
import { centre, EDGE_NB, hash2, parse, tileSetup } from './layout';
import type { Peak } from './layout';

/** A footprint: a closed outline, flat x, z pairs. */
export type Footprint = number[];

/** The four ridges and four slots of a peak (build.ts matterhorn). */
const K = 4;
/** How high the rock is where a border is cut off: the strip's own height above flat ground (borders.ts LIFT). */
const CUT_Y = 0.35;
/** A little beyond where the rock meets the ground, for the outline pass's ink (build.ts uOutline). */
export const FOOT_PAD = 0.3;

/** The rock's random draw k (build.ts matterhorn's rnd, call k). */
export const peakRnd = (seed: number, k: number): number => hash2(seed * 17.3 + k, (k + 1) * 0.61 + seed);

/**
 * The two lowest rings of a peak centred at (cx, cz), as build.ts matterhorn makes them: the foot ring, 2 below the
 * ground, and the next ring up. Per corner: x, z, y of the foot, then x, z, y of the ring above.
 */
export function peakRings(cx: number, cz: number, P: Pick<Peak, 'b' | 'rot' | 'h'>, seed: number): number[][] {
  const r1 = P.b * Math.pow(1 - 0.2, 1.08);
  const out: number[][] = [];
  for (let j = 0; j < 2 * K; j++) {
    const a = P.rot + (j * Math.PI) / K, ridge = j % 2 === 0;
    const f0 = P.b * (ridge ? 1 : 0.62) * (0.88 + 0.24 * peakRnd(seed, j));
    // The second ring draws twice per corner (width, then height), after the foot ring's eight.
    const f1 = r1 * (ridge ? 1 : 0.62) * (0.88 + 0.24 * peakRnd(seed, 2 * K + 2 * j));
    const y1 = 0.2 * P.h * (0.96 + 0.08 * peakRnd(seed, 2 * K + 2 * j + 1)) + (ridge ? 0 : -1.2);
    out.push([cx + f0 * Math.cos(a), cz + f0 * Math.sin(a), -2, cx + f1 * Math.cos(a), cz + f1 * Math.sin(a), y1]);
  }
  return out;
}

/** Where a peak's rock rises through the strip's height: the outline a border stops at. */
export function peakFoot(cx: number, cz: number, P: Pick<Peak, 'b' | 'rot' | 'h'>, seed: number): Footprint {
  return peakRings(cx, cz, P, seed).flatMap(([x0, z0, y0, x1, z1, y1]) => {
    const f = (CUT_Y - y0!) / (y1! - y0!);
    return [x0! + (x1! - x0!) * f, z0! + (z1! - z0!) * f];
  });
}

/** One tile's footprints: its peaks, its ridges' rock (quads between sections) and their teeth. */
export function tileFootprints(map: GlMap, k: HexKey): Footprint[] {
  if (map.tiles[k]?.terrain !== 'mountain') return [];
  const setup = tileSetup(map, k);
  const { q, r } = parse(k);
  const c = centre(q, r);
  const seed = hash2(q, r) * 6.28; // build.ts propsFor
  const out: Footprint[] = setup.peaks.map((p, i) => peakFoot(c.x + p.x, c.z + p.z, p, seed + i * 3.7));
  for (const half of setup.ridges) {
    const s = half.sections;
    for (let i = 0; i + 1 < s.length; i++) {
      const A = s[i]!, B = s[i + 1]!;
      // ridgeRock: the profile's foot lies a section's width either side of the crest, 2 below the ground, and its
      // next point 0.74 of the width out at 0.28 of the height; the rock rises through the strip's height between.
      const wa = A.w * (1 - 0.26 * (CUT_Y + 2) / (0.28 * A.h + 2)), wb = B.w * (1 - 0.26 * (CUT_Y + 2) / (0.28 * B.h + 2));
      out.push([A.x - A.tz * wa, A.z + A.tx * wa, B.x - B.tz * wb, B.z + B.tx * wb, B.x + B.tz * wb, B.z - B.tx * wb, A.x + A.tz * wa, A.z - A.tx * wa]);
    }
    const t = half.tooth;
    if (t !== null) out.push(peakFoot(t.x, t.z, t, t.rot * 3.1));
  }
  return out;
}

/** The footprints that can reach a tile: its own and its neighbours'. */
export function footprintsNear(map: GlMap, k: HexKey, cache: Map<HexKey, Footprint[]> = new Map()): Footprint[] {
  const { q, r } = parse(k);
  const out: Footprint[] = [];
  for (const key of [k, ...EDGE_NB.map(([dq, dr]) => `${q + dq},${r + dr}` as HexKey)]) {
    let f = cache.get(key);
    if (f === undefined) { f = tileFootprints(map, key); cache.set(key, f); }
    out.push(...f);
  }
  return out;
}

/** Whether (x, z) lies inside the footprint or within `pad` of its outline. */
export function inFootprint(f: Footprint, x: number, z: number, pad = FOOT_PAD): boolean {
  let inside = false;
  const n = f.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = f[2 * i]!, zi = f[2 * i + 1]!, xj = f[2 * j]!, zj = f[2 * j + 1]!;
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    // Distance to this side.
    const dx = xj - xi, dz = zj - zi;
    const u = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(xi + dx * u - x, zi + dz * u - z) < pad) return true;
  }
  return inside;
}
