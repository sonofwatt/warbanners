// The tile marks in the 3D scene: the move rings, the attack and ability rings, the selected tile's outline and the
// gold ready glow. The svg draws them over the whole terrain canvas, so over the 3D look a ring or an outline ran
// across a tree or a mountain standing in front of it (David, 2026-12-04: highlights clipped through solid objects).
// Here the same shapes, with the svg's sizes, colours and see-through, lie on the ground as flat meshes built in board
// space (so on screen they match the svg marks) and lifted onto the ground's height, as the borders are. They are
// drawn with the depth test and nothing of them shows through what stands in front, as the borders do (David,
// 2026-12-02). The svg keeps them for tiles the 3D look does not draw (fog) and whenever the 3D look is off.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, LessEqualDepth, Mesh, NormalBlending, ShaderMaterial } from 'three';
import type { HexKey } from '../../engine';
import { RING, shrink, topCorners, UNDER } from '../art/tiles';
import type { Mark } from '../board/mark';
import { groundUnder, levelGround } from './borders';
import { tileCode } from './codes';
import type { GlMap } from './input';
import { centre, COS_E, EDGE_NB, parse, SQUASH } from './layout';

/** One tile's marks: its mark (if any) and whether it glows as ready. */
export interface GlMark { key: HexKey; mark: Mark | null; ready: boolean }

/** How far above the ground the marks float, in world units: a little over the borders, so a ring lies on a border. */
const LIFT = 0.45;
const ELLIPSE_STEPS = 120;  // pieces round an ellipse
const FILL_RINGS = 6;       // rings a filled ellipse is cut into, so it follows the ground
const FILL_GRID = 8;        // cuts along each side of a filled hex's triangles
const JOIN_STEPS = 6;       // pieces of a round join

type Rgba = [number, number, number, number];
type P = { x: number; y: number };

const rgba = (hex: string, a: number): Rgba => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255, a];
};
const WHITE = '#FFFFFF';

/** Triangles in tile-local board space, each corner with its colour. */
class Shapes {
  readonly xy: number[] = [];
  readonly col: number[] = [];
  /** 1 on a corner of the ready glow, which pulses, else 0. */
  readonly pulse: number[] = [];
  pulsing = 0;
  tri(a: P, b: P, c: P, k: Rgba): void {
    for (const p of [a, b, c]) { this.xy.push(p.x, p.y); this.col.push(...k); this.pulse.push(this.pulsing); }
  }
  quad(a: P, b: P, c: P, d: P, k: Rgba): void { this.tri(a, b, c, k); this.tri(a, c, d, k); }
}

const onEllipse = (rx: number, ry: number, cy: number, t: number, off: number): P => {
  const c = Math.cos(t), s = Math.sin(t);
  const nx = ry * c, ny = rx * s, n = Math.hypot(nx, ny) || 1;
  return { x: rx * c + (nx / n) * off, y: cy + ry * s + (ny / n) * off };
};

/** An ellipse's fill, cut into rings and pieces so it follows the ground. */
function fillEllipse(out: Shapes, rx: number, ry: number, cy: number, k: Rgba): void {
  const at = (f: number, t: number): P => ({ x: rx * f * Math.cos(t), y: cy + ry * f * Math.sin(t) });
  for (let i = 0; i < ELLIPSE_STEPS; i++) {
    const t0 = (i / ELLIPSE_STEPS) * Math.PI * 2, t1 = ((i + 1) / ELLIPSE_STEPS) * Math.PI * 2;
    out.tri({ x: 0, y: cy }, at(1 / FILL_RINGS, t0), at(1 / FILL_RINGS, t1), k);
    for (let j = 1; j < FILL_RINGS; j++) out.quad(at(j / FILL_RINGS, t0), at((j + 1) / FILL_RINGS, t0), at((j + 1) / FILL_RINGS, t1), at(j / FILL_RINGS, t1), k);
  }
}

/**
 * An ellipse's stroke, `w` wide and centred on it as the svg's is, optionally dashed (the svg's dash array, from the
 * point at the right going round clockwise on screen, as an svg ellipse's path does).
 */
function strokeEllipse(out: Shapes, rx: number, ry: number, cy: number, w: number, k: Rgba, dash?: readonly [number, number]): void {
  const lens: number[] = [0];
  for (let i = 0; i < ELLIPSE_STEPS; i++) {
    const a = onEllipse(rx, ry, cy, (i / ELLIPSE_STEPS) * Math.PI * 2, 0), b = onEllipse(rx, ry, cy, ((i + 1) / ELLIPSE_STEPS) * Math.PI * 2, 0);
    lens.push(lens[i]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  for (let i = 0; i < ELLIPSE_STEPS; i++) {
    if (dash !== undefined && ((lens[i]! + lens[i + 1]!) / 2) % (dash[0] + dash[1]) >= dash[0]) continue;
    const t0 = (i / ELLIPSE_STEPS) * Math.PI * 2, t1 = ((i + 1) / ELLIPSE_STEPS) * Math.PI * 2;
    out.quad(onEllipse(rx, ry, cy, t0, -w / 2), onEllipse(rx, ry, cy, t0, w / 2), onEllipse(rx, ry, cy, t1, w / 2), onEllipse(rx, ry, cy, t1, -w / 2), k);
  }
}

/** A convex polygon's fill (centred on the tile), each fan triangle cut into a grid so it follows the ground. */
function fillPolygon(out: Shapes, pts: readonly P[], k: Rgba): void {
  const o = { x: 0, y: 0 };
  const mix = (a: P, b: P, c: P, u: number, v: number): P => ({ x: a.x + (b.x - a.x) * u + (c.x - a.x) * v, y: a.y + (b.y - a.y) * u + (c.y - a.y) * v });
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    const n = FILL_GRID;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n - r; c++) {
        const p = (u: number, v: number): P => mix(o, a, b, u / n, v / n);
        out.tri(p(r, c), p(r + 1, c), p(r, c + 1), k);
        if (c < n - r - 1) out.tri(p(r + 1, c), p(r + 1, c + 1), p(r, c + 1), k);
      }
    }
  }
}

/**
 * A closed convex polygon's stroke, `w` wide and centred on its edges, with round joins as the svg's
 * stroke-linejoin round: the inside corners mitred, the outside ones a fan, with no piece laid over another (an
 * overlap would show darker where the stroke is see-through).
 */
function strokePolygon(out: Shapes, pts: readonly P[], w: number, k: Rgba): void {
  const n = pts.length, h = w / 2;
  const normal = (a: P, b: P): P => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: dy / l, y: -dx / l }; };
  // Clockwise or not, the outward normal points away from the centre.
  const out1 = (a: P, b: P): P => { const m = normal(a, b); return m.x * (a.x + b.x) + m.y * (a.y + b.y) >= 0 ? m : { x: -m.x, y: -m.y }; };
  const inner: P[] = [], arcs: P[][] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n]!, p = pts[i]!, next = pts[(i + 1) % n]!;
    const m0 = out1(prev, p), m1 = out1(p, next);
    const bis = { x: m0.x + m1.x, y: m0.y + m1.y }, bl = Math.hypot(bis.x, bis.y) || 1;
    const cos = (m0.x * m1.x + m0.y * m1.y + 1) / 2;
    const miter = h / Math.sqrt(Math.max(cos, 1e-6));
    inner.push({ x: p.x - (bis.x / bl) * miter, y: p.y - (bis.y / bl) * miter });
    const a0 = Math.atan2(m0.y, m0.x);
    let a1 = Math.atan2(m1.y, m1.x);
    while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
    while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
    const arc: P[] = [];
    for (let s = 0; s <= JOIN_STEPS; s++) { const a = a0 + ((a1 - a0) * s) / JOIN_STEPS; arc.push({ x: p.x + h * Math.cos(a), y: p.y + h * Math.sin(a) }); }
    arcs.push(arc);
  }
  for (let i = 0; i < n; i++) {
    const arc = arcs[i]!;
    for (let s = 0; s < JOIN_STEPS; s++) out.tri(inner[i]!, arc[s]!, arc[s + 1]!, k);
    const j = (i + 1) % n;
    out.quad(inner[i]!, arc[JOIN_STEPS]!, arcs[j]![0]!, inner[j]!, k);
  }
}

/** The shapes of one tile's marks, in tile-local board space, as the svg draws them (art/tiles.tsx), in its order. */
export function markShapes(m: Pick<GlMark, 'mark' | 'ready'>): Shapes {
  const out = new Shapes();
  if (m.ready) {
    const face = shrink(topCorners(), 0.94);
    out.pulsing = 1;
    fillPolygon(out, face, rgba('#FFC81A', 0.3));
    strokePolygon(out, face, 1.6, rgba('#D98E04', 0.85));
    out.pulsing = 0;
  }
  const ring = (colour: string, fill: number): void => {
    fillEllipse(out, RING.rx, RING.ry, 0, rgba(colour, fill));
    strokeEllipse(out, RING.rx, RING.ry, 0, 5, rgba(UNDER, 0.45));
    strokeEllipse(out, RING.rx, RING.ry, 0, 3.2, rgba(colour, 1));
  };
  switch (m.mark) {
    case 'move':
      strokeEllipse(out, 7.6, 4.7, 1.2, 3.2, rgba(UNDER, 0.5));
      strokeEllipse(out, 7.6, 4.7, 0, 3.2, rgba(WHITE, 1));
      break;
    case 'moveEnds':
      strokeEllipse(out, 7.6, 4.7, 1.2, 3.2, rgba(UNDER, 0.5));
      strokeEllipse(out, 7.6, 4.7, 0, 3.2, rgba(WHITE, 1), [3.4, 2.6]);
      fillEllipse(out, 1.8, 1.1, 0, rgba(WHITE, 1));
      strokeEllipse(out, 1.8, 1.1, 0, 0.8, rgba(UNDER, 0.5));
      break;
    case 'attack':
      ring('#F0402F', 0.22);
      break;
    case 'ability':
      ring('#9B5CF6', 0.22);
      strokeEllipse(out, RING.rx, RING.ry, 0, 1.4, rgba(WHITE, 1), [4, 4]);
      break;
    case 'selected': {
      const face = shrink(topCorners(), 0.9);
      fillPolygon(out, face, rgba(WHITE, 0.18));
      strokePolygon(out, face, 4.4, rgba(UNDER, 0.45));
      strokePolygon(out, face, 2.4, rgba(WHITE, 1));
      break;
    }
    default:
      break;
  }
  return out;
}

/** The marks the 3D scene draws: those on tiles it draws (not fog), with anything to show. */
export function marksShown(map: GlMap, marks: readonly GlMark[]): GlMark[] {
  return marks.filter((m) => map.tiles[m.key] !== undefined && (m.mark !== null || m.ready));
}

/** Each kind of mark's shapes, made once: they are the same on every tile, and a selection shows many. */
const shapesMade = new Map<string, Shapes>();
function shapesOf(m: Pick<GlMark, 'mark' | 'ready'>): Shapes {
  const k = `${m.mark ?? '-'}|${m.ready ? 1 : 0}`;
  let s = shapesMade.get(k);
  if (s === undefined) { s = markShapes(m); shapesMade.set(k, s); }
  return s;
}

/** One tile's marks as world positions and colours (x, y, z and r, g, b, a per corner). */
interface TileMesh { pos: Float32Array; col: readonly number[]; pulse: readonly number[] }
function tileMesh(map: GlMap, m: GlMark): TileMesh {
  const shapes = shapesOf(m);
  const { q, r } = parse(m.key);
  const c = centre(q, r);
  const bx = c.x, by = c.z * SQUASH;
  const xy = shapes.xy, n = xy.length / 2;
  const pos = new Float32Array(n * 3);
  // On level ground (most tiles) the marks are the flat shapes, moved to the tile.
  const level = levelGround(map, m.key);
  if (level !== null) {
    const h = level + LIFT, lift = h * COS_E;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = bx + xy[i * 2]!;
      pos[i * 3 + 1] = h;
      pos[i * 3 + 2] = (by + xy[i * 2 + 1]! + lift) / SQUASH;
    }
    return { pos, col: shapes.col, pulse: shapes.pulse };
  }
  const ground = groundUnder(map, m.key, LIFT);
  // Neighbouring triangles share corners: each one's height is looked up once.
  const seen = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2]!, y = xy[i * 2 + 1]!;
    const k = Math.round(x * 100) * 100000 + Math.round(y * 100);
    let h = seen.get(k);
    if (h === undefined) { h = ground(x, y) + LIFT; seen.set(k, h); }
    pos[i * 3] = bx + x;
    pos[i * 3 + 1] = h;
    pos[i * 3 + 2] = (by + y + h * COS_E) / SQUASH;
  }
  return { pos, col: shapes.col, pulse: shapes.pulse };
}

const vert = /* glsl */ `
attribute vec4 aColour;
attribute float aPulse;
uniform float uGlow;
varying vec4 vColour;
void main() {
  vColour = vec4(aColour.rgb, aColour.a * mix(1.0, uGlow, aPulse));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;
const frag = /* glsl */ `
varying vec4 vColour;
void main() { gl_FragColor = vColour; }`;

/** The svg's ready pulse (theme.css ready-pulse): 0.75 to 1 and back every 2.6 s, eased, starting dim. At motion
 *  level 0 (reduced motion, or the board at rest) it holds at full strength, as the svg does under reduced motion. */
export const PULSE_S = 2.6;
export function readyGlow(t: number, level: number): number {
  const wave = 0.875 - 0.125 * Math.cos((2 * Math.PI * t) / PULSE_S);
  const l = Math.min(1, Math.max(0, level));
  return 1 - l * (1 - wave);
}

export interface Marks3d {
  readonly group: Group;
  /** The map the marks lie on (their ground's height), when it changes. */
  setMap(map: GlMap): void;
  /** The tiles' marks now. Cheap: each tile's mesh is kept by what it shows and the ground under it. */
  setMarks(marks: readonly GlMark[]): void;
  /** The clock, in seconds, and the motion level (0 to 1): the ready glow pulses as the svg's does, held at rest. */
  setTime(t: number, level: number): void;
  /** Whether a ready glow is shown, so the board keeps drawing frames while it pulses. */
  pulsing(): boolean;
  /** The ready glow's strength now (0.75 to 1), for tests. */
  glow(): number;
  /** Triangles in the marks mesh, for tests. */
  triangles(): number;
  dispose(): void;
}

export function createMarks3d(): Marks3d {
  // Drawn only where it is the nearest thing, over the ground and everything on it, leaving the depth buffer alone.
  // See-through as the svg's marks are, each shape blended over those drawn before it, in the svg's order.
  const mat = new ShaderMaterial({
    uniforms: { uGlow: { value: 1 } },
    vertexShader: vert, fragmentShader: frag,
    depthWrite: false, side: DoubleSide, depthFunc: LessEqualDepth, transparent: true, blending: NormalBlending,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  });
  const group = new Group();
  const mesh = new Mesh(new BufferGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6; // after the borders (5), which a ring may lie on
  group.add(mesh);
  let map: GlMap | null = null;
  let marks: readonly GlMark[] = [];
  let sig: string | null = null;
  let anyReady = false;
  const cache = new Map<string, TileMesh>();
  const groundSig = (k: HexKey): string => {
    const { q, r } = parse(k);
    return [k, ...EDGE_NB.map(([dq, dr]) => `${q + dq},${r + dr}`)].map((n) => { const t = map!.tiles[n]; return t === undefined ? 'x' : tileCode(t, false); }).join(',');
  };
  function rebuild(): void {
    if (map === null) return;
    const shown = marksShown(map, marks);
    anyReady = shown.some((m) => m.ready);
    const parts = shown.map((m) => `${m.mark ?? '-'}|${m.ready ? 1 : 0}|${groundSig(m.key)}`);
    const k = parts.join(' ');
    if (k === sig) return;
    sig = k;
    const keep = new Set(parts);
    for (const c of cache.keys()) if (!keep.has(c)) cache.delete(c);
    const tiles = shown.map((m, i) => {
      let t = cache.get(parts[i]!);
      if (t === undefined) { t = tileMesh(map!, m); cache.set(parts[i]!, t); }
      return t;
    });
    const corners = tiles.reduce((sum, t) => sum + t.pos.length / 3, 0);
    const pos = new Float32Array(corners * 3), col = new Float32Array(corners * 4), pulse = new Float32Array(corners);
    let at = 0;
    for (const t of tiles) {
      pos.set(t.pos, at * 3);
      col.set(t.col, at * 4);
      pulse.set(t.pulse, at);
      at += t.pos.length / 3;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aColour', new BufferAttribute(col, 4));
    geo.setAttribute('aPulse', new BufferAttribute(pulse, 1));
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }
  return {
    group,
    setMap(m) { map = m; rebuild(); },
    setMarks(m) { marks = m; rebuild(); },
    setTime(t, level) { mat.uniforms.uGlow!.value = readyGlow(t, level); },
    pulsing: () => anyReady,
    glow: () => mat.uniforms.uGlow!.value as number,
    triangles: () => (mesh.geometry.attributes.position?.count ?? 0) / 3,
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
