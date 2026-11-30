// The Mongols' own look for the shared Archer and Horseman, in Gritty only (grittyMongols.ts picks them when the
// Mongols own the unit). Each starts from the shared figure's frame (grittyArcher in grittySpecials.ts, grittyHorseman
// in grittyRiders.ts): the same moving pieces, pivots, axes and parents, so the strike, block, crouch, idle, facing and
// gait code drives it unchanged. Then it is dressed as a Mongol: a steppe face (steppeFace), a deel with a sash, felt
// boots with turned-up toes, and Mongol headgear and gear, in the Mongol figures' vocabulary (grittyRiders.ts).
import { Vector3 } from 'three';
import { H, mix } from './kit';
import type { Kit, Surface, V3 } from './kit';
import { ANKLE, dent, dirt, drip, ell, FEET, groundDrops, heavy, helmBroken, LEGS, scratches, smear, spear, worn } from './parts';
import type { Look, Wear } from './parts';
import { GT, metalEdge, tornEdge, vivid } from './grittyToon';
import { fist as footFist, fletch, frontOf, lathe, limb, skirt } from './grittyBody';
import type { Profile } from './grittyBody';
import { ARROW, BOW, DRAW_BACK, FEATHER, FEATHER_DARK, IRON, SHAFT, tatters, tear, turned as footTurned, WEAPON, WIDE as FOOT_WIDE } from './grittySpecials';
import type { SpecialOpts } from './grittySpecials';
import { deel, FELT_BOOT, hoofBlood, STRING_G, steppeBow, TAIL_HAIR, WIDE as RIDER_WIDE } from './grittyRiders';
import type { RiderOpts } from './grittyRiders';
import { fist, HEAD_C, HEAD_R, HUNCH, MOUNT_YAW, neck, RIDER, RIDER_YAW, riderArm, riderLegs, SEAT, STEPPE_SKIN, steppeFace, TIP_RIGHT, turned, WEAPON as R_WEAPON } from './grittyRider';
import { flank, grittyHorse } from './grittyHorse';
import type { Coat } from './grittyHorse';

type Shadow = { rx: number; rz: number; x: number };

/** The silk cords (zalaa) and knot on top of a Mongol hat, in the owner's colour (David, 2026-11-30). */
export const zalaa = (c: Look): string => vivid(c.main);
/** Brass fittings. */
export const BRASS = '#B89148';
/** The dark velvet edging of a deel. */
export const deelEdge = (c: Look): string => mix(c.dark, '#000000', 0.45);

// ---- the archer: a Mongol bowman on foot ----
//
// A steppe bowman: a grim steppe face with a drooping moustache and braided loops, a felt hat in the owner's dark
// colour with a fur brim turned up and notched at the front, a silk knot and cords in the owner's colour on its crown; a deel in the
// owner's colour to mid-calf, fastened at the right side with a dark velvet edge and brass toggles, a gold sash with
// its ends at the left hip; tall felt boots with turned-up toes; a composite recurved bow drawn to the chest, a
// leather bow case at the left hip with the owner's colour on its face, a quiver at the right hip. Its wear: dirt and
// a frayed hem, the hat's brim torn and its cords gone, a cut in the deel, then the hat lost (the shaved crown and the
// forelock show), the bow snapped, a broken arrow in the quiver.

/** The deel's body: slimmer than the shared archer's quilted jerkin, a little narrower at the waist under the sash. */
export const DEEL_FOOT: Profile = [[6.3, 12.2], [5.9, 14.4], [6.3, 18.8], [6.9, 22.2], [6.7, 24.6], [4.6, 26.4]];
export const DEEL_SZ = 0.72;
/** Felt boots, a dark brown, and their thick soles. */
export const BOOT_FELT = '#4C3324';
export const SOLE = '#2A1C13';
/** The hat's fur: dark sable brown, tufted light and dark. */
export const SABLE = '#5C4029';
/** The bow case's and the quiver's leather. */
export const CASE = '#6A4428';

/** Tall felt boots with turned-up toes: the shins (LEGS, about the ankles) and the feet (FEET), as standLegs makes them. */
export function feltBoots(k: Kit, w: Wear, trousers: string): void {
  const sx = 3.0;
  k.pivot(LEGS, ANKLE, () => {
    for (const s of [-1, 1]) {
      const x = s * sx;
      k.rod([x, 2.2, 0.15], [x, 7.0, 0.3], 1.5, BOOT_FELT, { r1: 1.8, seg: 7 });
      // The boot's top, a darker band of stitched felt, and the knee in trousers above it.
      k.rod([x, 6.4, 0.3], [x, 7.4, 0.32], 1.95, mix(BOOT_FELT, '#000000', 0.3), { seg: 7, hull: 0 });
      k.ball([x, 7.8, 0.5], 1.65, trousers, { detail: 0 });
      if (worn(w, 1)) k.decal(ell(x - 0.3, 3.6, 1.0, 0.7, 7), mix(BOOT_FELT, '#6B5A44', 0.5), (px, py) => ({ p: [px, py, 1.95], n: [0, 0, 1] }));
    }
  }, { axis: [1, 0, 0] });
  k.pivot(FEET, [0, 0, 0], () => {
    for (const s of [-1, 1]) {
      const x = s * (sx + 0.2);
      k.box([x, 0.8, 0.9], [3.3, 1.4, 4.6], BOOT_FELT);
      k.frustum([x, 0, 0.3], 0.5, 3.0, 1.8, 1.6, BOOT_FELT, { seg: 7 });
      k.box([x, 0.2, 1.0], [3.6, 0.4, 5.0], SOLE, { hull: 0.5 });
      // The toe turned up and back.
      k.rod([x, 0.7, 3.0], [x, 2.3, 4.3], 0.95, BOOT_FELT, { r1: 0.3, seg: 5 });
    }
  });
}

/** A long deel sleeve over a limb's forearm, ending in a flared cuff of the dark edging. */
function deelSleeve(k: Kit, elbow: V3, wrist: V3, own: string, edge: string, r: number): void {
  const at = (t: number): V3 => [elbow[0] + (wrist[0] - elbow[0]) * t, elbow[1] + (wrist[1] - elbow[1]) * t, elbow[2] + (wrist[2] - elbow[2]) * t];
  k.rod(at(-0.05), at(0.66), 1.55 * r, own, { r1: 1.35 * r, seg: 7 });
  k.rod(at(0.62), at(0.84), 1.4 * r, edge, { r1: 1.62 * r, seg: 7 });
}

/**
 * The archer's hat: a rounded crown of felt in the owner's dark colour, faceted in gores, a silk knot in the owner's colour on top with
 * cords falling back from it; a brim of sable turned up all round and notched at the front. Battered, the brim is torn
 * at the near side and the cords are gone.
 */
export function archerHat(k: Kit, c: Look, w: Wear, h: V3, r: number): void {
  const felt = c.dark, R = r * 1.12, SY = 1.3, cy = h[1] + 1.6, cz = h[2] - 0.5;
  k.dome([h[0], cy, cz], R, felt, { to: Math.PI / 2, seg: 8, s: [1, SY, 1] });
  const sv: Surface = (x, y) => {
    const rr = R + 0.05, dx = x - h[0], dy = (y - cy) / SY;
    const dz = Math.sqrt(Math.max(0.3, rr * rr - dx * dx - dy * dy));
    return { p: [x, y, cz + dz], n: [dx / rr, dy / rr, dz / rr] };
  };
  const top: V3 = [h[0], cy + R * SY, cz];
  const seam = mix(felt, '#000000', 0.35);
  for (const x of [-2.2, 0, 2.2]) k.line([h[0] + x * 0.18, top[1] - 0.5, h[0] + x * 0.75, cy + 2.6, h[0] + x, cy + 1.4], 0.2, seam, sv);
  // The knot and, until battered, the cords spread over the crown from it and two falling down the back.
  k.ball([top[0], top[1] + 0.15, top[2]], 0.7, zalaa(c), { detail: 0, gloss: 0.3, hull: 0.5 });
  if (!worn(w, 3)) {
    for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) k.line([h[0] + x * 0.12, top[1] - 0.3, h[0] + x, top[1] - 1.7 + Math.abs(x) * 0.15], 0.3, zalaa(c), sv);
    for (const dx of [-0.5, 0.6]) {
      const mid: V3 = [h[0] + dx, top[1] - 1.2, cz - 3.4];
      k.rod([top[0], top[1], top[2] - 0.4], mid, 0.22, zalaa(c), { seg: 3, hull: 0.4 });
      k.rod(mid, [h[0] + dx * 1.3, cy + 0.6, cz - 5.4], 0.22, zalaa(c), { r1: 0.1, seg: 3, hull: 0.4 });
    }
  }
  // The sable brim: notched at the front; battered, a piece of the near side (his left, x negative) torn off.
  const torn = worn(w, 3);
  const notch = 0.32;
  const arc: [number, number] = torn ? [notch, Math.PI * 2 - 2 * notch - 1.25] : [notch, Math.PI * 2 - 2 * notch];
  k.frustum([h[0], 0, h[2] - 0.4], h[1] + 1.1, h[1] + 3.4, r * 1.24, r * 1.38, SABLE, { seg: 12, arc, open: false });
  const fs: Surface = (x, y) => {
    const t = (y - (h[1] + 1.1)) / 2.3, rr = r * (1.24 + 0.14 * Math.min(1, Math.max(0, t))) + 0.08;
    const dx = Math.max(-rr * 0.95, Math.min(rr * 0.95, x - h[0]));
    const z = Math.sqrt(rr * rr - dx * dx);
    return { p: [x, y, h[2] - 0.4 + z], n: [dx / rr, 0.2, z / rr] };
  };
  for (const [i, x] of [-3.6, -2.6, -1.6, 1.6, 2.6, 3.6].entries()) {
    if (torn && x < -3) continue;
    k.line([h[0] + x, h[1] + 1.3, h[0] + x + 0.3, h[1] + 3.0], 0.34, i % 2 ? '#8E6A48' : '#3A2716', fs);
  }
  if (torn) tornEdge(k, [[h[0] - 4.9, h[1] + 3.2, h[2] - 1.3], [h[0] - 5.2, h[1] + 2.2, h[2] - 2.0], [h[0] - 4.8, h[1] + 1.4, h[2] - 2.9]], 0.2);
  if (worn(w, 2)) dirt(k, sv, h[0] + 1.4, cy + 2.4, 2.2, felt);
}

/**
 * The bow case (saadag) at the left hip, its face outward: stiff leather, wide at the mouth and curving back to a
 * point, a panel of the owner's colour in a brass-studded border. Scuffed and scratched with wear; battered, its point
 * is split.
 */
export function bowCase(k: Kit, c: Look, w: Wear): void {
  k.frame([-7.4, 14.0, 0.4], [0, -Math.PI / 2 + 0.55, 0.12], () => {
    const split = worn(w, 3);
    const outline = [-2.4, 0.3, 2.0, 0.3, 1.8, -2.4, 0.9, -4.6, -0.6, -6.6, -2.6, -8.2, -4.4, -8.9, -3.6, -7.0, -2.8, -4.0, -2.7, -1.6];
    if (split) outline.splice(10, 4, -2.8, -7.6, -3.4, -8.0, -3.2, -7.4, -3.9, -7.2);
    k.slab(outline, 0.9, CASE, [0, 0, 0], [0, 0, 0], { gloss: 0.25 });
    const face: Surface = (x, y) => ({ p: [x, y, 0.46], n: [0, 0, 1] });
    k.decal([-1.7, -0.7, 1.2, -0.7, 1.0, -2.4, 0.2, -4.2, -1.0, -5.6, -2.6, -6.9, -2.1, -4.0, -1.9, -2.0], vivid(c.main), face);
    k.decal([-0.8, -2.6, -0.2, -1.8, 0.4, -2.6, -0.2, -3.4], BRASS, face);
    k.line([-2.1, 0.0, 1.9, 0.0], 0.45, mix(CASE, '#000000', 0.4), face);
    for (const [x, y] of [[-1.6, -0.25], [1.4, -0.25], [1.2, -3.2], [-0.4, -5.9], [-3.6, -8.0]] as const) k.decal(ell(x, y, 0.32, 0.32, 5), BRASS, face);
    if (worn(w, 1)) scratches(k, face, [[0.2, -1.2, 1.0, -2.6]], '#C9AE84', 0.25);
    if (worn(w, 2)) dirt(k, face, -2.0, -6.8, 2.0, CASE);
    if (w.blood >= 2) smear(k, face, 0.6, -1.4, -0.2, -1, 2.6, 0.9);
  });
  // The strap from the sash.
  k.rod([-6.8, 14.4, 1.4], [-7.6, 13.6, 0.6], 0.32, GT.LEATHER_DARK, { seg: 4, hull: 0 });
}

/** The quiver at the right hip, slung back: leather with a band at the mouth, the fletchings standing out of it. */
export function hipQuiver(k: Kit, c: Look, w: Wear): void {
  const qb: V3 = [6.9, 8.4, -2.2], qt: V3 = [7.8, 19.0, -4.6];
  k.rod(qb, qt, 1.55, CASE, { r1: 1.85, seg: 7 });
  k.rod([qt[0] - 0.05, qt[1] - 1.1, qt[2] + 0.1], qt, 2.05, c.accent, { seg: 7, gloss: 0.4, hull: 0.5 });
  k.rod([qb[0] + 0.1, qb[1] + 2.0, qb[2] - 0.3], [qb[0] + 0.15, qb[1] + 2.8, qb[2] - 0.4], 1.75, mix(CASE, '#000000', 0.35), { seg: 7, hull: 0 });
  k.rod([5.6, 14.0, 1.2], [qt[0] - 0.6, qt[1] - 2.0, qt[2] + 1.2], 0.3, GT.LEATHER_DARK, { seg: 4, hull: 0 });
  const qd = new Vector3(qt[0] - qb[0], qt[1] - qb[1], qt[2] - qb[2]).normalize();
  const arrows: [number, number, string][] = worn(w, 4) ? [[-0.5, 0.3, FEATHER], [0.6, -0.3, FEATHER_DARK]] : [[-0.7, 0.4, FEATHER], [0.3, -0.5, FEATHER_DARK], [0.8, 0.5, FEATHER], [-0.2, 0.9, FEATHER_DARK]];
  arrows.forEach(([dx, dz, col], i) => {
    const base: V3 = [qt[0] + dx, qt[1] - 0.6, qt[2] + dz];
    const broken = worn(w, 3) && i === 1;
    const len = broken ? 2.2 : 5.0;
    const end: V3 = [base[0] + qd.x * len, base[1] + qd.y * len, base[2] + qd.z * len];
    k.rod(base, end, 0.24, SHAFT, { seg: 4, hull: 0.5 });
    if (broken) k.rod(end, [end[0] + 0.5, end[1] + 0.5, end[2]], 0.24, SHAFT, { r1: 0.05, seg: 3, hull: 0 });
    else fletch(k, end, [-qd.x, -qd.y, -qd.z], col, 1.8, 0.6);
  });
}

export function mongolArcher(k: Kit, { look: c, wear: w }: SpecialOpts): Shadow {
  footTurned(k, () => {
    const own = c.main, edge = deelEdge(c), broken = helmBroken(w);
    feltBoots(k, w, mix(c.dark, '#000000', 0.35));
    // The deel's skirt to mid-calf, edged dark at the hem, the overlap down the right front.
    skirt(k, 5.8, 12.8, 7.4, 6.3, own, edge);
    const sf = frontOf([[7.4, 5.8], [6.3, 12.8]], 0.72, 0.35);
    k.line([4.4, 12.6, 4.8, 9.2, 5.2, 6.2], 0.6, edge, sf);
    k.line([-2.6, 11.8, -3.0, 7.0], 0.3, mix(own, '#000000', 0.25), sf);
    if (worn(w, 1)) { dirt(k, sf, 2.0, 7.0, 4.0, own); dirt(k, sf, -3.4, 6.8, 3.0, own); }
    tatters(k, w, 5.9, 5.0, own);
    if (worn(w, 3)) tear(k, sf, -1.6, 9.6, 2.8, 2.4, own, '#3A2A1E');
    // The deel's body: the front edge from the left of the collar across to under the right arm and down the side,
    // brass toggles along it, a standing collar.
    lathe(k, DEEL_FOOT, own, DEEL_SZ);
    const df = frontOf(DEEL_FOOT, DEEL_SZ, 0.28);
    k.line([-1.6, 26.1, 0.8, 24.9, 3.2, 23.4, 4.8, 21.4, 5.3, 18.2, 5.2, 14.6], 0.8, edge, df);
    for (const [x, y] of [[0.8, 24.9], [3.4, 23.2], [5.2, 19.4]] as const) k.ball(df(x, y).p, 0.42, BRASS, { detail: 0, gloss: 0.5, hull: 0 });
    k.frustum([0, 0, -0.2], 25.4, 27.0, 4.8, 3.2, edge, { sz: 0.85, seg: 9 });
    const fold = mix(own, '#000000', 0.22);
    k.line([-3.4, 22.6, -2.6, 18.0, -3.0, 15.2], 0.3, fold, df);
    // The sash, its knot and ends at the left hip.
    k.frustum([0, 0, 0], 12.6, 14.8, 6.35, 6.05, c.accent, { sz: 0.75, seg: 12, open: true, hull: 0.6 });
    k.slab([0, 0, 1.1, 0, 1.5, -4.4, 0.7, -3.9, -0.1, -4.8], 0.5, c.accent, [-5.0, 13.2, 3.0], [0, -0.75, 0.12], { hull: 0.5 });
    k.ball([-4.6, 13.7, 3.6], 0.8, mix(c.accent, '#000000', 0.2), { detail: 0, hull: 0.5 });
    if (worn(w, 2)) dirt(k, df, 2.6, 16.2, 3.0, own);
    if (worn(w, 3)) { k.line([-4.0, 21.6, -2.0, 19.8, -0.8, 20.0], 0.5, '#20160E', df); k.line([-3.8, 21.2, -2.0, 19.5], 0.18, mix(own, '#FFFFFF', 0.4), df); }
    if (worn(w, 4)) tear(k, df, 2.4, 20.6, 3.0, 2.6, own, '#3A2A1E');
    if (w.blood >= 1) smear(k, df, -2.2, 23.0, 0.1, -1, 3.8, 1.3);
    if (heavy(w)) { smear(k, df, 2.0, 19.8, -0.2, -1, 4.2, 1.2); smear(k, sf, -1.2, 11.4, 0.1, -1, 3.0, 1.0); }
    if (heavy(w)) for (const s of [-1, 1]) drip(k, (x, y) => ({ p: [x, y, 1.9], n: [0, 0, 1] }), s * 2.8 - 0.3, 5.6, 3.0, 0.8);
    bowCase(k, c, w);
    hipQuiver(k, c, w);
    // The neck and the head: a steppe face under the felt hat; broken, the hat is gone and the shaved crown shows.
    k.rod([0, 25.6, -0.1], [0, 29.2, 0.3], 1.95, STEPPE_SKIN, { seg: 7 });
    const face: V3 = [-0.2, 31.9, 0.7], r = 3.9;
    steppeFace(k, w, { bare: broken }, face, r);
    if (!broken) archerHat(k, c, w, face, r);

    // The bow, drawn: the bow arm out to the left, the arrow nocked at the chest. All one piece about the bow arm's
    // shoulder, so a crouch can bring it down and in (the shared archer's pieces).
    k.pivot(BOW, [-5.2, H(-15.6), 0.6], () => {
      const grip: V3 = [-15.6, H(-14), 4.0];
      const snapped = worn(w, 4);
      const b = steppeBow(k, [-10.4, H(-27.5), 3.6], grip, [-10.4, H(-0.5), 3.6], w);
      const nock: V3 = [1.6, H(-14), 4.6];
      const loose: V3 = [-3.4, H(-12), 5.0];
      k.rod(b.top, snapped ? loose : nock, 0.18, STRING_G, { seg: 3, hull: 0.4 });
      k.rod(snapped ? loose : nock, b.bottom, 0.18, STRING_G, { seg: 3, hull: 0.4 });
      const sh: V3 = [-6.0, 24.8, 0.4], el: V3 = [-10.4, 23.4, 2.6], wr: V3 = [-14.4, 23.0, 3.8];
      limb(k, sh, el, wr, { sleeve: own, sleeveTo: 1, wrap: null, r: 1.12 });
      deelSleeve(k, el, wr, own, edge, 1.12);
      footFist(k, grip, [0, 1, 0], [-0.5, 0, 0.85], 1.0, STEPPE_SKIN);
      if (w.blood >= 1) smear(k, (x, y) => ({ p: [x, y, grip[2] + 1.5], n: [0, 0, 1] }), -14.6, 24.2, 0.6, -1, 2.0, 0.9);
      // The drawing arm and hand: drawn back and loosed along the arrow (-x).
      k.pivot(WEAPON, [5.2, H(-15.6), 0.6], () => {
        const sr: V3 = [6.0, 24.8, 0.4], er: V3 = [8.8, 23.0, 3.4], wrr: V3 = [3.0, 23.0, 5.0];
        limb(k, sr, er, wrr, { sleeve: own, sleeveTo: 1, wrap: null, r: 1.12 });
        deelSleeve(k, er, wrr, own, edge, 1.12);
        footFist(k, [2.0, H(-14) + 0.1, 5.0], [0, 1, 0], [0.7, 0.2, 0.7], 0.95, STEPPE_SKIN);
        // A thumb ring of bone on the drawing thumb.
        k.ball([2.5, H(-14) + 1.1, 5.9], 0.42, '#DCCFB2', { detail: 0, hull: 0.4 });
      }, { axis: DRAW_BACK, fwd: [-1, 0, 0] });
      if (!snapped) {
        k.pivot(ARROW, [5.2, H(-15.6), 0.6], () => {
          const y = H(-14), z = 4.6;
          k.rod([2.6, y, z], [-17.0, y, z], 0.27, SHAFT, { seg: 4 });
          k.rod([-17.0, y, z], [-20.2, y, z], 0.8, IRON, { r1: 0.05, seg: 4, gloss: 0.5 });
          k.rod([-16.6, y, z], [-17.2, y, z], 0.55, IRON, { seg: 4, hull: 0 });
          fletch(k, [-1.0, y, z], [-1, 0, 0], mix(c.accent, '#4A3A28', 0.25), 2.2, 0.75);
        }, { fwd: [-1, 0, 0] });
      }
    });
    if (w.blood >= 1) groundDrops(k, 4.5, 6, true, heavy(w));
  });
  return FOOT_WIDE;
}

// ---- the horseman: the Mongols' light rider ----
//
// The Mongols' start unit, the rider players see most: a light horseman with no armour on a sturdy iron-grey steppe
// pony, dappled pale. A steppe face under a big fox-fur hat (the loovuuz): a peaked crown of the owner's dark felt
// with a silk knot and tassel in the owner's colour, a deep roll of fox fur round it and fur flaps over the ears and the nape, wide and
// warm at phone size, unlike the horse archer's tall cone; a deel in the owner's colour edged with fur, a gold sash; a
// small round hide shield quartered in the owner's colour, brass-studded, on the left arm; a short spear with a black
// horsetail tuft held high; a curved sabre at the saddle. Its wear: dirt, scratches, the near ear flap torn off and
// the tassel shorn, a chip from the shield's rim; broken, the hat is lost (the shaved crown and the forelock show) and
// the spear is snapped.

/** An iron grey: dark grey with darker points and a near-black mane, dappled pale over the barrel and quarters. */
export const IRON_GREY: Coat = { coat: '#86847F', shade: '#66645F', mane: '#26221F', hoof: '#2C2824', points: '#45413D' };
/** Fox fur: orange brown, its tufts light and dark. */
export const FOX = '#AC6634';
export const FOX_DARK = '#6A3F22';
export const FOX_LIGHT = '#D6B38A';
/** The shield's hide. */
export const HIDE = '#7C5A38';

/** Pale dapples on the grey's near side. */
export function dapples(k: Kit, hc: Coat): void {
  const fl = flank(0.07), pale = mix(hc.coat, '#FFFFFF', 0.17);
  for (const [x, y, r] of [[-12.4, 16.8, 0.7], [-10.6, 18.6, 0.6], [-10.8, 14.6, 0.7], [-8.8, 16.6, 0.75], [-7.0, 14.2, 0.6], [-6.6, 18.2, 0.55],
    [-4.8, 16.0, 0.6], [-3.0, 13.6, 0.55], [-12.0, 12.8, 0.55], [1.6, 13.4, 0.55], [3.6, 16.2, 0.5], [5.0, 13.6, 0.5]] as const) k.decal(ell(x, y, r, r * 0.85, 6), pale, fl);
}

/**
 * The fox-fur hat: a peaked crown of felt in the owner's dark colour, gored, a silk knot and a short tassel in the owner's colour on top;
 * a deep roll of fox fur round it, higher at the brow, tufted; fur flaps over the ears and a fur curtain over the
 * nape. Battered, the near flap (his left) is torn off and the tassel shorn.
 */
export function foxHat(k: Kit, c: Look, w: Wear): void {
  const h = HEAD_C, R = HEAD_R, felt = c.dark, torn = worn(w, 3);
  const cy = h[1] + 2.6, cz = h[2] - 0.5, CR = R * 1.0, SY = 1.85;
  k.dome([h[0], cy, cz], CR, felt, { to: Math.PI / 2, seg: 8, s: [1, SY, 1] });
  const sv: Surface = (x, y) => {
    const rr = CR + 0.05, dx = x - h[0], dy = (y - cy) / SY;
    const dz = Math.sqrt(Math.max(0.3, rr * rr - dx * dx - dy * dy));
    return { p: [x, y, cz + dz], n: [dx / rr, dy / rr, dz / rr] };
  };
  const top: V3 = [h[0], cy + CR * SY, cz];
  const seam = mix(felt, '#000000', 0.35);
  for (const x of [-1.9, 0, 1.9]) k.line([h[0] + x * 0.15, top[1] - 0.6, h[0] + x * 0.7, cy + 3.4, h[0] + x, cy + 1.8], 0.22, seam, sv);
  k.ball([top[0], top[1] + 0.2, top[2]], 0.7, zalaa(c), { detail: 0, gloss: 0.3, hull: 0.5 });
  const tl = torn ? 0.45 : 1;
  k.rod([top[0], top[1] + 0.3, top[2]], [top[0] + 0.6 * tl, top[1] - 0.6 * tl, top[2] - 2.4 * tl], 0.45, zalaa(c), { r1: 0.75, seg: 5, hull: 0.5 });
  if (!torn) k.rod([top[0] + 0.6, top[1] - 0.6, top[2] - 2.4], [top[0] + 0.9, top[1] - 2.4, top[2] - 3.6], 0.75, zalaa(c), { r1: 0.2, seg: 5, hull: 0.5 });
  // The fox roll, tilted so it rides higher at the brow and lower at the nape.
  k.frame([h[0], h[1] + 2.6, h[2] - 0.6], [-0.2, 0, 0], () => {
    k.frustum([0, 0, 0], -1.4, 0.4, R * 1.36, R * 1.6, FOX, { seg: 12 });
    k.frustum([0, 0, 0], 0.4, 1.9, R * 1.6, R * 1.42, FOX, { seg: 12 });
    const fs: Surface = (x, y) => {
      const rr = R * (y < 0.4 ? 1.36 + 0.24 * (y + 1.4) / 1.8 : 1.6 - 0.18 * (y - 0.4) / 1.5) + 0.06, dx = Math.max(-rr * 0.95, Math.min(rr * 0.95, x)), z = Math.sqrt(rr * rr - dx * dx);
      return { p: [x, y, z], n: [dx / rr, 0.15, z / rr] };
    };
    for (let i = 0; i < 8; i++) {
      const x = -4.2 + i * 1.2;
      k.line([x, -1.1, x + 0.2, 0.4, x + 0.35, 1.5], 0.38, i % 2 ? FOX_LIGHT : FOX_DARK, fs);
    }
  });
  // The curtain over the nape and the flaps over the ears (the near one torn off once battered).
  k.frustum([h[0], 0, h[2] - 0.8], h[1] - 2.8, h[1] + 1.6, R * 1.42, R * 1.3, FOX, { seg: 10, arc: [Math.PI * 0.62, Math.PI * 0.76], open: false });
  for (const sd of [-1, 1]) {
    if (sd < 0 && torn) continue;
    k.slab([-1.5, 0, 1.5, 0, 1.4, -2.6, 0.5, -4.0, -0.7, -3.8, -1.4, -2.4], 1.0, FOX, [h[0] + sd * R * 1.22, h[1] + 1.2, h[2] - 0.3], [0, sd * Math.PI / 2, sd * 0.1], { hull: 0.6 });
    k.slab([-0.9, -0.3, 0.9, -0.3, 0.6, -2.8, -0.6, -2.8], 0.4, FOX_LIGHT, [h[0] + sd * (R * 1.22 + 0.45), h[1] + 1.0, h[2] - 0.3], [0, sd * Math.PI / 2, sd * 0.1], { hull: 0 });
  }
  if (torn) tornEdge(k, [[h[0] - R * 1.3, h[1] + 1.5, h[2] + 1.0], [h[0] - R * 1.38, h[1] + 0.6, h[2] - 0.2], [h[0] - R * 1.3, h[1] + 1.2, h[2] - 1.5]], 0.22);
  if (worn(w, 2)) dirt(k, sv, h[0] + 1.2, cy + 2.4, 2.0, felt);
}

/**
 * A small round shield of hide on the left forearm, facing out, in its own frame: two opposite quarters painted in
 * the owner's colour, a dark laced rim with brass studs, an iron boss. Battered, a chip is out of its rim (in a
 * plain quarter, so the paint never hangs past the break).
 */
export function hideShield(k: Kit, c: Look, w: Wear): void {
  const R = 3.5, chip = worn(w, 3);
  const rim = [1, 1, 1, 1.0, 0.64, 0.8, 1, 1, 1, 1, 1, 1];
  const ring: number[] = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = R * (chip ? rim[i]! : 1); ring.push(Math.cos(a) * r, Math.sin(a) * r); }
  k.slab(ring, 0.6, HIDE, [0, 0, 0], [0, 0, 0], { gloss: 0.2 });
  const face: Surface = (x, y) => ({ p: [x, y, 0.31], n: [0, 0, 1] });
  const paint = vivid(c.main);
  for (const a0 of [0, Math.PI]) {
    const q: number[] = [0, 0];
    for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * (Math.PI / 2); q.push(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8); }
    k.decal(q, paint, face);
  }
  // The laced rim, broken off where the chip is.
  const rp = (i: number): number[] => [Math.cos((i / 12) * Math.PI * 2) * R * 0.9, Math.sin((i / 12) * Math.PI * 2) * R * 0.9];
  const runs = chip ? [[0, 3], [6, 12]] : [[0, 12]];
  for (const [a, b] of runs) { const pts: number[] = []; for (let i = a!; i <= b!; i++) pts.push(...rp(i)); k.line(pts, 0.32, GT.LEATHER_DARK, face); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    if (chip && i === 1) continue;
    k.decal(ell(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 0.3, 0.3, 5), BRASS, face);
  }
  k.ball([0, 0, 0.4], 0.95, '#7E7A72', { detail: 0, gloss: 0.5, s: [1, 1, 0.6], hull: 0.5 });
  if (chip) metalEdge(k, [[0, R * 0.96, 0.32], [R * 0.62 * Math.cos(2.09), R * 0.62 * Math.sin(2.09), 0.32], [R * 0.78 * Math.cos(2.62), R * 0.78 * Math.sin(2.62), 0.32], [-R * 0.96, 0, 0.32]], 0.2, '#2E2112');
  if (worn(w, 1)) scratches(k, face, [[0.8, -1.8, 2.4, -0.8]], '#D9CBAA', 0.22);
  if (worn(w, 2)) dent(k, face, -1.6, -1.2, 0.45, HIDE);
  if (w.blood >= 1) smear(k, face, -0.6, 1.8, 0.1, -1, 2.4, 0.9);
}

export function mongolHorseman(k: Kit, { look: c, wear: w }: RiderOpts): Shadow {
  const broken = helmBroken(w);
  turned(k, MOUNT_YAW, () => {
    grittyHorse(k, IRON_GREY, { cloth: c.dark, trim: c.accent, metal: BRASS }, w);
    dapples(k, IRON_GREY);
    riderLegs(k, { thigh: c.main, boot: FELT_BOOT, upturned: true }, w);
    // The sabre hung from the saddle on the near side, curving back in its dark scabbard, brass at the mouth and tip.
    const sab = [[-0.6, 19.0, 5.2], [-2.0, 16.6, 5.6], [-3.0, 14.0, 5.7], [-3.4, 11.6, 5.6]] as const;
    for (let i = 0; i + 1 < sab.length; i++) k.rod([...sab[i]!], [...sab[i + 1]!], 0.62 - i * 0.06, GT.LEATHER_DARK, { seg: 5, caps: i === sab.length - 2 });
    k.rod([-3.4, 11.6, 5.6], [-3.4, 11.0, 5.55], 0.48, BRASS, { seg: 5, hull: 0.4, gloss: 0.5 });
    k.rod([-0.75, 18.7, 5.2], [-0.45, 19.3, 5.2], 0.7, BRASS, { seg: 5, hull: 0.4, gloss: 0.5 });
    k.rod([-0.4, 19.4, 5.2], [0.4, 21.0, 5.1], 0.42, GT.LEATHER, { r1: 0.36, seg: 4 });
    k.ball([0.5, 21.2, 5.1], 0.42, BRASS, { detail: 0, hull: 0.4 });
    k.rod([-1.3, 19.4, 5.25], [0.5, 18.6, 5.25], 0.3, BRASS, { seg: 4, gloss: 0.5 });
  });
  turned(k, RIDER_YAW, () => {
    k.pivot(RIDER, SEAT, () => {
      // The deel in the owner's colour, edged with fox fur, a gold sash.
      deel(k, c, w, { trim: FOX_DARK, sash: c.accent });
      neck(k, STEPPE_SKIN);
      // The left hand holds the reins over the pommel, the shield on its forearm.
      riderArm(k, [-4.4, 30.2, 0.1], [-5.6, 26.0, 1.6], [-2.6, 23.6, 4.0], { sleeve: c.main, cuff: FOX_DARK });
      fist(k, [-1.6, 23.2, 4.6], [1, 0, 0], [-0.2, 0.3, 1], 0.9, STEPPE_SKIN);
      k.rod([-1.0, 23.0, 4.6], [1.7, 21.4, 2.8], 0.26, GT.LEATHER_DARK, { seg: 4, hull: 0 });
      k.frame([-5.6, 24.6, 3.4], [0.1, -0.75, 0], () => hideShield(k, c, w));
      // The right arm and the short spear, held high and pointing forward; the hand goes with the spear.
      riderArm(k, [4.4, 30.2, 0.1], [6.8, 26.4, 1.6], [5.6, 24.6, 3.6], { sleeve: c.main, cuff: FOX_DARK });
      const butt: V3 = [2, H(-8), 4.4], top: V3 = [12.4, H(-31.6), 4.4];
      k.pivot(R_WEAPON, [5, H(-14.8), 4.4], () => {
        spear(k, butt, top, 5.6, { nick: worn(w, 2), snap: worn(w, 4) ? 0.6 : undefined, blood: w.blood }, 0.72);
        const ax = new Vector3(...top).sub(new Vector3(...butt)).normalize();
        fist(k, [5, H(-14.8), 4.4], [ax.x, ax.y, ax.z], [0.9, -0.3, 0.2], 1.0, STEPPE_SKIN);
        // A tuft of black horsetail hanging from a brass ring under the head (shorn once battered, gone when snapped).
        if (!worn(w, 4)) {
          const at = new Vector3(...butt).lerp(new Vector3(...top), 0.8);
          const len = worn(w, 3) ? 1.8 : 4.2;
          k.rod([at.x - ax.x * 0.3, at.y - ax.y * 0.3, at.z], [at.x + ax.x * 0.3, at.y + ax.y * 0.3, at.z], 0.95, BRASS, { seg: 6, hull: 0.4 });
          k.rod([at.x, at.y, at.z], [at.x - 1.2, at.y - len * 0.55, at.z - 0.3], 0.8, TAIL_HAIR, { r1: 1.15, seg: 5, caps: false, hull: 0.5 });
          k.rod([at.x - 1.2, at.y - len * 0.55, at.z - 0.3], [at.x - 2.0, at.y - len, at.z - 0.5], 1.15, TAIL_HAIR, { r1: worn(w, 3) ? 0.8 : 0.2, seg: 5, hull: 0.5 });
        }
      }, { axis: TIP_RIGHT, fwd: [1, 0, 0] });
      // The face, and the fox hat over it; broken, the hat is lost: the shaved crown and the forelock.
      steppeFace(k, w, { bare: broken });
      if (!broken) foxHat(k, c, w);
    }, { axis: HUNCH });
  });
  hoofBlood(k, w);
  return RIDER_WIDE;
}
