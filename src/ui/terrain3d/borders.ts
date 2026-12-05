// Territory borders in the 3D scene. The svg draws each border as a 2.4 unit line just inside the tile's top face;
// over the 3D terrain that line would run across the front of a mountain, a city or a tree standing in front of it.
// Here the same lines lie on the ground as flat strips, built in board space (so on screen they have exactly the svg
// line's width and round caps) and lifted onto the ground's height. They are drawn with the depth test, so a mountain,
// a city or a tree in front hides the border completely (David, 2026-12-02: a faint line showing through made those
// objects look see-through). One mesh for the whole map, rebuilt only when the borders change.
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, LessEqualDepth, Mesh, ShaderMaterial,
} from 'three';
import { bordersKey, tileCode } from './codes';
import type { GlMap } from './input';
import { FOOT_PAD, footprintsNear, inFootprint } from './footprints';
import type { HexKey } from '../../engine';
import type { Footprint } from './footprints';
import { centre, COS_E, EDGE_NB, heightFn, isLevel, parse, SQUASH, tileSetup } from './layout';

/** How far above the ground the strip floats, in world units, so the ground never cuts into it. */
const LIFT = 0.35;
/** How close to the ground a looked-up height must come, in world units: far under anything that shows. */
const GROUND_EPS = 1e-3;
const STEPS = 24; // pieces per line, so the strip follows the ground's rise and fall and stops close to a mountain's foot
const CAP = 6; // sides of each round cap's half fan
/** The border line's width on screen, in board units: art/tiles.tsx BORDER_WIDTH (a test keeps them equal). */
export const STRIP_WIDTH = 2.4;

export interface BorderStrip {
  /** Triangle corners in board space (x, y) and their ground point's world height, flat: x, y, h per corner. */
  tris: number[];
  colour: string;
}

/**
 * The ground's world height under a board point (tile-local, round the tile `key`'s centre) as seen from the camera,
 * for something laid `lift` above the ground there. The point drawn at board (x, y) with height h is world
 * (x, h, (y + h COS_E) / SQUASH), so the height is found by a few rounds of a fixed point. Shared with marks.ts.
 */
/** The height of a tile whose ground is level everywhere, or null where it rises and falls (groundUnder then). */
export function levelGround(map: GlMap, key: HexKey): number | null {
  return isLevel(tileSetup(map, key)) ? (map.tiles[key]?.terrain === 'water' ? -2.2 : 0) : null;
}

export function groundUnder(map: GlMap, key: HexKey, lift: number): (x: number, y: number) => number {
  const t = map.tiles[key];
  const setup = tileSetup(map, key);
  const base = t?.terrain === 'water' ? -2.2 : 0;
  // Level ground (most tiles) needs no looking up: this runs for every corner of every mark and border, on each tap.
  if (isLevel(setup)) return () => base;
  const height = heightFn(setup);
  // The height h at which the ground under the point, seen from the board, is itself h: g(h) = 0.
  const g = (x: number, y: number, h: number): number => base + height(x, (y + (h + lift) * COS_E) / SQUASH) - h;
  return (x, y) => {
    // A few secant steps settle it on all but the steepest scree...
    let h0 = base, g0 = g(x, y, h0);
    if (Math.abs(g0) < GROUND_EPS) return h0;
    let h1 = h0 + g0, g1 = g(x, y, h1);
    for (let i = 0; i < 6 && Math.abs(g1) >= GROUND_EPS; i++) {
      const d = g1 - g0;
      if (d === 0) break;
      const h2 = h1 - (g1 * (h1 - h0)) / d;
      h0 = h1; g0 = g1; h1 = h2; g1 = g(x, y, h1);
    }
    if (Math.abs(g1) < GROUND_EPS) return h1;
    // ...and there the slow, damped walk does.
    let h = base;
    for (let i = 0; i < 24; i++) h = (h + base + height(x, (y + (h + lift) * COS_E) / SQUASH)) / 2;
    return h;
  };
}

/**
 * The strips for the map's borders, in board units round the board origin, with the ground's height under each
 * corner. Pure (no three.js objects), so it can be tested.
 */
export function borderStrips(map: GlMap): BorderStrip[] {
  const out: BorderStrip[] = [];
  const half = STRIP_WIDTH / 2;
  const cache = new Map<HexKey, Footprint[]>();
  for (const b of map.borders ?? []) {
    const t = map.tiles[b.key];
    if (t === undefined) continue;
    const { q, r } = parse(b.key);
    const c = centre(q, r);
    const bx = c.x, by = c.z * SQUASH; // the tile centre on the board
    const hAt = groundUnder(map, b.key, LIFT);
    const tris: number[] = [];
    const push = (x: number, y: number): void => { tris.push(bx + x, by + y, hAt(x, y) + LIFT); };
    // Not over a mountain's rock (footprints.ts): there the strip would lie on top of the low, shallow foot.
    const feet = footprintsNear(map, b.key, cache);
    const onRock = (x: number, y: number): boolean => {
      if (feet.length === 0) return false;
      const h = hAt(x, y) + LIFT;
      const wx = bx + x, wz = (by + y + h * COS_E) / SQUASH;
      return feet.some((f) => inFootprint(f, wx, wz, FOOT_PAD + half));
    };
    for (const [ax, ay, bx, by] of b.lines) {
      const a = { x: ax, y: ay }, e = { x: bx, y: by };
      const dx = e.x - a.x, dy = e.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * half, ny = (dx / len) * half;
      for (let i = 0; i < STEPS; i++) {
        const u0 = i / STEPS, u1 = (i + 1) / STEPS;
        const x0 = a.x + dx * u0, y0 = a.y + dy * u0, x1 = a.x + dx * u1, y1 = a.y + dy * u1;
        if (onRock((x0 + x1) / 2, (y0 + y1) / 2)) continue;
        push(x0 + nx, y0 + ny); push(x0 - nx, y0 - ny); push(x1 + nx, y1 + ny);
        push(x1 + nx, y1 + ny); push(x0 - nx, y0 - ny); push(x1 - nx, y1 - ny);
      }
      // Round caps, as the svg line's.
      for (const [px, py, sx, sy] of [[a.x, a.y, -dx / len, -dy / len], [e.x, e.y, dx / len, dy / len]] as const) {
        if (onRock(px, py)) continue;
        const a0 = Math.atan2(ny, nx);
        const turn = Math.atan2(sy, sx) - a0 > 0 ? 1 : -1;
        for (let k = 0; k < CAP; k++) {
          const t0 = a0 + (turn * Math.PI * k) / CAP, t1 = a0 + (turn * Math.PI * (k + 1)) / CAP;
          push(px, py);
          push(px + half * Math.cos(t0), py + half * Math.sin(t0));
          push(px + half * Math.cos(t1), py + half * Math.sin(t1));
        }
      }
    }
    out.push({ tris, colour: b.colour });
  }
  return out;
}

const vert = /* glsl */ `
attribute vec3 aColour;
varying vec3 vColour;
void main() {
  vColour = aColour;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;
const frag = /* glsl */ `
varying vec3 vColour;
void main() { gl_FragColor = vec4(vColour, 1.0); }`;

function geometryOf(strips: readonly BorderStrip[]): BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  for (const s of strips) {
    const hex = s.colour.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
    for (let i = 0; i < s.tris.length; i += 3) {
      const x = s.tris[i]!, y = s.tris[i + 1]!, h = s.tris[i + 2]!;
      pos.push(x, h, (y + h * COS_E) / SQUASH);
      col.push(r, g, b);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColour', new Float32BufferAttribute(col, 3));
  return geo;
}

export interface Borders {
  readonly group: Group;
  setMap(map: GlMap): void;
  /** Triangles in the border mesh, for tests and the report. */
  triangles(): number;
  dispose(): void;
}

export function createBorders(): Borders {
  // The strip leaves the depth buffer alone and draws only where it is the nearest thing. Overlapping caps never
  // double up, as it is opaque.
  const mat = new ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    // The strips' triangles wind either way, so both sides are drawn.
    depthWrite: false, side: DoubleSide, depthFunc: LessEqualDepth,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const group = new Group();
  const front = new Mesh(new BufferGeometry(), mat);
  front.frustumCulled = false;
  // After the ground and the props, so the depth buffer already holds everything that can stand in front.
  front.renderOrder = 5;
  group.add(front);
  let sig: string | null = null;
  return {
    group,
    setMap(map) {
      // The strips follow the ground, which depends on the tile and its neighbours: they rebuild when those change.
      const ground = (map.borders ?? []).map((b) => {
        const { q, r } = parse(b.key);
        return [b.key, ...EDGE_NB.map(([dq, dr]) => `${q + dq},${r + dr}`)].map((k) => { const t = map.tiles[k]; return t === undefined ? 'x' : tileCode(t, false); }).join(',');
      }).join(' ');
      const k = `${bordersKey(map.borders)}|${ground}`;
      if (k === sig) return;
      sig = k;
      front.geometry.dispose();
      front.geometry = geometryOf(borderStrips(map));
    },
    triangles: () => (front.geometry.attributes.position?.count ?? 0) / 3,
    dispose() {
      front.geometry.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
