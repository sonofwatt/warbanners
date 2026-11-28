// The Mongols' own look for two shared foot units, the Warrior and the Spearman, in Gritty only (grittyMongols.ts
// picks them when the Mongols own the unit). Each stands on the shared foot frame (grittyFoot.ts): the same moving
// pieces at the same pivots as the shared figure, so strike, block, crouch, idle, facing and gait drive it unchanged.
// The steppe face is grittyRider.ts's steppeFace, called on the foot frame's own head.
//
// - Warrior: a herdsman called up. A padded deel in the owner's colour, quilted in rows, its flap crossing to the
//   right armpit in dark trim, an ochre sash knotted at the left hip; felt boots with upturned toes; a felt cap with a
//   fur brim and fur ear flaps and a knot in the owner's colour on top; a hand axe; a small round shield of rawhide
//   on a wicker hoop, a ring painted in the owner's colour.
// - Spearman: the steady line. Hide lamellar laced in the owner's colour over a deel, lamellar tassets and shoulder
//   guards, a riveted conical iron helm with a small spike and a leather neck guard in flaps, a thin beard; the long
//   spear upright with a hook under its head and a black horsetail tuft; a tall wicker shield with a round top, bound
//   in three bands of the owner's colour.
//
// Neither wears the Mongol Knight's brass, mail, studs or steel mirror, nor the riders' tall caps.
//
// Wear (grittyToon.ts): scuffs and dirt (1), dents and a nicked edge (2), a tear, a crack, a chipped shield, the
// tuft or brim shorn (3); broken, the Warrior's cap is gone for good (the shaved crown and forelock show) and the
// Spearman's helm loses a plate and the near flap of its neck guard, half the shield is gone with its paint clipped,
// the axe or spear is snapped. Blood and the healed scar come from the shared bare face.
import { flat, H, Kit, mix } from './kit';
import type { Surface, V3 } from './kit';
import {
  ANKLE, BLOOD, BLOOD_LIGHT, crack, dent, dirt, discPoly, discWear, drip, ell, FEET, heavy, helmBroken, LEGS, SCRATCH,
  scratches, smear, smearPoly, spear, splitPoly, tearPolys, worn,
} from './parts';
import type { Cut, Look, Wear } from './parts';
import {
  band, belt, BODY, bodyBlood, bodyFront, browBand, FACE, fist, GF, grow, limb, NARROW, radiusAt, segHelm, SHIELD,
  shellBody, shieldAt, skirt, stand, SZ, TIP_FORWARD, unit, WEAPON,
} from './grittyFoot';
import type { FootOpts, Profile, Shadow } from './grittyFoot';
import { steppeFace, STEPPE_SKIN } from './grittyRider';
import { FUR_G, FELT_BOOT, IRON_M, IRON_M_DARK, lamellae, TAIL_HAIR, WICKER, WICKER_DARK } from './grittyRiders';
import { GT, onPlane, plate, tornEdge, vivid } from './grittyToon';

const { LEATHER, LEATHER_DARK } = GT;

/** The Mongol foot soldiers' own colours. */
export const MF = {
  /** Undyed felt: the herdsman's cap and boots. */
  FELT: '#B5A383', FELT_DARK: '#857456', FELT_BOOT_W: '#8F7B5C',
  /** The deel's dark trim, the wadding inside a padded deel, the sash's ochre. */
  TRIM: '#2B2520', WADDING: '#D9CDB4', SASH: '#B57B33',
  /** Rawhide on a shield, lacquered hide lamellae, the spear's shaft. */
  RAWHIDE: '#B39770', RAWHIDE_DARK: '#7E6646', LAM: '#80603F', LAM_DARK: '#4A3422', SHAFT: '#6E4C30',
} as const;

/** The head: the shared frame's face centre and the bareFace radius, for steppeFace. */
const HEAD_R = 3.9;

// ---- the shared steppe pieces ----

/** The neck in steppe skin. */
const steppeNeck = (k: Kit): void => k.rod([0, 26.0, -0.2], [0, 31.5, 0.4], 1.9, STEPPE_SKIN, { seg: 7 });

/**
 * The legs (the shins turn forward about the ankles in a crouch) and felt boots with upturned toes and a stitched trim
 * (which stay on the ground), as grittyFoot's legs.
 */
export function steppeLegs(k: Kit, w: Wear, o: { shin: string; boot: string; trim: string; tall: number }): void {
  k.pivot(LEGS, ANKLE, () => {
    for (const s of [-1, 1]) {
      k.frustum([s * 2.8, 0, 0.2], 2.4, 7.0, 1.55, 1.75, o.shin, { seg: 8, sz: 1 });
      k.ball([s * 2.8, 7.4, 0.4], 1.6, o.shin, { detail: 0 });
    }
    if (worn(w, 1)) for (const s of [-1, 1]) k.decal(ell(s * 2.8, o.tall + 0.4, 0.8, 0.5, 6), mix(o.shin, '#3D3A34', 0.5), flat(2.2));
    if (heavy(w)) drip(k, flat(2.1), -2.4, 7.0, 1.6, 0.8);
  }, { axis: [1, 0, 0] });
  k.pivot(FEET, [0, 0, 0], () => {
    for (const s of [-1, 1]) {
      const x = s * 3.0;
      k.box([x, 0.75, 1.1], [3.2, 1.5, 4.6], o.boot);
      k.box([x, 0.14, 1.2], [3.4, 0.28, 5.0], mix(o.boot, '#000000', 0.4), { hull: 0 });
      // The toe turned up in a point.
      k.rod([x, 1.05, 2.6], [x, 1.5, 4.4], 0.95, o.boot, { r1: 0.72, seg: 5 });
      k.rod([x, 1.5, 4.4], [x, 2.9, 5.3], 0.72, o.boot, { r1: 0.22, seg: 5 });
      k.frustum([x, 0, 0.4], 1.0, o.tall, 1.85, 1.98, o.boot, { seg: 8, sz: 1 });
      k.frustum([x, 0, 0.4], o.tall - 1.0, o.tall - 0.35, 2.02, 2.06, o.trim, { seg: 8, sz: 1, open: true, hull: 0 });
      // A stitched stripe up the front of the boot.
      k.line([x, 1.5, x, o.tall - 1.1], 0.4, o.trim, (xx, y) => ({ p: [xx, y, 0.4 + 1.85 + ((y - 1.0) / (o.tall - 1.0)) * 0.13 + 0.05], n: [0, 0, 1] }));
    }
    if (worn(w, 1)) for (const s of [-1, 1]) k.decal(ell(s * 3.0, 1.3, 1.2, 0.55, 6), mix(o.boot, '#3D3A34', 0.55), flat(3.45));
  });
}

/**
 * The deel: the long steppe coat in `coat`, its right flap crossing from the left of the neck to under the right arm
 * and down to the sash, edged in `trim`, a standing collar, two knotted buttons, the skirt to the boots with the
 * flap's edge down its front. Returns the body's front (for marks) and the skirt's.
 */
function deelCoat(k: Kit, c: Look, w: Wear, o: { coat: string; trim: string; y0: number; tear?: boolean; under?: boolean }): { front: Surface; skirtS: Surface } {
  const skirtS = skirt(k, w, { colour: o.coat, hem: o.trim, pleats: false, y0: o.y0, r0: 7.1, r1: 5.9, tear: o.tear });
  k.line([3.1, o.y0 + 0.9, 3.4, 12.9], 0.7, o.trim, skirtS);
  const front = bodyFront(BODY, 0.16);
  // Under armour only the skirt, the sleeves and the collar show.
  if (o.under) { k.frustum([0, 0, -0.1], 25.3, 27.4, 5.0, 2.7, o.trim, { sz: 0.82, seg: 10 }); return { front, skirtS }; }
  shellBody(k, BODY, o.coat);
  k.line([-1.9, 26.2, 0.6, 25.0, 3.0, 23.2, 4.5, 20.8, 4.9, 14.6], 1.2, o.trim, front);
  k.frustum([0, 0, -0.1], 25.3, 27.4, 5.0, 2.7, o.trim, { sz: 0.82, seg: 10 });
  for (const [x, y] of [[1.9, 24.3], [4.0, 21.9]] as const) k.decal(ell(x, y, 0.42, 0.42, 5), c.accent, bodyFront(BODY, 0.3));
  return { front, skirtS };
}

/** A sash round the waist, knotted at the left hip with its ends hanging. */
function sash(k: Kit, colour: string, p: Profile = BODY, y = 13.7): void {
  band(k, p, y, 2.5, colour, 0.35);
  const x = -4.5, r = radiusAt(p, y) + 0.4, z = SZ * Math.sqrt(Math.max(0, r * r - x * x)) + 0.4;
  k.ball([x, y - 0.2, z], 1, colour, { detail: 0, s: [1.1, 0.9, 0.8] });
  k.slab([0, 0, 1.1, 0, 1.5, -4.4, 0.7, -3.9, -0.1, -4.8], 0.5, colour, [x - 0.3, y - 0.6, z - 0.2], [0, -0.75, 0.12], { hull: 0.5 });
  k.slab([0, 0, 0.9, 0, 0.8, -3.2, 0.2, -2.9, -0.4, -3.4], 0.5, mix(colour, '#000000', 0.2), [x + 0.5, y - 0.6, z + 0.1], [0, -0.75, -0.18], { hull: 0.5 });
}

// ==== the Warrior ====

/** The herdsman's cap: a faceted felt crown, a fur brim and fur ear flaps, a knot of the owner's colour on top. */
export function herdsmanCap(k: Kit, c: Look, w: Wear): void {
  const cz = FACE[2] - 0.5, by = 36.5, crownY = by + 0.8, R = 4.5, SY = 1.18;
  k.dome([FACE[0], crownY, cz], R, MF.FELT, { to: Math.PI / 2, seg: 8, s: [1, SY, 1], gloss: 0.1 });
  const top = crownY + R * SY;
  k.frustum([FACE[0], 0, cz], top - 0.9, top + 0.7, 1.3, 0.4, MF.FELT_DARK, { seg: 6 });
  k.ball([FACE[0], top + 1.0, cz], 0.8, vivid(c.main), { detail: 0, gloss: 0.3 });
  // The crown's seams, from the brim to the top.
  const cs: Surface = (x, y) => {
    const r = R + 0.05, dx = x - FACE[0], dy = (y - crownY) / SY;
    const dz = Math.sqrt(Math.max(0.3, r * r - dx * dx - dy * dy));
    return { p: [x, y, cz + dz], n: [dx / r, dy / r, dz / r] };
  };
  for (const x of [-2.6, 0, 2.6]) k.line([x, crownY + 0.9, x * 0.55, crownY + 3.4, x * 0.15, top - 0.4], 0.24, MF.FELT_DARK, cs);
  // The fur brim, torn open at the near side once battered.
  const torn = worn(w, 3);
  k.frustum([FACE[0], 0, cz], by, by + 2.0, 4.95, 5.25, FUR_G, { seg: 12, arc: torn ? [-2.5, Math.PI * 2 - 0.9] : undefined, open: false });
  const fs: Surface = (x, y) => {
    const t = (y - by) / 2.0, r = 4.95 + 0.3 * Math.min(1, Math.max(0, t)) + 0.08;
    const dx = Math.max(-r * 0.95, Math.min(r * 0.95, x - FACE[0]));
    const z = Math.sqrt(r * r - dx * dx);
    return { p: [x, y, cz + z], n: [dx / r, 0.2, z / r] };
  };
  for (let i = 0; i < 7; i++) {
    const x = FACE[0] - 3.3 + i * 1.1;
    k.line([x, by + 0.2, x + 0.35, by + 1.8], 0.32, i % 2 ? '#8E6A48' : '#4A3220', fs);
  }
  // The ear flaps, fur, hanging over the ears; battered, the near one ragged and short.
  for (const sd of [-1, 1]) {
    const short = torn && sd < 0;
    const len = short ? 2.6 : 4.4;
    const poly = short ? [-1.5, 0, 1.6, 0, 1.5, -1.6, 0.6, -2.6, -0.2, -1.9, -1.0, -2.5, -1.6, -1.4] : [-1.5, 0, 1.6, 0, 1.5, -2.8, 0.7, -len, -0.6, -len, -1.5, -2.8];
    k.slab(poly, 0.85, FUR_G, [FACE[0] + sd * 4.7, by + 0.6, cz + 0.6], [0, -Math.PI / 2, sd * 0.1], { hull: 0.7 });
  }
  if (worn(w, 1)) dirt(k, cs, FACE[0] + 1.4, crownY + 2.0, 2.0, MF.FELT);
  if (worn(w, 2)) dent(k, cs, FACE[0] - 1.6, crownY + 2.6, 0.7, MF.FELT);
}

/** A hand axe: a wooden haft, a bearded iron head edged bright; nicked, bloodied, snapped at the haft. */
export function handAxe(k: Kit, grip: V3, dir: V3, w: Wear): void {
  const ang = Math.atan2(dir[1], dir[0]) - Math.PI / 2, L = 10.4, snapped = worn(w, 4);
  k.frame(grip, [0, 0, ang], () => {
    const end = snapped ? L * 0.48 : L + 0.7;
    k.rod([0, -2.5, 0], [0, end, 0], 0.55, GF.WOOD, { seg: 6 });
    k.ball([0, -2.7, 0], 0.72, GF.WOOD_DARK, { detail: 0 });
    k.rod([0, -2.3, 0], [0, -1.5, 0], 0.66, LEATHER_DARK, { seg: 6, hull: 0 });
    if (snapped) {
      for (const [o, l] of [[-0.3, 1.6], [0.25, 1.0], [0.0, 2.1]] as const) k.rod([o, end - 0.2, 0], [o * 1.6, end + l, 0], 0.26, GF.WOOD, { r1: 0.05, seg: 4, hull: 0.6 });
      return;
    }
    // The head: an eye round the haft, the blade sweeping out and down into a beard, a short poll behind.
    const edge: number[] = worn(w, 2)
      ? [4.5, L + 0.3, 4.5, L - 0.3, 3.7, L - 0.8, 4.0, L - 1.3, 4.4, L - 1.6]
      : [4.5, L + 0.3, 4.5, L - 1.6];
    k.slab([0.7, L + 0.3, 2.4, L + 1.1, 3.9, L + 2.0, ...edge, 3.9, L - 3.2, 2.6, L - 4.3, 1.8, L - 2.9, 0.7, L - 2.1, -0.7, L - 2.1, -1.5, L - 1.7, -1.5, L - 0.5, -0.7, L + 0.3],
      0.7, GF.IRON_DARK, [0, 0, 0], [0, 0, 0], { gloss: 0.45 });
    const s = flat(0.36);
    k.line([3.9, L + 1.6, 4.2, L + 0.2, 4.15, L - 1.6, 3.6, L - 3.0, 2.6, L - 3.9], 0.45, GF.BLADE_LIT, s);
    k.rod([0, L - 2.3, 0], [0, L + 0.5, 0], 0.9, GF.IRON, { seg: 6, gloss: 0.5 });
    if (worn(w, 1)) k.line([1.4, L - 0.6, 2.8, L - 1.2], 0.2, SCRATCH, flat(0.37));
    if (w.blood >= 1) k.decal(smearPoly(3.3, L - 0.4, -0.2, -1, 2.6, 1.1), BLOOD, flat(0.38));
    if (w.blood >= 2) {
      k.decal(smearPoly(2.4, L - 1.8, 0.3, -1, 2.2, 1.0), BLOOD_LIGHT, flat(0.39));
      k.ball([3.6, L - 3.4, 0.2], 0.42, BLOOD, { detail: 0, hull: 0 });
      k.rod([0, L - 2.4, 0], [0, L - 4.6, 0], 0.62, BLOOD, { seg: 5, hull: 0, r1: 0.58 });
    }
  });
}

/**
 * A small round shield of rawhide stretched over a wicker hoop: the hide laced round the rim, a ring painted in the
 * owner's colour, a knot of leather at the centre. Battered, a bite out of the rim; broken, about half of it gone,
 * the hide torn and the hoop's withies sticking out of the break, the ring clipped with it.
 */
export function hideShield(k: Kit, c: Look, w: Wear, r: number): void {
  const cuts: Cut[] = [];
  if (worn(w, 3) && !worn(w, 4)) cuts.push({ from: 285, to: 318, inner: r * 0.66, jag: 0.4 });
  if (worn(w, 4)) cuts.push({ from: 300, to: 322, inner: r * 0.8, jag: 0.3 });
  const x0 = -r * 0.1;
  const split = (p: number[], inset = 0): number[] => (worn(w, 4) ? splitPoly(p, x0 + inset) : p);
  k.slab(split(discPoly(r, cuts, 0, 14)), 1.2, WICKER_DARK, [0, 0, 0], [0, 0, 0], { gloss: 0.1 });
  k.slab(split(discPoly(r - 0.55, cuts, 0.55, 14), 0.4), 0.9, MF.RAWHIDE, [0, 0, 0.3], [0, 0, 0], { hull: 0, gloss: 0.15 });
  k.slab(split(discPoly(r * 0.7, cuts.filter((ct) => ct.inner < r * 0.7), 0, 12), 0.5), 0.9, vivid(c.main), [0, 0, 0.42], [0, 0, 0], { hull: 0 });
  k.slab(split(discPoly(r * 0.46, [], 0, 10), 0.6), 0.9, MF.RAWHIDE, [0, 0, 0.54], [0, 0, 0], { hull: 0 });
  const s = flat(1.0);
  // Mottling in the hide, the lacing over the rim, the knot at the centre.
  for (const [x, y, rx, ry] of [[1.6, 1.0, 0.9, 0.6], [-0.8, -1.6, 0.7, 0.5]] as const) {
    if (worn(w, 4) && x < x0 + 1.0) continue;
    k.decal(ell(x, y, rx, ry, 6), MF.RAWHIDE_DARK, s);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a);
    if (worn(w, 4) && ca * r < x0 + 0.8) continue;
    const d = ((-a * 180) / Math.PI + 720) % 360;
    if (cuts.some((ct) => d >= ct.from - 4 && d <= ct.to + 4)) continue;
    k.line([ca * (r - 1.3), sa * (r - 1.3), ca * (r + 0.1), sa * (r + 0.1)], 0.3, LEATHER_DARK, flat(0.78));
  }
  k.ball([0, 0, 1.05], 1, LEATHER_DARK, { detail: 0, s: [1.0, 1.0, 0.55] });
  for (const [dx, dy] of [[1, 0.4], [-1, 0.4]] as const) k.line([0, 0, dx * 2.0, dy - 1.4], 0.32, LEATHER_DARK, s);
  if (worn(w, 4)) {
    // The torn hide along the break, and the hoop's withies sticking out of it.
    const yb = r * 0.95;
    k.line([x0 + 0.3, yb, x0 + 0.9, yb * 0.5, x0 + 0.2, 0, x0 + 0.8, -yb * 0.5, x0 + 0.3, -yb], 0.38, GT.TORN, flat(1.02));
    k.rod([x0 + 0.4, 2.6, 0.1], [x0 - 1.3, 3.4, 0.2], 0.28, WICKER, { r1: 0.1, seg: 4, hull: 0.6 });
    k.rod([x0 + 0.4, -2.2, 0.1], [x0 - 1.0, -2.9, 0.2], 0.26, WICKER, { r1: 0.1, seg: 4, hull: 0.6 });
  }
  discWear(k, s, r, MF.RAWHIDE, w);
}

/** The Warrior: a herdsman called up, in his padded deel, with a hand axe and a little hide shield. */
export function mongolWarrior(k: Kit, { look: c, wear: w }: FootOpts): Shadow {
  stand(k, () => {
    steppeLegs(k, w, { shin: MF.TRIM, boot: MF.FELT_BOOT_W, trim: MF.TRIM, tall: 6.2 });
    const { front } = deelCoat(k, c, w, { coat: c.main, trim: MF.TRIM, y0: 6.6 });
    // Quilted in rows, the padding showing through a slash and a tear.
    const quilt = mix(c.main, '#000000', 0.28);
    for (const y of [15.8, 18.2, 20.6, 23.0]) k.line([-5.5, y + 0.3, -2.8, y, 0, y - 0.1, 2.8, y, 5.5, y + 0.3], 0.2, quilt, front);
    sash(k, MF.SASH);
    // A knife and a flint pouch at the hip.
    k.box([4.6, 11.4, 3.4], [2.0, 2.4, 1.1], LEATHER, { rot: [0, 0.55, 0] });
    if (worn(w, 1)) dirt(k, front, -3.2, 16.4, 2.6, c.main);
    if (worn(w, 2)) { k.line([-4.6, 20.6, -2.8, 19.4], 0.55, mix(c.main, '#000000', 0.5), front); k.line([-4.4, 20.4, -3.0, 19.5], 0.22, MF.WADDING, front); }
    if (worn(w, 3)) { const [lip, gap] = tearPolys(2.2, 18.6, 2.4, 3.0); k.decal(lip, mix(c.main, '#000000', 0.5), front); k.decal(gap, MF.WADDING, front); }
    steppeNeck(k);
    // The axe arm in the deel's sleeve, its cuff dark; the axe goes with the hand when it strikes.
    limb(k, [5.8, 24.6, 0], [8.9, 20.6, 0.8], [8.4, 17.9, 2.8], { upper: c.main, lower: c.main, bracer: MF.TRIM });
    const grip: V3 = [8.2, H(-9.5), 3.4];
    const dir = unit(grip, [13.5, H(-19), 3.4]);
    k.pivot(WEAPON, grip, () => {
      handAxe(k, grip, dir, w);
      fist(k, grip, dir, [0.6, 0, -0.8], 1.05, STEPPE_SKIN);
    }, { axis: TIP_FORWARD });
    // The head: the steppe face, braided; the cap gone for good once broken.
    const bare = helmBroken(w);
    steppeFace(k, w, { bare }, FACE, HEAD_R);
    if (!bare) herdsmanCap(k, c, w);
    // The shield arm and the little hide shield, the hand on its grip behind it.
    k.pivot(SHIELD, [-5.4, H(-15.6), 0], () => {
      limb(k, [-5.8, 24.6, 0], [-8.8, 20.6, 1.2], [-7.6, 18.0, 5.0], { upper: c.main, lower: c.main, bracer: MF.TRIM });
      fist(k, [-7.4, 17.6, 5.6], [1, 0, 0], [0, 0, -1], 1.0, STEPPE_SKIN);
      const f = shieldAt(-7.2, -9.2, 5.2, 5.8);
      k.frame(f.at, f.rot, () => hideShield(k, c, w, 5.8));
    }, { axis: TIP_FORWARD });
    bodyBlood(k, front, w, -1.0, 23.4);
  });
  return NARROW;
}

// ==== the Spearman ====

/** The lamellar cuirass, a little outside the deel's body. */
export const LAMELLAR: Profile = grow(BODY, 0.5, 12.2);

/**
 * The conical iron helm of riveted plates with a dark iron brow band, a small spike on top, and a leather neck guard
 * in four flaps round the sides and back. Broken (and since), a plate on the near side torn out and the near flap
 * gone.
 */
export function steppeHelm(k: Kit, w: Wear): void {
  const base: V3 = [FACE[0], 36.4, FACE[2] - 0.45];
  const open = helmBroken(w);
  const h = segHelm(k, {
    base, rings: [[0, 4.6], [1.7, 4.45], [4.0, 3.2], [6.3, 1.4], [7.4, 0]], seg: 8, colour: IRON_M, alt: mix(IRON_M, IRON_M_DARK, 0.35),
    seam: IRON_M_DARK, seamEvery: 2, hole: open ? { from: 6, to: 7, j0: 1, j1: 2 } : undefined,
  });
  browBand(k, base, 4.6, IRON_M_DARK, GF.IRON_LIT);
  k.ball([base[0], base[1] + 7.3, base[2]], 0.7, IRON_M_DARK, { detail: 0, gloss: 0.5 });
  k.rod([base[0], base[1] + 7.4, base[2]], [base[0], base[1] + 9.6, base[2]], 0.42, IRON_M, { r1: 0.08, seg: 5, gloss: 0.55 });
  // The neck guard: four leather flaps, the near one gone once broken.
  const flaps = open ? 3 : 4;
  for (let i = 0; i < flaps; i++) {
    const a0 = Math.PI * (0.42 + i * 0.29);
    k.frustum([base[0], 0, base[2] - 0.2], 30.4, base[1] + 0.2, 5.5, 4.75, i % 2 ? LEATHER : mix(LEATHER, '#000000', 0.12), { seg: 3, arc: [a0, Math.PI * 0.27], hull: 0.6 });
    k.frustum([base[0], 0, base[2] - 0.2], 30.3, 31.1, 5.58, 5.45, LEATHER_DARK, { seg: 3, arc: [a0, Math.PI * 0.27], hull: 0 });
  }
  const front = h.facet(0, 0), near = h.facet(7, 0);
  if (worn(w, 1)) { scratches(k, front, [[-0.9, 38.0, 0.7, 37.6]], SCRATCH, 0.22); scratches(k, near, [[-3.4, 38.0, -2.4, 37.5]], SCRATCH, 0.22); }
  if (worn(w, 2)) dent(k, front, 0.5, 37.8, 0.55, IRON_M);
  if (worn(w, 3)) crack(k, h.facet(1, 0), [1.6, 38.2, 2.0, 37.6, 1.7, 37.1], 0.2);
}

/** The outline of the tall shield (a round top over straight sides, rounded corners below), inset by `inset`. */
function tallOutline(inset: number): number[] {
  const hw = 5.2 - inset, top = 8.8 - inset, bot = -8.4 + inset, ry = 4.6 - inset * 0.5, ys = top - ry, rc = Math.max(0.6, 1.8 - inset);
  const pts: number[] = [];
  for (let i = 0; i <= 2; i++) { const a = -Math.PI / 2 + (i / 2) * (Math.PI / 2); pts.push(hw - rc + Math.cos(a) * rc, bot + rc + Math.sin(a) * rc); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(Math.cos(a) * hw, ys + Math.sin(a) * ry); }
  for (let i = 0; i <= 2; i++) { const a = Math.PI + (i / 2) * (Math.PI / 2); pts.push(-hw + rc + Math.cos(a) * rc, bot + rc + Math.sin(a) * rc); }
  return pts;
}

/** The tall shield's half width at height y, inset by `inset` (for lines across it). */
function tallHalfWidth(y: number, inset: number): number {
  const hw = 5.2 - inset, top = 8.8 - inset, ry = 4.6 - inset * 0.5, ys = top - ry;
  if (y <= ys) return hw;
  const t = (y - ys) / ry;
  return t >= 1 ? 0 : hw * Math.sqrt(1 - t * t);
}

/**
 * The tall shield of woven wicker: a leather-bound rim, upright stakes and the withies woven across them, three bands
 * of the owner's colour bound round it, a small iron boss. Battered, a bite out of the round top; broken, about half of
 * it gone, the stakes splintered out of the break, the bands clipped with it.
 */
export function tallWicker(k: Kit, c: Look, w: Wear): void {
  const x0 = -0.8, broken = worn(w, 4);
  const shape = (inset: number): number[] => {
    let p = tallOutline(inset);
    if (worn(w, 3) && !broken) {
      // A bite out of the round top's outer shoulder: the points there pulled in, jagged.
      const ys = 8.8 - 4.6, out: number[] = [];
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i]!, y = p[i + 1]!, a = Math.atan2(y - ys, x);
        const f = y > ys && a > 0.25 && a < 1.0 ? ((i / 2) % 2 ? 0.7 : 0.6) : 1;
        out.push(x * f, ys + (y - ys) * f);
      }
      p = out;
    }
    return broken ? splitPoly(p, x0 + inset, 0.8) : p;
  };
  k.slab(shape(0), 1.4, LEATHER_DARK, [0, 0, 0], [0, 0, 0], { gloss: 0.25 });
  k.slab(shape(0.6), 1.0, WICKER, [0, 0, 0.45], [0, 0, 0], { hull: 0, gloss: 0.1 });
  const s = flat(0.97);
  const left = broken ? x0 + 0.5 : -Infinity;
  // The upright stakes and the withies woven across them (a lighter line every row).
  for (const x of [-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9]) {
    if (x < left) continue;
    const yt = tallTopAt(x) - 0.7;
    k.line([x, -7.6, x, yt], 0.3, WICKER_DARK, s);
  }
  const weave = mix(WICKER, '#FFFFFF', 0.2);
  for (let y = -6.9; y < 6.6; y += 1.5) {
    const hw = tallHalfWidth(y, 0.9);
    if (hw < 0.6) continue;
    k.line([Math.max(-hw, left), y, hw, y], 0.16, weave, s);
  }
  // The bands of the owner's colour, bound round the shield.
  const dye = vivid(c.main);
  for (const y of [5.0, 0, -5.4]) {
    const hw = tallHalfWidth(y, 0.25);
    const xa = Math.max(-hw, left), xb = y === 0 ? -1.4 : hw;
    k.line([xa, y, xb, y], 1.35, dye, flat(0.99));
    if (y === 0) k.line([1.4, y, hw, y], 1.35, dye, flat(0.99));
  }
  k.ball([0, 0, 1.2], 1, IRON_M, { s: [1.5, 1.5, 0.75], detail: 1, gloss: 0.5 });
  k.ball([0, 0, 1.95], 0.3, GF.IRON_LIT, { detail: 0, hull: 0 });
  if (broken) {
    k.line([x0 + 0.4, 8.6, x0 + 1.0, 4.0, x0 + 0.3, 0.2, x0 + 0.9, -4.2, x0 + 0.3, -8.2], 0.38, GT.TORN, flat(1.02));
    for (const [y, dy] of [[3.4, 0.6], [-2.6, -0.5], [-6.4, 0.3]] as const) k.rod([x0 + 0.3, y, 0.5], [x0 - 1.4, y + dy, 0.7], 0.26, WICKER, { r1: 0.08, seg: 4, hull: 0.6 });
  }
  discWear(k, (x, y) => s(x, y * 1.35), 5.4, WICKER, w);
}

/** The y of the tall shield's top edge above x (its face inset). */
function tallTopAt(x: number): number {
  const hw = 4.6, ry = 4.3, ys = 8.2 - ry;
  const t = Math.min(1, Math.abs(x) / hw);
  return ys + ry * Math.sqrt(1 - t * t);
}

/**
 * The long spear: an iron head with a hook below it and a black horsetail tuft, a socket collar, an iron butt; nicked,
 * bloodied, snapped (and the hook and the tuft gone with the head). Battered, the tuft is shorn short.
 */
export function hookSpear(k: Kit, w: Wear): void {
  const butt: V3 = [10, 0.6, 2.4], top: V3 = [10, H(-29.6), 2.4], T = top[1];
  const snapped = worn(w, 4);
  spear(k, butt, top, (36 - 29.6) / 0.785 + 0.6, { nick: worn(w, 2), snap: snapped ? 0.62 : undefined, blood: w.blood }, 0.8, MF.SHAFT);
  k.ball([10, 1.5, 2.4], 0.95, IRON_M_DARK, { detail: 0, s: [1, 1.4, 1] });
  if (snapped) return;
  k.rod([10, T - 1.4, 2.4], [10, T + 0.1, 2.4], 1.0, IRON_M_DARK, { r1: 0.85, seg: 6, gloss: 0.4 });
  // The hook: out from the socket, then up to a point.
  k.rod([10.6, T - 0.9, 2.4], [12.3, T - 1.5, 2.4], 0.36, IRON_M, { r1: 0.28, seg: 4, gloss: 0.5 });
  k.rod([12.3, T - 1.5, 2.4], [12.8, T + 0.5, 2.4], 0.28, IRON_M, { r1: 0.06, seg: 4, gloss: 0.5 });
  // The horsetail, hanging from a ring below the socket.
  const shorn = worn(w, 3) ? 0.5 : 1;
  k.rod([10, T - 2.7, 2.4], [10, T - 2.0, 2.4], 1.02, LEATHER_DARK, { seg: 6, hull: 0 });
  // A skirt of black horsehair round the shaft, flaring as it falls.
  const fall = 4.6 * shorn;
  k.frustum([10, 0, 2.4], T - 2.4 - fall, T - 2.2, shorn < 1 ? 1.6 : 2.0, 1.0, TAIL_HAIR, { seg: 7, open: true, hull: 0.6 });
  // Locks hanging past the rim, so it ends ragged, not in a cup.
  const R1 = shorn < 1 ? 1.6 : 2.0;
  for (const [ang, len] of [[0.5, 2.6], [1.7, 1.8], [2.9, 2.4], [4.4, 2.0], [5.6, 2.8]] as const) {
    const x = Math.sin(ang), z = Math.cos(ang), y0 = T - 2.4 - fall;
    k.rod([10 + x * R1 * 0.8, y0 + 0.6, 2.4 + z * R1 * 0.8], [10 + x * R1 * 1.05, y0 - len * shorn, 2.4 + z * R1 * 1.05], 0.5, TAIL_HAIR, { r1: 0.12, seg: 4, hull: 0.5 });
  }
}

/** The Spearman: hide lamellar over a deel, a conical helm, the hooked spear and a tall wicker shield. */
export function mongolSpearman(k: Kit, { look: c, wear: w }: FootOpts): Shadow {
  stand(k, () => {
    // The long spear upright beside him; the hand that holds it stays with the arm, so the spear slides through it.
    const grip: V3 = [10, H(-11), 2.4];
    k.pivot(WEAPON, grip, () => hookSpear(k, w), { axis: TIP_FORWARD });
    steppeLegs(k, w, { shin: MF.TRIM, boot: FELT_BOOT, trim: vivid(c.dark), tall: 6.0 });
    deelCoat(k, c, w, { coat: c.main, trim: c.dark, y0: 6.4, tear: false, under: true });
    // The lamellar cuirass: hide plates laced across in the owner's colour, a dark edge round its neck.
    shellBody(k, LAMELLAR, MF.LAM, { gloss: 0.3 });
    const s = bodyFront(LAMELLAR, 0.15);
    const lace = vivid(c.main);
    lamellae(k, s, -5.0, 5.0, [24.2, 22.2, 20.2, 18.2, 16.2, 14.2], lace, 1.7, undefined, MF.LAM_DARK);
    k.frustum([0, 0, -0.1], 25.6, 26.9, 5.4, 4.2, MF.LAM_DARK, { sz: 0.8, seg: 10, open: true, hull: 0.5 });
    // The lamellar tassets over the deel's skirt: two rows of plates, split at the front.
    k.frustum([0, 0, 0], 9.2, 12.8, 7.5, 6.9, MF.LAM, { sz: SZ + 0.04, seg: 14, open: true, gloss: 0.3 });
    const ts: Surface = (x, y) => {
      const r = 6.9 + ((12.8 - y) / 3.6) * 0.6 + 0.12;
      return { p: [x, y, (SZ + 0.04) * Math.sqrt(Math.max(r * r * 0.05, r * r - x * x)) + 0.06], n: [x / 16, 0.15, 1] };
    };
    lamellae(k, ts, -5.6, 5.6, [12.4, 10.8, 9.5], lace, 1.9, (x) => Math.abs(x) < 0.5, MF.LAM_DARK);
    k.line([0, 9.2, 0, 12.6], 0.4, MF.LAM_DARK, ts);
    belt(k, LAMELLAR, 13.1, LEATHER_DARK, IRON_M);
    // Lamellar shoulder guards over the upper arms.
    for (const sd of [1, -1]) {
      const pts: V3[] = [[sd * 4.0, 26.4, 1.6], [sd * 7.0, 25.6, 0.9], [sd * 7.9, 21.9, 1.6], [sd * 5.3, 21.8, 3.1]];
      plate(k, pts, MF.LAM, [sd * 5.6, 23.8, -1.6], { gloss: 0.3, hull: 0.6 });
      const ps = onPlane(pts[0]!, pts[1]!, pts[2]!);
      for (const t of [0.35, 0.7]) {
        const a = [pts[0]![0] + (pts[3]![0] - pts[0]![0]) * t, pts[0]![1] + (pts[3]![1] - pts[0]![1]) * t];
        const b = [pts[1]![0] + (pts[2]![0] - pts[1]![0]) * t, pts[1]![1] + (pts[2]![1] - pts[1]![1]) * t];
        k.line([a[0]!, a[1]!, b[0]!, b[1]!], 0.3, lace, (x, y) => { const q = ps(x, y); return { p: [q.p[0] + q.n[0] * 0.12, q.p[1] + q.n[1] * 0.12, q.p[2] + q.n[2] * 0.12], n: q.n }; });
      }
    }
    if (worn(w, 1)) { dirt(k, s, 3.4, 15.2, 3.0, MF.LAM); scratches(k, s, [[-4.4, 21.6, -2.8, 22.6]], mix(MF.LAM, '#FFFFFF', 0.4), 0.3); }
    if (worn(w, 2)) dent(k, s, 3.0, 20.2, 0.9, MF.LAM);
    if (worn(w, 3)) {
      // A cut through the lacing: two plates hanging loose, the deel showing in the gap.
      const [lip, gap] = tearPolys(-3.0, 18.2, 2.6, 3.0);
      k.decal(lip, MF.LAM_DARK, s);
      k.decal(gap, c.main, s);
      k.box([-1.6, 16.2, s(-1.6, 16.2).p[2] + 0.3], [1.3, 2.0, 0.35], MF.LAM, { rot: [0.2, 0, 0.35] });
    }
    steppeNeck(k);
    // The spear arm in the deel's sleeve, a leather bracer, the hand round the shaft.
    limb(k, [5.8, 24.6, 0], [8.7, 20.8, -0.4], [9.3, 19.4, 1.8], { upper: c.main, lower: c.main, bracer: LEATHER });
    fist(k, grip, [0, 1, 0], [0.9, 0, -0.3], 1.0, STEPPE_SKIN);
    steppeFace(k, w, { beard: true }, FACE, HEAD_R);
    steppeHelm(k, w);
    k.pivot(SHIELD, [-5.4, H(-15.6), 0], () => {
      limb(k, [-5.8, 24.6, 0], [-8.4, 20.6, 1.2], [-6.4, 18.6, 3.4], { upper: c.main, lower: c.main, bracer: LEATHER });
      fist(k, [-6.2, 18.2, 3.9], [1, 0, 0], [0, 0, -1], 1.0, STEPPE_SKIN);
      k.frame([-6, H(-9), 5.4], [-0.36, 0, 0], () => tallWicker(k, c, w));
    }, { axis: TIP_FORWARD });
    bodyBlood(k, s, w);
    if (w.blood >= 1) smear(k, ts, 2.4, 12.0, 0.1, -1, 2.0, 0.9);
  });
  return NARROW;
}
