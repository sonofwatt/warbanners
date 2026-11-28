// rules 12: the Fisheries' fishing boats. Each is a small wooden rowboat (our own design): a planked hull with a
// pointed bow and a flat transom, two thwarts to sit on, a pair of oars shipped out over the sides, and a fishing rod
// out over the stern with its line down to a red and white float. One mesh for every boat on the map (a fill and its
// toon outline), rebuilt only when the fisheries change, in the toon style of the other buildings (buildings.ts).
//
// The boats bob on the water's motion clock, posed in the vertex shader about each boat's own middle (boatLayout.ts
// boatBob, line for line), so a frame of bobbing boats costs two draw calls and no geometry upload. With the figures'
// canvas they draw there, between the fish's depth-only copy of what stands in front (water.ts) and its depth clear,
// so a tree or a peak in front still hides them; without it they stand on the terrain. At rest and under reduced
// motion the clock stands still, and so do the boats.
import { BackSide, BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, RingGeometry, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HexKey } from '../../engine';
import { BOAT, BOB, boatBob, boatSpots } from './boatLayout';
import type { BoatSpot } from './boatLayout';
import { coloured, repaint } from './geom';
import type { GlMap } from './input';
import { parse } from './layout';
import { propFrag } from './shaders';
import { Kit } from './town';

export interface Boats {
  readonly group: Group;
  setMap(map: GlMap): void;
  setVeil(veiled: readonly HexKey[]): void;
  /** The motion clock in seconds (it stands still at rest and under reduced motion). */
  setTime(flow: number): void;
  /** The first boat's rise over the water now, world units; for tests. */
  rise(): number;
  boxes(): readonly BoatSpot['box'][];
  count(): number;
  triangles(): number;
  dispose(): void;
}

const W = {
  plank: '#B07A48', plankLight: '#BD8550', trim: '#F1E3C2', rim: '#6E4A33', inside: '#8A5A33', floor: '#9C6B3E',
  seat: '#D9AE73', oar: '#C9995A', blade: '#B07A48', rod: '#4A3324', reel: '#9AA2AC', line: '#F6F1E4',
  floatRed: '#E2402F', floatWhite: '#FFF6E0', ripple: '#CFEFFB',
} as const;

// The hull's stations, stern (t 0, the transom) to bow (t 1, the stem): half beam as a share of the beam's half, and
// the gunwale's height over the water (the sheer rises to the bow).
const STATIONS: readonly [t: number, w: number, sheer: number][] = [
  [0, 0.7, 2.5], [0.16, 0.9, 2.3], [0.4, 1, 2.2], [0.64, 0.9, 2.4], [0.84, 0.56, 2.95], [1, 0, 3.7],
];
const SKIN = 0.42;

/** A hull section at half beam w and sheer s: gunwale, chine, bilge and keel, port to starboard (z from -w to w). */
function outerSection(w: number, s: number): [number, number][] {
  return [[-w, s], [-0.9 * w, 1.0], [-0.55 * w, 0.05], [0, -0.25], [0.55 * w, 0.05], [0.9 * w, 1.0], [w, s]];
}
function innerSection(w: number, s: number): [number, number][] {
  const v = Math.max(0, w - SKIN);
  return [[-v, s - 0.08], [-0.9 * v, 1.25], [-0.5 * v, 0.62], [0, 0.55], [0.5 * v, 0.62], [0.9 * v, 1.25], [v, s - 0.08]];
}

/** Triangles, each turned to face away from (or, with `inward`, toward) the axis point beside it. */
class Tris {
  readonly pos: number[] = [];
  tri(a: number[], b: number[], c: number[], axis: (x: number) => number[], inward = false): void {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!;
    const vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-8) return;   // where the sections meet at the stem
    const mx = (a[0]! + b[0]! + c[0]!) / 3, my = (a[1]! + b[1]! + c[1]!) / 3, mz = (a[2]! + b[2]! + c[2]!) / 3;
    const o = axis(mx);
    const out = nx * (mx - o[0]!) + ny * (my - o[1]!) + nz * (mz - o[2]!) > 0;
    if (out !== inward) this.pos.push(...a, ...b, ...c);
    else this.pos.push(...a, ...c, ...b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], axis: (x: number) => number[], inward = false): void {
    this.tri(a, b, c, axis, inward);
    this.tri(a, c, d, axis, inward);
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    return g;
  }
}

const L = BOAT.length, HB = BOAT.beam / 2;
const xAt = (t: number): number => -L / 2 + t * L;
const axisOut = (x: number): number[] => [x, 1.2, 0];

/** The boat's parts in its own frame: bow to +x, up +y, the waterline at y 0, the middle of its length at x 0. */
export function boatParts(): { parts: BufferGeometry[]; still: BufferGeometry[] } {
  const k = new Kit();
  // Parts painted triangle by triangle, already coloured (the Kit would paint them one colour).
  const painted: BufferGeometry[] = [];
  // The outer planking: strakes of two woods, the top one painted cream, as the svg buildings' trims.
  const shell = new Tris();
  const secs = STATIONS.map(([t, w, s]) => ({ x: xAt(t), o: outerSection(w * HB, s), i: innerSection(w * HB, s) }));
  for (let j = 0; j + 1 < secs.length; j++) {
    const a = secs[j]!, b = secs[j + 1]!;
    for (let n = 0; n + 1 < a.o.length; n++) {
      shell.quad([a.x, a.o[n]![1], a.o[n]![0]], [b.x, b.o[n]![1], b.o[n]![0]], [b.x, b.o[n + 1]![1], b.o[n + 1]![0]], [a.x, a.o[n + 1]![1], a.o[n + 1]![0]], axisOut);
    }
  }
  // The transom: the stern's flat board, out to the stern.
  const st = secs[0]!;
  const sternAxis = (): number[] => [st.x + 5, 1.2, 0];
  for (let n = 1; n + 1 < st.o.length; n++) shell.tri([st.x, st.o[0]![1], st.o[0]![0]], [st.x, st.o[n]![1], st.o[n]![0]], [st.x, st.o[n + 1]![1], st.o[n + 1]![0]], sternAxis);
  const outer = coloured(shell.geometry(), W.plank, 0, 0.7);
  repaint(outer, (cx, cy) => (cy > 1.75 ? W.trim : Math.floor((cy + 0.4) / 0.62) % 2 === 0 ? W.plank : W.plankLight));
  painted.push(outer);
  // The inside, darker, its floor boards a little lighter; the stern's inner board faces into the boat.
  const inner = new Tris();
  const axisIn = (x: number): number[] => [x, 6, 0];
  for (let j = 0; j + 1 < secs.length; j++) {
    const a = secs[j]!, b = secs[j + 1]!;
    const ax = j === 0 ? a.x + SKIN : a.x;
    for (let n = 0; n + 1 < a.i.length; n++) {
      inner.quad([ax, a.i[n]![1], a.i[n]![0]], [b.x, b.i[n]![1], b.i[n]![0]], [b.x, b.i[n + 1]![1], b.i[n + 1]![0]], [ax, a.i[n + 1]![1], a.i[n + 1]![0]], axisIn, true);
    }
  }
  const sx = st.x + SKIN;
  const toBow = (): number[] => [sx - 5, 1.2, 0];
  for (let n = 1; n + 1 < st.i.length; n++) inner.tri([sx, st.i[0]![1], st.i[0]![0]], [sx, st.i[n]![1], st.i[n]![0]], [sx, st.i[n + 1]![1], st.i[n + 1]![0]], toBow);
  const inside = coloured(inner.geometry(), W.inside, 0, 0);
  repaint(inside, (cx, cy, _cz, _nx, ny) => (ny > 0.8 && cy < 0.8 ? (Math.floor(cx / 1.6) % 2 === 0 ? W.floor : W.inside) : null));
  painted.push(inside);
  // The gunwale's cap, dark, all round the rim (and over the transom's top).
  const rim = new Tris();
  const up = (x: number): number[] => [x, -20, 0];
  for (let j = 0; j + 1 < secs.length; j++) {
    const a = secs[j]!, b = secs[j + 1]!;
    const ax = j === 0 ? a.x + SKIN : a.x;
    for (const side of [0, a.o.length - 1]) {
      const ao = a.o[side]!, bo = b.o[side]!, ai = a.i[side]!, bi = b.i[side]!;
      rim.quad([a.x, ao[1] + 0.12, ao[0]], [b.x, bo[1] + 0.12, bo[0]], [b.x, bi[1] + 0.12, bi[0]], [ax, ai[1] + 0.12, ai[0]], up);
    }
  }
  const so = st.o, si = st.i;
  rim.quad([st.x, so[0]![1] + 0.12, so[0]![0]], [st.x, so[6]![1] + 0.12, so[6]![0]], [sx, si[6]![1] + 0.12, si[6]![0]], [sx, si[0]![1] + 0.12, si[0]![0]], up);
  k.add(rim.geometry(), W.rim, 0.25);
  // Two thwarts across the boat, and a small seat in the stern for the one fishing.
  for (const [t, d] of [[0.34, 1.9], [0.62, 1.7], [0.08, 1.6]] as const) {
    const x = xAt(t);
    const w = 2 * (HB * (t < 0.4 ? 0.9 + 0.1 * (t - 0.16) / 0.24 : 1 - 0.1 * (t - 0.4) / 0.24) - SKIN) + 0.3;
    k.box(d, 0.42, w, x, 1.55, 0, W.seat, 0.3);
  }
  // The oars, shipped: their looms rest on the gunwales by the forward thwart, the blades out over the water and
  // swept back, dipping toward it.
  for (const side of [-1, 1]) {
    const lock = [xAt(0.5), 2.45, side * (HB - 0.2)] as const;
    const handle = [lock[0] + 2.2, 2.9, side * (HB - 1.6)] as const;
    const end = [lock[0] - 6.8, 0.35, side * (HB + 2.6)] as const;
    const len = Math.hypot(end[0] - handle[0], end[1] - handle[1], end[2] - handle[2]);
    const shaft = new CylinderGeometry(0.24, 0.24, len, 6);
    shaft.translate(0, len / 2, 0);
    aim(shaft, handle, end);
    k.add(shaft, W.oar, 0.25);
    // The blade: the last third of the oar, flat and wide, lying nearly flat on the water.
    const from = [handle[0] + (end[0] - handle[0]) * 0.72, handle[1] + (end[1] - handle[1]) * 0.72, handle[2] + (end[2] - handle[2]) * 0.72] as const;
    const bl = Math.hypot(end[0] - from[0], end[1] - from[1], end[2] - from[2]) + 0.4;
    const blade = new BoxGeometry(1.5, bl, 0.28);
    blade.rotateY(Math.PI / 2);
    blade.translate(0, bl / 2, 0);
    aim(blade, from, end);
    k.add(blade, W.blade, 0.25);
  }
  // The rod: from a holder in the stern, up and back out over the water; a reel by its butt; the line hanging from
  // its tip to the float.
  const butt = [xAt(0.1), 1.7, 0.9] as const;
  const tip = [xAt(0) - 7.5, BOAT.rodTip, 1.4] as const;
  const rodLen = Math.hypot(tip[0] - butt[0], tip[1] - butt[1], tip[2] - butt[2]);
  const rod = new CylinderGeometry(0.16, 0.36, rodLen, 6);
  rod.translate(0, rodLen / 2, 0);
  aim(rod, butt, tip);
  k.add(rod, W.rod, 0.3);
  const reel = new CylinderGeometry(0.55, 0.55, 0.5, 7);
  reel.rotateX(Math.PI / 2);
  reel.translate(butt[0] - 0.9, butt[1] + 1.4, butt[2] + 0.45);
  k.add(reel, W.reel, 0.15, 0.4);
  const fl = [tip[0] - 1.6, 0.35, tip[2] + 1.2] as const;
  const lineLen = Math.hypot(tip[0] - fl[0], tip[1] - fl[1], tip[2] - fl[2]);
  const line = new CylinderGeometry(0.13, 0.13, lineLen, 4);
  line.translate(0, lineLen / 2, 0);
  aim(line, fl, tip);
  k.add(line, W.line, 0);
  const red = new IcosahedronGeometry(0.75, 0);
  red.scale(1, 0.85, 1);
  red.translate(fl[0], fl[1] + 0.25, fl[2]);
  const float = coloured(red, W.floatRed, 0.4, 0.2);
  repaint(float, (_x, cy) => (cy < fl[1] + 0.1 ? W.floatWhite : null));
  painted.push(float);
  const parts = [...k.done(0, 0, 0, 0), ...painted];
  // The water's rings: round the hull and round the float. They lie on the surface and do not bob.
  const still: BufferGeometry[] = [];
  const hull = new RingGeometry(0.86, 1, 28, 1);
  hull.rotateX(-Math.PI / 2);
  hull.scale(L / 2 + 1.4, 1, HB + 1.2);
  hull.translate(0.4, 0.06, 0);
  still.push(coloured(hull, W.ripple, 0, 0));
  const ring = new RingGeometry(1.2, 1.65, 14, 1);
  ring.rotateX(-Math.PI / 2);
  ring.translate(fl[0], 0.06, fl[2]);
  still.push(coloured(ring, W.ripple, 0, 0));
  // Shaped at a modest size and drawn larger, as the other buildings are (buildingLayout.ts PIECE_SIZE).
  for (const g of [...parts, ...still]) g.scale(BOAT.size, BOAT.size, BOAT.size);
  return { parts, still };
}

/** Turn a part standing up the y axis from its foot at the origin so it runs from `a` to `b`, and move it to `a`. */
function aim(g: BufferGeometry, a: readonly number[], b: readonly number[]): void {
  const dx = b[0]! - a[0]!, dy = b[1]! - a[1]!, dz = b[2]! - a[2]!;
  const len = Math.hypot(dx, dy, dz);
  // Tip it over from up toward the direction in its vertical plane, then turn that plane round to the direction.
  g.rotateZ(-Math.acos(dy / len));
  g.rotateY(Math.atan2(-dz, dx));
  g.translate(a[0]!, a[1]!, a[2]!);
}

// propVert, with every corner (and its normal and outline push) rolled, pitched and lifted about its boat's middle
// (aHub.xyz) by the clock plus the boat's own phase (aHub.w), as boatLayout.ts boatBob; aBob is 0 on the still rings.
// aHead is the boat's heading: the roll is about its length, the pitch about its beam.
const vert = /* glsl */ `
attribute float aGloss; attribute vec3 aOut; attribute float aVeil; attribute vec4 aHub; attribute float aHead; attribute float aBob;
uniform float uOutline, uFlow;
varying vec3 vColor; varying vec3 vNormal; varying float vGloss; varying vec3 vWorld; varying float vVeil; varying float vFire;
mat3 turn(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t * k.x * k.x + c, t * k.x * k.y + s * k.z, t * k.x * k.z - s * k.y,
              t * k.x * k.y - s * k.z, t * k.y * k.y + c, t * k.y * k.z + s * k.x,
              t * k.x * k.z + s * k.y, t * k.y * k.z - s * k.x, t * k.z * k.z + c);
}
void main() {
  float a = uFlow * ${BOB.speed.toFixed(3)} + aHub.w;
  float rise = ${BOB.rise.toFixed(3)} * sin(a) * aBob;
  float roll = ${BOB.roll.toFixed(3)} * sin(a * 0.83 + 1.1) * aBob;
  float pitch = ${BOB.pitch.toFixed(3)} * sin(a * 0.61 + 2.3) * aBob;
  vec3 along = vec3(cos(aHead), 0.0, -sin(aHead));
  vec3 across = vec3(sin(aHead), 0.0, cos(aHead));
  mat3 m = turn(along, roll) * turn(across, pitch);
  vColor = color; vGloss = aGloss;
  vNormal = m * normal;
  vVeil = aVeil * 0.3;
  vFire = 0.0;
  vec3 p = aHub.xyz + m * (position - aHub.xyz + aOut * uOutline) + vec3(0.0, rise, 0.0);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const hexId = (q: number, r: number): number => (q + 512) * 1024 + (r + 512);

function geometryOf(spots: readonly BoatSpot[]): BufferGeometry {
  const { parts, still } = boatParts();
  const all: BufferGeometry[] = [];
  for (const s of spots) {
    for (const [list, bob] of [[parts, 1], [still, 0]] as const) {
      for (const part of list) {
        const g = part.clone();
        g.rotateY(s.heading);
        g.translate(s.x, s.y, s.z);
        const n = g.attributes.position!.count;
        const hub = new Float32Array(n * 4), head = new Float32Array(n), bobs = new Float32Array(n), hex = new Float32Array(n * 2);
        const { q, r } = parse(s.key);
        for (let i = 0; i < n; i++) {
          hub[i * 4] = s.x; hub[i * 4 + 1] = s.y; hub[i * 4 + 2] = s.z; hub[i * 4 + 3] = s.phase;
          head[i] = s.heading; bobs[i] = bob;
          hex[i * 2] = q; hex[i * 2 + 1] = r;
        }
        g.setAttribute('aHub', new Float32BufferAttribute(hub, 4));
        g.setAttribute('aHead', new Float32BufferAttribute(head, 1));
        g.setAttribute('aBob', new Float32BufferAttribute(bobs, 1));
        g.setAttribute('aHex', new Float32BufferAttribute(hex, 2));
        all.push(g);
      }
    }
  }
  for (const p of [...parts, ...still]) p.dispose();
  const merged = mergeGeometries(all)!;
  for (const g of all) g.dispose();
  return merged;
}

/**
 * The boats. `order`: the render order to draw them at (on the figures' canvas, between the fish's occluder and its
 * depth clear, water.ts), so what stands in front still hides them.
 */
export function createBoats(shared: Record<string, { value: unknown }>, order = 0): Boats {
  const flow = { value: 0 };
  const uniforms = (outline: boolean): Record<string, { value: unknown }> => ({
    ...shared, uFlow: flow, uOutline: { value: outline ? 0.55 : 0 }, uIsOutline: { value: outline },
  });
  const fill = new ShaderMaterial({ uniforms: uniforms(false), vertexShader: vert, fragmentShader: propFrag, vertexColors: true });
  const hull = new ShaderMaterial({ uniforms: uniforms(true), vertexShader: vert, fragmentShader: propFrag, vertexColors: true, side: BackSide });
  const group = new Group();
  const fillMesh = new Mesh(new BufferGeometry(), fill);
  const hullMesh = new Mesh(fillMesh.geometry, hull);
  for (const m of [fillMesh, hullMesh]) { m.frustumCulled = false; m.renderOrder = order; }
  group.add(hullMesh, fillMesh);
  group.visible = false;
  let spots: BoatSpot[] = [];
  let sig = '';
  let flowNow = 0;
  let veiledNow = new Set<number>();
  function paintVeil(): void {
    const geo = fillMesh.geometry;
    const hex = geo.attributes.aHex;
    if (hex === undefined) return;
    const arr = new Float32Array(hex.count);
    for (let i = 0; i < hex.count; i++) arr[i] = veiledNow.has(hexId(hex.getX(i), hex.getY(i))) ? 1 : 0;
    geo.setAttribute('aVeil', new Float32BufferAttribute(arr, 1));
  }
  return {
    group,
    setMap(map) {
      const next = boatSpots(map);
      const s = next.map((b) => b.key).join(' ');
      if (s === sig) return;
      sig = s;
      spots = next;
      fillMesh.geometry.dispose();
      fillMesh.geometry = next.length ? geometryOf(next) : new BufferGeometry();
      hullMesh.geometry = fillMesh.geometry;
      group.visible = next.length > 0;
      paintVeil();
    },
    setVeil(veiled) {
      veiledNow = new Set(veiled.map((k) => { const { q, r } = parse(k); return hexId(q, r); }));
      paintVeil();
    },
    setTime(t) {
      flowNow = t;
      flow.value = t;
    },
    rise: () => (spots[0] === undefined ? 0 : boatBob(flowNow, spots[0].phase).rise),
    boxes: () => spots.map((s) => s.box),
    count: () => spots.length,
    triangles: () => {
      const g = fillMesh.geometry;
      return g.attributes.position === undefined ? 0 : g.attributes.position.count / 3;
    },
    dispose() {
      fillMesh.geometry.dispose();
      fill.dispose();
      hull.dispose();
      group.clear();
    },
  };
}
