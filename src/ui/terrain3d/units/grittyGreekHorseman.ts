// The Gritty Horseman for every owner but the Mongols: a Greek light cavalryman of the Spartans' world, in the
// Hoplite's style (toonHoplite.ts, the rules in grittyToon.ts). grittyHorseman in grittyRiders.ts dispatches here.
//
// A bronze Boeotian helmet (a rounded crown, its wide brim folded down over the ears and the nape, no crest), a white
// linen corselet with shoulder flaps tied down on the chest and a band of the owner's colour round the waist, two
// rows of linen strips (pteruges) at the hem over a short chiton in the owner's colour, a chlamys in the owner's colour
// pinned at the right shoulder and flying back from the shoulders, bare arms, laced boots (embades) and no stirrups, a
// pair of javelins in the right hand, a kopis hung at the saddle, no shield; a red roan with a white blaze.
//
// Wear: scuffed, dirt on the linen and the boots, a scratch on the helm; dented, a dent in the helm, a nick in the
// javelin and a scuff on the linen; battered, a crack in the helm, the linen torn, two strips gone from the pteruges
// and the cloak's hem ragged; broken (and since), the helmet is gone for good (short dark curls bound with a fillet in
// the owner's colour), the javelin snapped and its pair thrown.
import { BufferGeometry, Euler, Float32BufferAttribute, Vector3 } from 'three';
import { H, mix } from './kit';
import type { Kit, Surface, V3 } from './kit';
import { crack, dent, dirt, ell, scratches, smear, spear, tearPolys } from './parts';
import type { Look, Wear } from './parts';
import { bareFace, GT, helmBroken, metalEdge, vivid, worn } from './grittyToon';
import { hairCap } from './grittyBody';
import { flank, grittyHorse } from './grittyHorse';
import type { Coat } from './grittyHorse';
import {
  fist, HEAD_C, HEAD_R, HUNCH, lapSkirt, MOUNT_YAW, neck, RIDER, RIDER_YAW, riderArm, SEAT, TIP_RIGHT, torso, torsoFront,
  turned, WEAPON,
} from './grittyRider';
import { hoofBlood, WIDE } from './grittyRiders';
import type { RiderOpts, Shadow } from './grittyRiders';

/** A red roan: a rosy coat (white hairs through a red one), a dark mane and points, a white blaze. */
export const ROAN_G: Coat = { coat: '#9E6C54', shade: '#7C5240', mane: '#3A241C', hoof: '#3A2E24', points: '#4E3128', blaze: '#E6DED0' };
/** Aged linen for the corselet and its strips. */
export const LINEN = '#DCC9A0';
export const LINEN_DARK = '#9C8A64';
/** The helmet's bronze: bright, so it reads against the dark curls. */
export const BOEOTIAN = '#B48236';
export const BOEOTIAN_DARK = '#7E5A24';
/** Embades: laced calf boots, a lighter lining turned down at the top. */
export const EMBAS = '#6A4529';
export const EMBAS_LINING = '#A27E56';
export const CURLS = '#2A1B12';
const SHAFT = '#7A5A38';

// ---- the helmet ----

/** The brim's reach out from the crown and its drop, every 22.5 degrees from the front (0) round to the back (8). */
const BRIM_W = [0.7, 0.85, 1.3, 1.9, 2.25, 2.15, 1.85, 1.8, 1.9] as const;
const BRIM_D = [-0.2, -0.05, 0.4, 1.45, 2.0, 1.75, 1.1, 1.3, 1.5] as const;

/**
 * The Boeotian helmet: a rounded bronze crown with a ridge front to back, and the wide brim folded down at the sides
 * and the back, short over the brow so the eyes show; gold on the brim's edge. Scuffed, a scratch; dented, a dent;
 * battered, a crack down the crown.
 */
export function boeotianHelm(k: Kit, w: Wear): void {
  const h = HEAD_C, R = HEAD_R * 1.1;
  const cc: V3 = [h[0], h[1] + 1.95, h[2] - 0.45];
  // Curls at the nape under the brim.
  k.ball([h[0], h[1] - 0.6, h[2] - 2.6], 1, CURLS, { detail: 0, s: [3.4, 2.4, 2.0] });
  k.dome(cc, R, BOEOTIAN, { seg: 10, s: [1, 1.12, 1.02], gloss: 0.55 });
  // The brim: from just under the crown out through a fold and down to its edge, given a thickness.
  const N = 16, T = 0.32;
  const at = (i: number, out: number, drop: number): Vector3 => {
    const a = (i / N) * Math.PI * 2, u = Math.min(i, N - i);
    const ww = BRIM_W[u]!, dd = BRIM_D[u]!;
    const r = R - 0.15 + out * ww;
    return new Vector3(cc[0] + Math.sin(a) * r, cc[1] + 0.2 - drop * dd, cc[2] + Math.cos(a) * r * 1.02);
  };
  const rings = [[0, 0], [0.55, 0.22], [1, 1]] as const;
  const pos: number[] = [];
  const tri = (a: Vector3, b: Vector3, c: Vector3, ref: Vector3): void => {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    for (const v of n.dot(ref) >= 0 ? [a, b, c] : [a, c, b]) pos.push(v.x, v.y, v.z);
  };
  const edge: V3[] = [];
  for (let i = 0; i < N; i++) {
    const j = i + 1;
    const mid = new Vector3(Math.sin(((i + 0.5) / N) * Math.PI * 2), 0, Math.cos(((i + 0.5) / N) * Math.PI * 2));
    for (let r = 0; r + 1 < rings.length; r++) {
      const [o0, d0] = rings[r]!, [o1, d1] = rings[r + 1]!;
      const a = at(i, o0, d0), b = at(j, o0, d0), c = at(i, o1, d1), d = at(j, o1, d1);
      const up = mid.clone().multiplyScalar(r === 0 ? 0.2 : 0.9).add(new Vector3(0, 1, 0));
      tri(a, c, d, up); tri(a, d, b, up);
      const dn = new Vector3(0, -T, 0), down = up.clone().negate();
      tri(a.clone().add(dn), c.clone().add(dn), d.clone().add(dn), down); tri(a.clone().add(dn), d.clone().add(dn), b.clone().add(dn), down);
    }
    const c = at(i, 1, 1), d = at(j, 1, 1);
    tri(c, d, d.clone().add(new Vector3(0, -T, 0)), mid); tri(c, d.clone().add(new Vector3(0, -T, 0)), c.clone().add(new Vector3(0, -T, 0)), mid);
    edge.push([c.x, c.y - T / 2, c.z]);
  }
  edge.push(edge[0]!);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  k.add(g, BOEOTIAN, { gloss: 0.55, hull: 0.7 });
  metalEdge(k, edge, 0.2);
  // The ridge over the crown, front to back, and the dark line where the crown meets the brim.
  const crown = (t: number): V3 => {
    const a = Math.PI * t;
    return [cc[0], cc[1] + Math.sin(a) * R * 1.12 + 0.12, cc[2] + Math.cos(a) * R * 1.02 * 1.03];
  };
  metalEdge(k, [0.12, 0.3, 0.5, 0.7, 0.88].map(crown), 0.24, BOEOTIAN_DARK);
  // Wear on the crown's front.
  const s: Surface = (x, y) => {
    const dx = x - cc[0], dy = (y - cc[1]) / 1.12, dz = Math.sqrt(Math.max(0.3, (R + 0.05) ** 2 - dx * dx - dy * dy));
    return { p: [x, y, cc[2] + dz * 1.02], n: [dx / R, dy / R, dz / R] };
  };
  if (worn(w, 1)) scratches(k, s, [[h[0] + 0.9, cc[1] + 2.6, h[0] + 2.5, cc[1] + 1.4]], '#E7CF95', 0.24);
  if (worn(w, 2)) dent(k, s, h[0] - 1.9, cc[1] + 2.0, 0.65, BOEOTIAN);
  if (worn(w, 3)) crack(k, s, [h[0] - 0.9, cc[1] + 3.6, h[0] - 1.6, cc[1] + 2.4, h[0] - 1.1, cc[1] + 1.2], 0.24);
}

/** Bare-headed (the helmet lost): short dark curls, tufted over the crown and the sides. */
function curls(k: Kit): void {
  const h = HEAD_C, f = HEAD_R / 3.9;
  hairCap(k, h, HEAD_R, CURLS);
  const c: V3 = [h[0], h[1] + 0.9 * f, h[2] - 0.6 * f], R = HEAD_R * 1.13;
  // Curls standing out of the cap: a ring high over the crown, and one lower round the sides and back (none over the face).
  for (const [el, phis] of [[1.0, [-1.6, -0.55, 0.55, 1.6, Math.PI]], [0.35, [-2.0, -1.45, 1.45, 2.0, Math.PI - 0.5, Math.PI + 0.5]]] as const) {
    for (const ph of phis) {
      const d = [Math.sin(ph) * Math.cos(el), Math.sin(el), Math.cos(ph) * Math.cos(el)];
      k.ball([c[0] + d[0]! * R, c[1] + d[1]! * R, c[2] + d[2]! * R], 0.95 * f, CURLS, { detail: 0, hull: 0.4 });
    }
  }
  k.ball([c[0], c[1] + R * 0.98, c[2]], 1.1 * f, CURLS, { detail: 0, hull: 0.4 });
}

// ---- the body ----

/**
 * The linen corselet over the chiton: the body in linen, the shoulder flaps tied down on the chest, a band of the
 * owner's colour round the waist, two rows of linen strips at the hem (battered, two are torn away), and the chiton's
 * hem in the owner's colour below them.
 */
export function linenCorselet(k: Kit, c: Look, w: Wear): void {
  const main = vivid(c.main);
  lapSkirt(k, c.main, { r0: 5.7, y0: 17.6 });
  // The pteruges: two rows of strips round the hips, the lower longer, cut apart by dark slits.
  k.frustum([0, 0, 0], 18.6, 20.6, 5.35, 4.65, LINEN, { sz: 0.82, seg: 12, open: true, hull: 0.55 });
  k.frustum([0, 0, 0], 20.4, 22.4, 4.85, 4.35, LINEN, { sz: 0.8, seg: 12, open: true, hull: 0.55 });
  const low = torsoFront(0.62, 1.2), high = torsoFront(0.42, 1.1);
  const gone = worn(w, 3) ? [-1.2, 1.2] : [];
  for (const x of [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]) {
    if (gone.includes(x)) {
      // A strip torn away: the chiton shows through the gap.
      k.decal([x - 0.5, 20.3, x + 0.5, 20.3, x + 0.55, 18.7, x - 0.55, 18.7], c.main, low);
      continue;
    }
    k.line([x - 0.6, 20.3, x * 1.04 - 0.6, 18.8], 0.16, LINEN_DARK, low);
  }
  for (const x of [-3.0, -1.8, -0.6, 0.6, 1.8, 3.0]) k.line([x - 0.6, 22.2, x * 1.03 - 0.6, 20.6], 0.16, LINEN_DARK, high);
  k.line([-4.0, 18.95, 4.0, 18.95], 0.4, main, torsoFront(0.66, 1.2));
  // The corselet.
  torso(k, LINEN, { grow: 1.05, gloss: 0 });
  const f = torsoFront(0.22, 1.05);
  // The waist band in the owner's colour, gold edged.
  k.frustum([0, 0, 0], 22.3, 23.7, 4.25, 4.18, main, { sz: 0.79, seg: 10, open: true, hull: 0.5 });
  k.line([-3.7, 23.85, 3.7, 23.85], 0.18, GT.GOLD_EDGE, f);
  k.line([-3.7, 22.15, 3.7, 22.15], 0.18, GT.GOLD_EDGE, f);
  // The shoulder flaps: over the shoulders (a yoke), their ends tied down on the chest, edged in the owner's colour.
  k.frustum([0, 0, 0.1], 29.6, 31.9, 5.0, 3.0, LINEN, { sz: 0.85, seg: 10, hull: 0.6 });
  for (const sd of [-1, 1]) {
    // Each flap narrows from the shoulder to a rounded end low on the chest, a stripe of the owner's colour across it.
    const flap = [sd * 1.5, 31.0, sd * 3.9, 31.0, sd * 3.5, 28.0, sd * 3.0, 27.4, sd * 2.2, 27.4, sd * 1.7, 28.0];
    k.decal(flap, mix(LINEN, '#000000', 0.06), f);
    k.line([sd * 1.5, 31.0, sd * 1.7, 28.0, sd * 2.2, 27.4, sd * 3.0, 27.4, sd * 3.5, 28.0, sd * 3.9, 31.0], 0.16, LINEN_DARK, f);
    k.line([sd * 1.65, 28.9, sd * 3.65, 28.9], 0.45, main, f);
    // The tie: a cord from the flap's end to a ring on the chest.
    k.decal(ell(sd * 2.6, 26.2, 0.36, 0.36, 6), GT.GOLD_EDGE, f);
    k.line([sd * 2.6, 27.4, sd * 2.6, 26.5], 0.16, GT.LEATHER_DARK, f);
  }
  // Wear on the linen.
  if (worn(w, 1)) dirt(k, f, 1.8, 25.0, 3.0, LINEN);
  if (worn(w, 2)) scratches(k, f, [[-2.6, 26.0, -1.0, 24.6]], LINEN_DARK, 0.26);
  if (worn(w, 3)) { const [lip, gap] = tearPolys(1.6, 25.6, 2.6, 2.4); k.decal(lip, LINEN_DARK, f); k.decal(gap, c.dark, f); }
  if (w.blood >= 1) smear(k, f, -1.8, 27.2, 0.15, -1, 3.6, 1.3);
  if (w.blood >= 2) smear(k, f, 1.0, 25.0, -0.2, -1, 3.4, 1.2);
}

/**
 * The chlamys: a short cloak pinned at the right shoulder, over the shoulders and flying back from them, its face to
 * the sky, a band of the trim along its hem; battered, the hem ragged; broken, torn shorter.
 */
export function chlamys(k: Kit, c: Look, w: Wear): void {
  k.frustum([0, 0, -0.2], 30.0, 32.0, 4.85, 3.3, c.main, { sz: 0.86, seg: 10, arc: [Math.PI / 2 - 0.3, Math.PI + 0.6], hull: 0.6 });
  const at: V3 = [0.2, 30.8, -4.2], yaw = 0.62;
  const upper: V3 = [0.95, yaw, 0.12], lower: V3 = [1.45, yaw, 0.2];
  k.slab([-4.0, 0, 4.0, 0, 4.9, -4.2, -4.9, -4.2], 0.6, c.main, at, upper, { hull: 0.7 });
  const b = new Vector3(0, -4.0, 0).applyEuler(new Euler(upper[0], upper[1], upper[2], 'YXZ'));
  const at2: V3 = [at[0] + b.x, at[1] + b.y, at[2] + b.z];
  const hem = worn(w, 4) ? [6.0, -5.2, 3.6, -3.4, 1.4, -5.6, -1.2, -3.2, -3.4, -5.4, -6.0, -3.8]
    : worn(w, 3) ? [6.6, -6.8, 3.8, -5.4, 1.2, -7.0, -1.6, -5.6, -4.2, -7.2, -6.6, -6.0]
    : [6.8, -7.4, 0, -6.6, -6.8, -7.6];
  k.slab([-5.0, 0.3, 5.0, 0.3, 6.4, -3.4, ...hem, -6.4, -3.2], 0.6, c.main, at2, lower, { hull: 0.7 });
  k.frame(at2, lower, () => {
    const face: Surface = (x, y) => ({ p: [x, y, -0.32], n: [0, 0, -1] });
    const fold = mix(c.main, '#000000', 0.3);
    const end = worn(w, 4) ? -3.6 : worn(w, 3) ? -5.2 : -6.0;
    k.line([-2.0, 0, -3.4, end], 0.45, fold, face);
    k.line([2.2, 0, 3.6, end], 0.4, fold, face);
    k.line([0.2, -0.6, 0.3, end + 0.4], 0.32, mix(c.main, '#FFFFFF', 0.18), face);
    if (!worn(w, 3)) k.line([-6.4, -6.9, 0, -6.1, 6.4, -6.9], 0.55, c.accent, face);
    if (worn(w, 1)) dirt(k, face, -1.0, -4.6, 3.6, c.main);
    if (w.blood >= 2) smear(k, face, 2.0, -0.8, 0.1, -1, 2.8, 1.0);
  });
  // The brooch at the right shoulder.
  k.ball([3.5, 30.8, 2.3], 0.6, GT.GOLD_EDGE, { detail: 0, hull: 0.5, gloss: 0.6 });
}

/** The legs: bare thighs and knees, laced embades to the calf, the feet hanging free (no stirrups). */
export function greekLegs(k: Kit, w: Wear): void {
  for (const s of [1, -1]) {
    const hip: V3 = [-0.3, 20.8, s * 2.3], knee: V3 = [3.4, 16.9, s * 5.5], ankle: V3 = [2.3, 11.8, s * 5.9];
    const d = new Vector3(...ankle).sub(new Vector3(...knee));
    const calf = new Vector3(...knee).addScaledVector(d, 0.42);
    const cf: V3 = [calf.x, calf.y, calf.z];
    if (s < 0) {
      k.rod(hip, knee, 1.9, GT.SKIN, { r1: 1.55, seg: 6, caps: false });
      k.rod(knee, cf, 1.5, GT.SKIN_SHADE, { r1: 1.45, seg: 6, caps: false });
      k.rod(cf, ankle, 1.45, EMBAS, { r1: 1.2, seg: 6, caps: false });
      continue;
    }
    k.rod(hip, knee, 2.0, GT.SKIN, { r1: 1.6, seg: 7, caps: false });
    k.ball(knee, 1.6, GT.SKIN, { detail: 0 });
    k.rod(knee, cf, 1.55, GT.SKIN, { r1: 1.5, seg: 7, caps: false });
    // The boot from the calf down, its lining turned down over the top.
    k.rod(cf, ankle, 1.5, EMBAS, { r1: 1.3, seg: 7, caps: false });
    const cuff = new Vector3(...knee).addScaledVector(d, 0.36);
    k.rod([cuff.x, cuff.y, cuff.z], [calf.x + d.x * 0.12, calf.y + d.y * 0.12, calf.z + d.z * 0.12], 1.78, EMBAS_LINING, { r1: 1.62, seg: 7, hull: 0.5 });
    // The foot hanging, the toe pointing down a little and forward along the horse; the toes bare at the front.
    k.box([ankle[0] + 0.9, ankle[1] - 1.05, ankle[2]], [3.8, 1.8, 2.2], EMBAS, { rot: [0, 0, -0.32] });
    k.ball([ankle[0] + 2.75, ankle[1] - 2.05, ankle[2]], 1, GT.SKIN_SHADE, { detail: 0, s: [0.75, 0.6, 1.0], hull: 0.4 });
    // The lacing down the front of the boot.
    const shin: Surface = (x, y) => ({ p: [x, y, ankle[2] + 1.42], n: [0, 0, 1] });
    const top = calf.y - 0.5;
    for (let i = 0; i < 3; i++) {
      const y = top - i * 1.25, x = ankle[0] + 0.3 + (calf.x - ankle[0]) * ((y - ankle[1]) / (calf.y - ankle[1]));
      k.line([x - 0.6, y, x + 0.6, y - 0.9], 0.16, EMBAS_LINING, shin);
      k.line([x + 0.6, y, x - 0.6, y - 0.9], 0.16, EMBAS_LINING, shin);
    }
    if (worn(w, 1)) k.decal([0.8, 10.0, 3.8, 10.4, 3.6, 12.0, 1.2, 12.4], mix(EMBAS, '#3D3A34', 0.55), (x, y) => ({ p: [x, y, ankle[2] + 1.45], n: [0, 0, 1] }));
    if (w.blood >= 1) smear(k, (x, y) => ({ p: [x, y, s * 2.3 + 1.95], n: [0, 0, 1] }), 1.2, 19.4, 0.3, -1, 2.0, 0.8);
  }
}

/** The roan's white hairs: pale flecks scattered over the near flank and quarters (the head and legs stay solid). */
function roanFlecks(k: Kit): void {
  const fl = flank(0.07), pale = mix(ROAN_G.coat, '#FFFFFF', 0.3);
  for (let i = 0; i < 22; i++) {
    const x = -12.6 + ((i * 7.3) % 18.4), y = 11.6 + ((i * 3.7) % 7.2);
    k.decal(ell(x, y, 0.42, 0.26, 5, (i % 3) * 0.5), pale, fl);
  }
}

/** The kopis hung from the saddle on the near side: a scabbard widening toward its tip, the hilt hooked like a bird's head. */
function kopis(k: Kit): void {
  k.rod([-0.6, 19.2, 5.2], [-1.8, 16.2, 5.6], 0.5, GT.LEATHER_DARK, { r1: 0.62, seg: 5, caps: false });
  k.rod([-1.8, 16.2, 5.6], [-2.7, 13.4, 5.7], 0.62, GT.LEATHER_DARK, { r1: 0.78, seg: 5 });
  k.rod([-2.7, 13.4, 5.7], [-2.9, 12.6, 5.7], 0.6, BOEOTIAN_DARK, { r1: 0.25, seg: 5, hull: 0.4, gloss: 0.5 });
  k.rod([-0.5, 19.3, 5.2], [0.3, 21.0, 5.1], 0.4, GT.LEATHER, { seg: 4 });
  k.rod([0.3, 21.0, 5.1], [1.2, 20.8, 5.1], 0.36, GT.LEATHER, { r1: 0.2, seg: 4 });
  k.rod([-1.2, 19.2, 5.25], [0.4, 19.6, 5.25], 0.28, BOEOTIAN, { seg: 4, gloss: 0.5 });
}

export function grittyGreekHorseman(k: Kit, { look: c, wear: w }: RiderOpts): Shadow {
  turned(k, MOUNT_YAW, () => {
    grittyHorse(k, ROAN_G, { cloth: c.dark, trim: c.accent, metal: BOEOTIAN }, w);
    roanFlecks(k);
    greekLegs(k, w);
    kopis(k);
  });
  turned(k, RIDER_YAW, () => {
    k.pivot(RIDER, SEAT, () => {
      chlamys(k, c, w);
      linenCorselet(k, c, w);
      neck(k);
      // Bare arms under short chiton sleeves: the left hand holds the reins over the pommel.
      for (const sd of [-1, 1]) k.ball([sd * 4.6, 30.0, 0.1], 1, c.main, { s: [2.15, 1.9, 2.1], detail: 0 });
      riderArm(k, [-4.4, 30.2, 0.1], [-5.6, 26.0, 1.6], [-2.6, 23.6, 4.0], { sleeve: GT.SKIN, cuff: GT.LEATHER_DARK });
      fist(k, [-1.6, 23.2, 4.6], [1, 0, 0], [-0.2, 0.3, 1], 0.9);
      k.rod([-1.0, 23.0, 4.6], [1.7, 21.4, 2.8], 0.26, GT.LEATHER_DARK, { seg: 4, hull: 0 });
      // The right arm and the javelins, held high and pointing forward; the hand goes with them.
      riderArm(k, [4.4, 30.2, 0.1], [6.8, 26.4, 1.6], [5.6, 24.6, 3.6], { sleeve: GT.SKIN, cuff: GT.LEATHER_DARK });
      const butt: V3 = [2, H(-8), 4.4], top: V3 = [12.4, H(-31.6), 4.4], grip: V3 = [5, H(-14.8), 4.4];
      k.pivot(WEAPON, grip, () => {
        const ax = new Vector3(...top).sub(new Vector3(...butt)).normalize();
        // The pair: the second just behind the first, its head a little ahead and apart (thrown once broken).
        if (!worn(w, 4)) spear(k, [butt[0] + 1.2, butt[1] - 0.6, 3.2], [top[0] - 1.4, top[1] + 1.6, 3.2], 3.8, {}, 0.5, SHAFT);
        spear(k, butt, top, 4.0, { nick: worn(w, 2), snap: worn(w, 4) ? 0.6 : undefined, blood: w.blood }, 0.6, SHAFT);
        // A bronze butt spike.
        const spike = new Vector3(...butt).addScaledVector(ax, -1.6);
        k.rod(butt, [spike.x, spike.y, spike.z], 0.62, BOEOTIAN, { r1: 0.08, seg: 5, gloss: 0.5 });
        fist(k, grip, [ax.x, ax.y, ax.z], [0.9, -0.3, 0.2], 1.0);
        // The throwing thong, a loop of the trim round the shaft by the hand.
        const t0 = new Vector3(...grip).addScaledVector(ax, 1.6), t1 = new Vector3(...grip).addScaledVector(ax, 2.3);
        k.rod([t0.x, t0.y, t0.z], [t1.x, t1.y, t1.z], 0.72, c.accent, { seg: 6, hull: 0, caps: false });
      }, { axis: TIP_RIGHT, fwd: [1, 0, 0] });
      // The bearded face; the helmet over it, or, lost (broken, and since), the bare curls.
      bareFace(k, HEAD_C, w, { r: HEAD_R, beard: GT.BEARD });
      if (helmBroken(w)) curls(k);
      else boeotianHelm(k, w);
    }, { axis: HUNCH });
  });
  hoofBlood(k, w);
  return WIDE;
}
