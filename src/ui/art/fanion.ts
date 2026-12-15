// The forked fanion on Home's title banner (David, 2026-12-15): a flag that narrows from the pole to two pointed
// tails with a deep fork between them, waving. Pure geometry in BannerTile's frame (viewBox 56 60 400 470): each
// shape is a list of points for one wave frame, so the svg can step through them with <animate>. Nothing is computed
// at import.

/** The pole's edge, the flag's top and its height at the pole, and its length out to the tails' tips. */
const X0 = 266, Y0 = 104, H = 128, L = 176;
/** The wave: its height at the tips, how many waves fit along the flag, and how far it leans in from the pole. */
const AMP = 9, WAVES = 0.85;

type UV = readonly [number, number];
/** The outline in flag space (u from the pole to the tips, v from the top to the foot at the pole). */
const OUTLINE: readonly UV[] = [[0, 0], [1, 0.15], [0.6, 0.5], [1, 0.85], [0, 1]];
/** The darker lower tail, as the old banner's darker foot. */
const SHADE: readonly UV[] = [[0, 0.76], [0.72, 0.62], [1, 0.85], [0, 1]];
/** The emblem disc's middle. */
const DISC: UV = [0.3, 0.47];
export const FANION_DISC_R = 23;

/** The point for (u, v) at wave phase p (0 to 1). The pole end holds still and the wave grows towards the tips. */
function at([u, v]: UV, p: number): [number, number] {
  const dy = AMP * u * Math.sin(2 * Math.PI * (WAVES * u - p));
  // The cloth bunches a little where it swings: the tips come in towards the pole as the wave rises.
  const dx = -3 * u * (1 - Math.cos(2 * Math.PI * (WAVES * u - p)));
  return [X0 + u * L + dx, Y0 + v * H + dy];
}

/** An outline with each straight side cut into short pieces, so it bends with the wave. */
function bend(shape: readonly UV[], p: number): string {
  const pts: string[] = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!, b = shape[(i + 1) % shape.length]!;
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 14));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const [x, y] = at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  return pts.join(' ');
}

export interface FanionFrame { flag: string; shade: string; disc: { cx: number; cy: number } }

/** Frame p of the wave (0 to 1; 0 and 1 are the same frame). */
export function fanionFrame(p: number): FanionFrame {
  const [cx, cy] = at(DISC, p);
  return { flag: bend(OUTLINE, p), shade: bend(SHADE, p), disc: { cx, cy } };
}

/** The still frame, and where the wave starts, so a still flag and a waving one begin alike. */
export const FANION_REST = 0.25;

/** n frames round one wave from FANION_REST, the first repeated at the end so the loop closes. */
export function fanionFrames(n: number): FanionFrame[] {
  return Array.from({ length: n + 1 }, (_, i) => fanionFrame(FANION_REST + (i % n) / n));
}
