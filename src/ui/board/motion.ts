// How long a unit takes to move from one tile to another, for the board's slide. Pure numbers, no DOM and no clock.
//
// The svg look keeps its quick slide (SLIDE_MS, ease-out). The 3D look plays a move as a turn, then a walk: the unit
// holds on its old tile for a moment while its figure starts to turn the way it goes (TURN_LEAD_MS), then travels with an ease in
// and out at a pace per hex that depends on how it moves (riders and scouts are quicker, the siege engines slower),
// capped so that even a long move is over in under a second.
import { distance, parseKey } from '../../engine';
import type { HexKey, UnitTypeId } from '../../engine';

/** The svg look's slide: the same for every move. */
export const SLIDE_MS = 180;
/**
 * The 3D look: the figure turns on its old tile for this long before it sets off (facing.ts TURN_MS is 160, so it
 * finishes the turn in its first steps). It was 140: with the tap's own work in front of it the unit seemed to wait
 * before it went (David, 2026-12-05: a lag when the unit starts to move).
 */
export const TURN_LEAD_MS = 60;
/** The 3D look: a foot unit's time per hex of travel. */
export const HEX_MS = 240;
/** The 3D look: the most any travel takes, however far the move. */
export const TRAVEL_CAP_MS = 820;
/** The 3D look's ease for the travel: in and out, off the mark sooner than the css ease-in-out. */
export const TRAVEL_EASING = 'cubic-bezier(0.3, 0, 0.4, 1)';

const MOUNTED = new Set<string>(['horseman', 'knight', 'horseArcher', 'khansGuard', 'skyCaller']);

/** How a unit's time per hex compares with a foot unit's: below 1 is quicker. */
export function paceOf(type: UnitTypeId | string): number {
  if (type === 'scout') return 0.8;
  if (MOUNTED.has(type)) return 0.85;
  if (type === 'catapult' || type === 'camp') return 1.3;
  return 1;
}

/** Hexes between two tiles (0 for the same tile). */
export function hexesBetween(a: HexKey, b: HexKey): number {
  return distance(parseKey(a), parseKey(b));
}

/** The 3D look's travel time for a move of `hexes` hexes: the unit's pace per hex, capped. 0 for no move. */
export function travelMs(type: UnitTypeId | string, hexes: number): number {
  if (!(hexes > 0)) return 0;
  return Math.min(TRAVEL_CAP_MS, Math.round(HEX_MS * paceOf(type) * hexes));
}

/** The whole slide of a move in the 3D look: the turn on the spot, then the travel. */
export function slideMs3d(type: UnitTypeId | string, hexes: number): number {
  return hexes > 0 ? TURN_LEAD_MS + travelMs(type, hexes) : 0;
}

/**
 * How far through its travel a 3D slide of `totalMs` is after `elapsedMs` of it (0 to 1, before the ease), or null
 * while the figure is still turning on its old tile (or no slide).
 */
export function travelPhase(elapsedMs: number, totalMs: number): number | null {
  const travel = totalMs - TURN_LEAD_MS;
  if (!(travel > 0) || !(elapsedMs >= TURN_LEAD_MS)) return null;
  return Math.min(1, (elapsedMs - TURN_LEAD_MS) / travel);
}

/**
 * The keyframes of a slide from `from` to `to` (css transforms): in the 3D look the unit holds where it was for the
 * turn, then travels eased in and out; the svg look slides at once. The whole animation runs with linear timing.
 */
export function slideFrames(from: string, to: string, totalMs: number, look3d: boolean): Keyframe[] {
  if (!look3d || !(totalMs > TURN_LEAD_MS)) return [{ transform: from }, { transform: to }];
  const hold = Math.round((TURN_LEAD_MS / totalMs) * 1000) / 1000;
  return [
    { transform: from, offset: 0 },
    { transform: from, offset: hold, easing: TRAVEL_EASING },
    { transform: to, offset: 1 },
  ];
}

/** A point on the board (motion.ts stays free of layout imports). */
type At = { x: number; y: number };

// A cubic-bezier timing curve (css), as a function of time 0 to 1.
function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, u: number): number => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (at(x1, x2, mid) < t) lo = mid; else hi = mid; }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const EASE_OUT = bezier(0, 0, 0.58, 1);
const TRAVEL = bezier(0.3, 0, 0.4, 1);   // TRAVEL_EASING
/** Keyframes per hex of a walk along a path: enough that the eased walk reads smooth and keeps to its tiles. */
const FRAMES_PER_HEX = 12;

/**
 * The keyframes of a slide along a path of board points (`points[0]` where it sets off, the last where it ends), for
 * a move that walks round an obstacle tile by tile instead of cutting across. The ease of the plain slide is kept
 * (ease-out in the svg look; the turn's hold and then an ease in and out in 3D), applied to the distance walked, so
 * the animation runs with linear timing. Two points: the plain slide (slideFrames).
 */
export function pathFrames(points: readonly At[], transform: (p: At) => string, totalMs: number, look3d: boolean): Keyframe[] {
  if (points.length < 3) return slideFrames(transform(points[0]!), transform(points.at(-1)!), totalMs, look3d);
  const legs: number[] = [];
  for (let i = 1; i < points.length; i++) legs.push(Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
  const length = legs.reduce((a, b) => a + b, 0);
  const along = (d: number): At => {
    let left = d;
    for (let i = 0; i < legs.length; i++) {
      if (left <= legs[i]! || i === legs.length - 1) {
        const f = legs[i]! > 0 ? Math.min(1, left / legs[i]!) : 1;
        const a = points[i]!, b = points[i + 1]!;
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      }
      left -= legs[i]!;
    }
    return points.at(-1)!;
  };
  const held = look3d && totalMs > TURN_LEAD_MS;
  const hold = held ? Math.round((TURN_LEAD_MS / totalMs) * 1000) / 1000 : 0;
  const ease = look3d ? TRAVEL : EASE_OUT;
  const n = FRAMES_PER_HEX * (points.length - 1);
  const out: Keyframe[] = [{ transform: transform(points[0]!), offset: 0 }];
  if (held) out.push({ transform: transform(points[0]!), offset: hold });
  // Each corner gets a keyframe of its own, exactly on it, at the time the ease brings the walk there.
  const times: number[] = [];
  for (let i = 1; i <= n; i++) times.push(i / n);
  let walked = 0;
  for (let i = 0; i < legs.length - 1; i++) {
    walked += legs[i]!;
    const goal = walked / length;
    let lo = 0, hi = 1;
    for (let j = 0; j < 30; j++) { const mid = (lo + hi) / 2; if (ease(mid) < goal) lo = mid; else hi = mid; }
    times.push((lo + hi) / 2);
  }
  times.sort((a, b) => a - b);
  for (const t of times) {
    out.push({ transform: transform(along(ease(t) * length)), offset: Math.round((hold + (1 - hold) * t) * 10000) / 10000 });
  }
  return out;
}
