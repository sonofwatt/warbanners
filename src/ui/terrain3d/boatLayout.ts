// rules 12: where a Fishery's fishing boat floats on its water tile, and how it bobs. Pure maths, no three.js, so it
// can be tested in Node; boats.ts shapes the boat and poses it in its vertex shader from the water's motion clock,
// following boatBob line for line. World units, as layout.ts (+z toward the viewer).
//
// The boat takes the place of the tile's fish (fishSpots leaves a built tile out): a small wooden rowboat a little
// behind the middle of the tile, turned a little off side-on so its seats show, its rod out over the stern.
import type { HexKey } from '../../engine';
import type { GlMap } from './input';
import { centre, COS_E, hash2, parse, SQUASH, turnOf, WATER_Y } from './layout';

/**
 * The boat's shape: length (bow to stern), beam (widest) and the height of the rod's tip over the water, and the
 * scale it is drawn at (shaped at a modest size and drawn larger, as the other buildings are).
 */
export const BOAT = { length: 17, beam: 6.6, rodTip: 13, size: 1.4 } as const;

export interface BoatSpot {
  key: HexKey;
  /** The waterline under the boat's middle, world space. */
  x: number; y: number; z: number;
  /** Turn about the vertical, radians: 0 is side-on with the bow to +x. */
  heading: number;
  /** Its own phase on the bob, so two boats never rock in step. */
  phase: number;
  /** The box it takes on the board (screen units), for the ambient loop's in-view test. */
  box: { x0: number; x1: number; y0: number; y1: number };
}

/** Every Fishery's boat on the map, in world space. */
export function boatSpots(map: GlMap): BoatSpot[] {
  const out: BoatSpot[] = [];
  for (const k of Object.keys(map.tiles).sort()) {
    const t = map.tiles[k]!;
    if (t.city || t.terrain !== 'water' || t.building !== 'fishery') continue;
    const { q, r } = parse(k);
    const c = centre(q, r);
    // Bow to the right or to the left by the tile's turn, a third of the way round toward the viewer, so the inside
    // and both seats show; the rod then reaches back over the water behind the stern.
    const m = turnOf(q, r) % 2 === 0 ? 1 : -1;
    const heading = m > 0 ? -0.42 : Math.PI + 0.42;
    const x = c.x + m * 1.5, z = c.z - 2.5;
    const bx = x, by = z * SQUASH - WATER_Y * COS_E;
    out.push({
      key: k, x, y: WATER_Y, z, heading, phase: hash2(q, r) * Math.PI * 2,
      box: { x0: bx - 24 * BOAT.size, x1: bx + 24 * BOAT.size, y0: by - (BOAT.rodTip * COS_E + 4) * BOAT.size, y1: by + 6 * BOAT.size },
    });
  }
  return out;
}

/** The bob: how far the boat rises (world units) and how far it rolls and pitches (radians), slow and small. */
export const BOB = { rise: 0.35, roll: 0.06, pitch: 0.035, speed: 1.4 } as const;

/** The boat's rise, roll and pitch after `flow` seconds of the motion clock (it stands still at rest). */
export function boatBob(flow: number, phase: number): { rise: number; roll: number; pitch: number } {
  const a = flow * BOB.speed + phase;
  return { rise: BOB.rise * Math.sin(a), roll: BOB.roll * Math.sin(a * 0.83 + 1.1), pitch: BOB.pitch * Math.sin(a * 0.61 + 2.3) };
}
