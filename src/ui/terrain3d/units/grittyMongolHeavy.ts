// The Mongols' own look for two shared foot units, the Swordsman and the Defender, in Gritty only (grittyMongols.ts
// picks them when the Mongols own the unit; Bright never reads the faction). Each stands on the shared foot frame
// (grittyFoot.ts) with the same moving pieces, pivots and axes as the shared Gritty figure, redressed in the Mongol
// vocabulary of the riders (grittyRiders.ts: the deel, iron and lamellar, brass studs, felt boots, steppe faces).
//
// - Swordsman: a veteran with a curved sabre in each hand. Iron lamellar laced in dark leather over a deel in the
//   owner's colour (its long skirt, its sleeves, its collar), a sash, lamellar flaps over the shoulders, leather
//   vambraces, felt boots with upturned toes. A low iron bowl helm with a brass brow band, a fur brim turned up round
//   the sides and back, a leather neck flap and a tall finial flying a small pennon in the owner's colour. His steppe
//   face: a drooping moustache and the braided loops behind the ears.
// - Defender: the heaviest kit. A great shield of rawhide stretched and lashed on a frame of dark poles, brass studded,
//   painted solid in the owner's colour with a border and a tamga in the accent. A tall segmented iron helm with a brass brow band, a mail
//   aventail and an iron face mask (eye slits, a brass moustache): the man is all iron. Heavy iron lamellar laced in
//   the owner's colour, layered shoulder guards in three tiers, iron vambraces, felt boots with upturned toes.
//
// The wear follows grittyToon.ts. Swordsman: scratches (1), dents and a nick (2), a crack, a torn hem and a torn
// pennon (3); broken, a hole torn in the near side of the bowl for good (the shaved crown shows through) and the right
// sabre snapped. Defender: scratches and dirt (1), dents (2), a cracked mask and the shield's top corner torn (3);
// broken, the face mask torn off for good (the grim steppe face under it bleeds and later scars) and the lower corner
// of the shield gone with its paint clipped at the break.
import { CylinderGeometry, Vector3 } from 'three';
import { COS_E, flat, H, Kit, mix, SQUASH } from './kit';
import type { Surface, V3 } from './kit';
import {
  ANKLE, BLOOD, BLOOD_LIGHT, crack, dent, dirt, drip, ell, FEET, groundDrops, heavy, helmBroken, LEGS, SCRATCH,
  SCRATCH_DARK, scratches, smear, smearPoly, worn,
} from './parts';
import type { Look, Wear } from './parts';
import { GT, metalEdge, plate, tornEdge, vivid } from './grittyToon';
import {
  ARM_L, ARM_R, band, belt, BODY, bodyBlood, bodyFront, FACE, fist, GF, grow, limb, NARROW, radiusAt, segHelm,
  SHIELD, shellBody, skirt, stand, SZ, TIP_FORWARD, unit, WEAPON, WEAPON2,
} from './grittyFoot';
import type { FootOpts, LegOpts, Profile, Shadow } from './grittyFoot';
import { FELT_BOOT, FUR_G, IRON_M, IRON_M_DARK, lamellae, MAIL_M, STUD } from './grittyRiders';
import { STEPPE_HAIR, STEPPE_SKIN, steppeFace } from './grittyRider';

/** The Mongol foot soldiers' own colours, beside the riders' (IRON_M, STUD, FUR_G, FELT_BOOT). */
export const GM = {
  LACE: '#2E1E14', LAM_IRON: '#8C9196', IRON_LIT: '#D2D6DA', BLACK_IRON: '#6A6F75', BLACK_IRON_DARK: '#44484D',
  HIDE: '#B48C5A', HIDE_DARK: '#8A6840', HIDE_LIT: '#CDAE7E', POLE: '#4A3420', POLE_LIT: '#6E5034',
  FUR_LIT: '#8E6A48', FUR_DARK: '#4A3220', HAFT: '#5A3E26',
} as const;

const { LEATHER, LEATHER_DARK } = GT;

// ---- the frame ----

/** The legs and shoes, as grittyFoot.legs, with steppe felt boots: the toe turned up. */
export function steppeLegs(k: Kit, w: Wear, o: LegOpts): void {
  k.pivot(LEGS, ANKLE, () => {
    [-1, 1].forEach((s, side) => {
      const greave = o.greave?.[side] ?? null;
      const g = new CylinderGeometry(1.75, 1.3, 4.4, 8, 2, true);
      const pos = g.attributes.position!;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i)) < 0.1) pos.setXYZ(i, pos.getX(i) * 1.22, pos.getY(i), pos.getZ(i) * 1.22);
      g.translate(s * 2.8, 4.6, 0.2);
      k.add(g, greave ?? o.shin, { gloss: greave ? 0.45 : 0 });
      if (greave) k.rod([s * 2.8, 2.6, 2.05], [s * 2.8, 6.6, 1.9], 0.2, mix(greave, '#FFFFFF', 0.35), { seg: 3, hull: 0, caps: false });
      k.ball([s * 2.8, 7.4, 0.4], 1.6, o.knee, { detail: 0 });
      if (o.cop) k.dome([s * 2.8, 7.0, 1.0], 1.45, o.cop, { to: 1.3, seg: 7, s: [1, 1, 0.8], gloss: 0.45 });
    });
    if (worn(w, 1)) for (const s of [-1, 1]) k.decal(ell(s * 2.8, 3.6, 0.9, 0.6, 7), mix(o.shin, '#3D3A34', 0.55), flat(2.45));
    if (heavy(w)) drip(k, flat(2.3), -2.4, 6.6, 3.4, 0.8);
  }, { axis: [1, 0, 0] });
  k.pivot(FEET, [0, 0, 0], () => {
    for (const s of [-1, 1]) {
      k.box([s * 3.0, 0.65, 0.8], [3.3, 1.3, 4.6], o.boot);
      k.box([s * 3.0, 0.12, 0.8], [3.4, 0.25, 4.7], mix(o.boot, '#000000', 0.35), { hull: 0 });
      k.ball([s * 3.0, 1.3, 1.4], 1, o.boot, { s: [1.55, 0.8, 1.7], detail: 0 });
      // The toe turned up in a point, and a stitched seam over the instep.
      k.rod([s * 3.0, 0.9, 2.7], [s * 3.0, 2.3, 4.3], 0.95, o.boot, { r1: 0.3, seg: 5 });
      k.frustum([s * 3.0, 0, 0.4], 1.0, o.tall ?? 2.4, 1.85, 1.75, o.boot, { seg: 8, sz: 1 });
      if (o.tall) k.frustum([s * 3.0, 0, 0.4], o.tall - 0.7, o.tall, 1.95, 1.9, mix(o.boot, '#000000', 0.3), { seg: 8, sz: 1, hull: 0 });
    }
  });
}

/** Points of a polygon (x, y pairs) and whether (x, y) lies inside it. */
function inside(poly: readonly number[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i]!, yi = poly[i + 1]!, xj = poly[j]!, yj = poly[j + 1]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** A painted line, cut where it leaves `keep` (a mark clipped at a break). */
function clippedLine(k: Kit, pts: readonly number[], w: number, colour: string, s: Surface, keep: (x: number, y: number) => boolean): void {
  // Sampled finely to find where it crosses the break, but drawn only through its own corners and those crossings.
  let run: number[] = [];
  const flush = (): void => { if (run.length >= 4) k.line(run, w, colour, s); run = []; };
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [x0, y0, x1, y1] = [pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
    let was = i === 0 ? false : keep(x0, y0);
    for (let t = i === 0 ? 0 : 1; t <= n; t++) {
      const x = x0 + ((x1 - x0) * t) / n, y = y0 + ((y1 - y0) * t) / n, is = keep(x, y);
      if (is && (!was || t === 0 || t === n)) run.push(x, y);
      else if (!is && was) {
        const px = x0 + ((x1 - x0) * (t - 1)) / n, py = y0 + ((y1 - y0) * (t - 1)) / n;
        if (run.length < 2 || run[run.length - 2] !== px || run[run.length - 1] !== py) run.push(px, py);
        flush();
      }
      was = is;
    }
  }
  flush();
}

/** The neck, as grittyFoot's, in the steppe skin. */
const steppeNeck = (k: Kit): void => k.rod([0, 26.0, -0.2], [0, 31.5, 0.4], 1.9, STEPPE_SKIN, { seg: 7 });

// ==== the Swordsman ====

/** The lamellar cuirass: from the hips to the shoulders, a little outside the deel. */
export const LAMELLAR: Profile = grow(BODY, 0.55, 12.0);

/**
 * A curved sabre from its guard along `dir`: a single-edged blade curving back toward its point, a dark fuller near
 * the spine, a lit edge, a small iron guard with short langets, a leather grip canted forward, a cap pommel.
 */
export function sabre(k: Kit, guard: V3, dir: V3, o: { len: number; hw: number; nick?: boolean; snap?: number; blood?: number; scuffed?: boolean; flip?: number }): void {
  const L = o.len, hw = o.hw, fl = o.flip ?? 1;
  const ang = Math.atan2(dir[1], dir[0]) - Math.PI / 2;
  k.frame(guard, [0, 0, ang], () => {
    // The blade's spine and edge, sampled along it: it bows away from the edge, most near the point.
    const N = 7, snapAt = o.snap !== undefined ? o.snap * L : undefined;
    const bow = (y: number): number => fl * 1.9 * (y / L) ** 2;
    const width = (y: number): number => hw * (1 - 0.18 * (y / L));
    const spine: number[] = [], edge: number[] = [];
    const end = snapAt ?? L - hw * 1.6;
    for (let i = 0; i <= N; i++) {
      const y = (end * i) / N;
      spine.push(bow(y) - fl * width(y) * 0.45, y);
      edge.push(bow(y) + fl * width(y) * 0.55, y);
    }
    const nickAt = L * 0.5;
    const edgeOut: number[] = [];
    for (let i = 0; i < edge.length; i += 2) {
      const y = edge[i + 1]!;
      if (o.nick && Math.abs(y - nickAt) < end / N / 2 && (snapAt === undefined || nickAt < snapAt - 1.5)) {
        const x = edge[i]!;
        edgeOut.push(x, y - 0.7, x - fl * 0.75, y - 0.1, x - fl * 0.3, y + 0.4, x, y + 0.8);
      } else edgeOut.push(edge[i]!, y);
    }
    let jag: number[] = [];
    const tip: number[] = [];
    if (snapAt !== undefined) {
      const xs = bow(snapAt), wv = width(snapAt);
      jag = [xs + fl * wv * 0.55, snapAt, xs + fl * wv * 0.1, snapAt + 0.8, xs - fl * wv * 0.1, snapAt + 0.15, xs - fl * wv * 0.45, snapAt + 0.7];
    } else {
      // The point: the edge sweeps up into it, the back clipped short (a yelman's false edge).
      tip.push(bow(L) + fl * hw * 0.25, L, bow(L - hw * 0.9) - fl * hw * 0.35, L - hw * 0.9);
    }
    // One outline: up the edge, over the point (or the snap), down the spine.
    const pts: number[] = [...edgeOut, ...(jag.length ? jag : tip)];
    for (let i = spine.length - 2; i >= 0; i -= 2) pts.push(spine[i]!, spine[i + 1]!);
    // Drawn edge-forward toward +x for the right hand; flipped for the left (fl < 0) so both edges face outward.
    const poly = fl > 0 ? pts : (() => { const r: number[] = []; for (let i = pts.length - 2; i >= 0; i -= 2) r.push(pts[i]!, pts[i + 1]!); return r; })();
    k.slab(poly, 0.5, GF.BLADE, [0, 0, 0], [0, 0, 0], { gloss: 0.6 });
    const s = flat(0.27);
    const fuller: number[] = [], lit: number[] = [];
    for (let i = 1; i <= N - 1; i++) {
      const y = ((end - 0.6) * i) / N;
      fuller.push(bow(y) - fl * width(y) * 0.12, y);
      lit.push(bow(y) + fl * width(y) * 0.36, y);
    }
    k.line(fuller, hw * 0.3, GF.BLADE_DARK, s);
    k.line(lit, 0.26, GF.BLADE_LIT, flat(0.28));
    if (jag.length > 0) k.line(jag, 0.3, GT.TORN, flat(0.3));
    if (o.scuffed) k.line([bow(L * 0.32), L * 0.3, bow(L * 0.4) + fl * 0.4, L * 0.37], 0.2, SCRATCH_DARK, flat(0.31));
    if (o.blood) k.decal(smearPoly(bow(end * 0.6) + fl * 0.2, end * 0.62, 0, 1, end * 0.34, hw * 1.4), BLOOD, flat(0.32));
    if ((o.blood ?? 0) >= 2) {
      k.decal(smearPoly(bow(end * 0.25), end * 0.2, 0, 1, end * 0.4, hw * 1.5), BLOOD, flat(0.33));
      k.ball([bow(end * 0.45) + fl * hw * 0.7, end * 0.45, 0.2], 0.4, BLOOD, { detail: 0, hull: 0 });
    }
    // The guard: a short iron bar with langets up the blade, the grip canted forward, a cap pommel.
    k.box([0, -0.2, 0], [2.9, 0.7, 1.0], IRON_M_DARK, { gloss: 0.45 });
    k.box([0, 0.45, 0], [0.9, 1.1, 0.7], IRON_M_DARK, { gloss: 0.45, hull: 0 });
    const g0: V3 = [0, -0.55, 0], g1: V3 = [-fl * 0.7, -3.3, 0];
    k.rod(g0, g1, 0.55, GF.GRIP, { seg: 6 });
    for (const t of [0.35, 0.7]) {
      const p: V3 = [g0[0] + (g1[0] - g0[0]) * t, g0[1] + (g1[1] - g0[1]) * t, 0];
      k.rod([p[0], p[1] - 0.18, 0], [p[0], p[1] + 0.18, 0], 0.64, LEATHER_DARK, { seg: 6, hull: 0 });
    }
    k.ball([-fl * 0.85, -3.7, 0], 0.75, IRON_M_DARK, { detail: 0, gloss: 0.45, s: [1, 0.8, 1] });
  });
}

/**
 * The swordsman's helm: a low iron bowl of riveted plates, a turned-up fur brim, a leather flap at the nape, a tall
 * finial with a small pennon in the owner's colour. Battered, the pennon is torn short and the brim ragged; broken
 * (and since), a hole torn in the near side of the bowl.
 */
export function bowlHelm(k: Kit, c: Look, w: Wear): void {
  const base: V3 = [FACE[0], 36.1, FACE[2] - 0.5];
  const open = helmBroken(w);
  const h = segHelm(k, {
    base, rings: [[0, 4.85], [1.6, 4.75], [3.2, 3.9], [4.4, 2.1], [4.85, 0]], seg: 8, colour: IRON_M, alt: mix(IRON_M, IRON_M_DARK, 0.35), seam: STUD, seamEvery: 2,
    hole: open ? { from: 7, to: 8, j0: 1, j1: 3 } : undefined,
  });
  // The fur brim, turned up round the sides and the back (open over the brow, where a brass band runs), tufted;
  // battered, a piece of it torn off at the near side.
  const ragged = worn(w, 3);
  k.frustum([base[0], 0, base[2]], base[1] - 0.1, base[1] + 1.5, 5.05, 5.45, FUR_G, { seg: 12, sz: 1, arc: [0.85, Math.PI * 2 - 1.7 - (ragged ? 0.9 : 0)] });
  k.frustum([base[0], 0, base[2]], base[1] - 0.1, base[1] + 0.9, 5.0, 4.9, STUD, { seg: 6, sz: 1, arc: [-0.95, 1.9], gloss: 0.55, open: true });
  const fs: Surface = (x, y) => {
    const r = 5.05 + 0.4 * Math.min(1, Math.max(0, (y - base[1] + 0.1) / 1.6)) + 0.08;
    const dx = Math.max(-r * 0.96, Math.min(r * 0.96, x - base[0]));
    const z = Math.sqrt(r * r - dx * dx);
    return { p: [x, y, base[2] + z], n: [dx / r, 0.15, z / r] };
  };
  for (const [i, x] of [[0, -4.75], [1, -4.15], [2, 4.15], [3, 4.75]] as const) {
    if (ragged && x < -4.5) continue;
    k.line([base[0] + x, base[1] + 0.1, base[0] + x * 1.03, base[1] + 1.3], 0.34, i % 2 ? GM.FUR_LIT : GM.FUR_DARK, fs);
  }
  // The leather flap at the nape.
  k.frustum([base[0], 0, base[2]], base[1] - 3.6, base[1] - 0.4, 5.3, 5.0, LEATHER_DARK, { arc: [Math.PI * 0.72, Math.PI * 0.56], seg: 8, sz: 1, gloss: 0.15 });
  // The finial: a brass cup and a tall iron rod, the pennon flying back from it.
  const top = base[1] + 4.85;
  k.ball([base[0], top + 0.1, base[2]], 0.6, STUD, { detail: 0, gloss: 0.6, hull: 0.5 });
  k.rod([base[0], top + 0.3, base[2]], [base[0], top + 6.2, base[2]], 0.28, IRON_M_DARK, { r1: 0.18, seg: 4, gloss: 0.5 });
  k.ball([base[0], top + 6.3, base[2]], 0.35, STUD, { detail: 0, hull: 0, gloss: 0.6 });
  const tail = ragged ? [3.4, -0.7, 2.5, -1.6, 3.2, -2.5, 1.8, -3.4] : [7.2, -1.2, 6.2, -2.3, 7.0, -3.2];
  k.slab([0, 0.2, ...tail, 0, -4.0], 0.25, vivid(c.main), [base[0], top + 6.1, base[2] - 0.05], [0, 0.75, 0], { hull: 0.5 });
  const front = h.facet(0, 0), near = h.facet(7, 1);
  if (worn(w, 1)) { scratches(k, front, [[-0.9, 37.4, 0.6, 36.9]], SCRATCH, 0.22); scratches(k, h.facet(1, 1), [[1.6, 38.6, 2.6, 38.0]], SCRATCH, 0.22); }
  if (worn(w, 2)) { dent(k, front, 0.4, 37.6, 0.6, IRON_M); if (!open) dent(k, near, -2.6, 38.6, 0.5, IRON_M); }
  if (worn(w, 3)) crack(k, h.facet(1, 0), [1.5, 37.8, 2.0, 37.2, 1.7, 36.6], 0.2);
}

/** The Swordsman: a sabre in each hand, iron lamellar over a deel. */
export function mongolSwordsman(k: Kit, { look: c, wear: w }: FootOpts): Shadow {
  stand(k, () => {
    steppeLegs(k, w, { shin: FELT_BOOT, knee: c.dark, boot: FELT_BOOT, tall: 6.4 });
    // The deel's long skirt, split at the near side, its front edge trimmed.
    const ds = skirt(k, w, { colour: c.main, hem: c.dark, pleats: false, y0: 6.9, y1: 12.4, r0: 6.9, r1: 6.3 });
    k.line([1.6, 7.0, 1.9, 12.2], 0.55, c.dark, ds);
    // The lamellar: iron plates laced in rows to the hips, a sash in the owner's colour and a belt.
    shellBody(k, LAMELLAR, GM.LAM_IRON, { gloss: 0.4 });
    const s = bodyFront(LAMELLAR, 0.12);
    lamellae(k, s, -5.6, 5.6, [24.4, 22.4, 20.4, 18.4, 16.4, 14.6], GM.LACE, 1.45, undefined, IRON_M_DARK);
    band(k, LAMELLAR, 13.2, 1.8, vivid(c.main), 0.3);
    belt(k, LAMELLAR, 12.2, LEATHER_DARK, STUD);
    k.slab([-0.6, 0, 0.6, 0, 0.9, -4.6, 0.1, -3.9, -0.6, -4.8], 0.4, vivid(c.main), [-4.8, 12.6, 3.6], [0, -0.6, 0.12]);
    // The deel's collar, crossing to the right.
    k.frustum([0, 0, -0.1], 25.0, 27.0, 5.6, 3.6, c.main, { sz: 0.82, seg: 10 });
    k.line([-1.6, 26.8, 0.6, 25.6, 2.6, 25.2], 0.5, c.dark, bodyFront(LAMELLAR, 0.9));
    if (worn(w, 1)) scratches(k, s, [[2.4, 21.4, 4.0, 22.6], [-4.2, 17.0, -2.8, 18.2]], GM.IRON_LIT, 0.28);
    if (worn(w, 2)) dent(k, s, -3.4, 19.4, 0.9, GM.LAM_IRON);
    if (worn(w, 3)) {
      // A row of plates cut loose, hanging by a lace.
      k.box([3.4, 15.2, SZ * radiusAt(LAMELLAR, 16) + 0.5], [1.4, 2.0, 0.3], IRON_M_DARK, { rot: [0.1, 0.3, -0.5], hull: 0.5 });
      crack(k, s, [-1.0, 23.8, -0.4, 22.0, -1.0, 20.8], 0.24);
    }
    steppeNeck(k);
    // Each arm carries its sabre (a crouch brings them in across the body); both come down together in a strike.
    for (const sd of [-1, 1]) {
      const piece = sd < 0 ? ARM_L : ARM_R, wpiece = sd < 0 ? WEAPON2 : WEAPON;
      k.pivot(piece, [sd * 5.4, H(-15.8), 0], () => {
        // A lamellar flap over the shoulder.
        const sp: V3[] = [[sd * 3.6, 26.7, 1.9], [sd * 7.0, 26.0, 1.3], [sd * 7.9, 22.6, 1.4], [sd * 4.9, 23.0, 2.7]];
        plate(k, sp, GM.LAM_IRON, [sd * 5.2, 24.6, -1.4], { gloss: 0.4 });
        metalEdge(k, [sp[3]!, sp[2]!], 0.2, GM.LACE);
        metalEdge(k, [[sd * 4.3, 24.9, 2.6], [sd * 7.5, 24.3, 1.6]], 0.13, GM.LACE);
        limb(k, [sd * 5.8, 24.6, 0], [sd * 8.6, 21.4, 0.4], [sd * 9.0, 20.8, 1.6], { upper: c.main, lower: c.main, bracer: LEATHER });
        const grip: V3 = [sd * 9.4, H(-12.6), 2.2];
        const dir = unit(grip, [sd * 15.5, H(-25), 2.2]);
        k.pivot(wpiece, grip, () => {
          sabre(k, [grip[0] + dir[0] * 1.6, grip[1] + dir[1] * 1.6, grip[2]], dir, {
            len: 13.6, hw: 1.05, flip: sd,
            nick: sd < 0 ? worn(w, 2) : worn(w, 3), snap: sd > 0 && worn(w, 4) ? 0.45 : undefined, blood: sd < 0 ? w.blood : Math.min(1, w.blood), scuffed: worn(w, 1),
          });
          fist(k, grip, dir, [sd * 0.6, 0, -0.8], 1.0, STEPPE_SKIN);
        }, { axis: TIP_FORWARD });
      });
    }
    steppeFace(k, w, { bare: helmBroken(w), grey: true }, FACE, 3.9);
    bowlHelm(k, c, w);
    bodyBlood(k, s, w);
  });
  return NARROW;
}

// ==== the Defender ====

/** The heavy lamellar: thicker than the swordsman's, to the hips. */
export const HEAVY_LAM: Profile = [[7.0, 10.4], [6.7, 12.4], ...grow(BODY, 0.75, 14)];

/** A layered shoulder guard: a cap over the shoulder and three tiers of lamellar below it, laced in `lace`. */
export function tierGuard(k: Kit, at: V3, side: number, plates: string, lace: string, tiers = 3): void {
  // Each tier an arc of plates round the outside of the arm, a little wider and further out than the one above.
  const arc: [number, number] = side > 0 ? [Math.PI / 2 - 1.45, 2.9] : [-Math.PI / 2 - 1.45, 2.9];
  for (let t = tiers - 1; t >= 0; t--) {
    const y1 = at[1] + 0.6 - t * 1.45, y0 = y1 - 2.0, r1 = 2.35 + t * 0.32, r0 = r1 + 0.75;
    const cx: V3 = [at[0] + side * t * 0.35, 0, at[2]];
    k.frustum(cx, y0, y1, r0, r1, t % 2 ? mix(plates, '#000000', 0.14) : plates, { seg: 8, arc, gloss: 0.4, sz: 1, hull: 0.7, open: true });
    k.frustum(cx, y0 - 0.05, y0 + 0.4, r0 + 0.08, r0 - 0.06, lace, { seg: 8, arc, sz: 1, hull: 0, open: true });
  }
  k.dome([at[0], at[1] + 0.3, at[2]], 2.5, plates, { to: 1.3, seg: 8, s: [1, 0.72, 1.05], gloss: 0.45 });
  k.ball([at[0] + side * 0.2, at[1] + 2.05, at[2] + 0.4], 0.3, STUD, { detail: 0, hull: 0, gloss: 0.6 });
}

/** The ellipsoid the face mask lies on, centred under the helm. */
const MASK_C: V3 = [FACE[0], 34.0, FACE[2] - 0.4];
const MASK_R: V3 = [5.0, 6.2, 5.0];
const maskPoint = (x: number, y: number, lift = 0): V3 => {
  const dx = x / MASK_R[0], dy = (y - MASK_C[1]) / MASK_R[1];
  const z = MASK_R[2] * Math.sqrt(Math.max(0.02, 1 - dx * dx - dy * dy));
  return [x, y, MASK_C[2] + z + lift];
};
const maskSurf = (lift = 0.05): Surface => (x, y) => {
  const p = maskPoint(x, y, lift);
  const n = new Vector3(x / (MASK_R[0] * MASK_R[0]), (y - MASK_C[1]) / (MASK_R[1] * MASK_R[1]), (p[2] - MASK_C[2]) / (MASK_R[2] * MASK_R[2])).normalize();
  return { p, n: [n.x, n.y, n.z] };
};

/**
 * The iron face mask: faceted plates from the brow band to the chin, narrow eye slits under heavy brows, a nose ridge,
 * an embossed brass moustache, a mouth slit and breathing holes. Its wear: scratches, a dent, a crack, blood run from
 * the eye slit while bleeding.
 */
export function faceMask(k: Kit, w: Wear): void {
  const rows: readonly (readonly [number, number])[] = [[36.3, 1.0], [34.4, 1.0], [32.2, 0.86], [30.2, 0.52]];
  const cols = [-4.1, -2.1, 0, 2.1, 4.1];
  const p = (i: number, j: number): V3 => maskPoint(cols[i]! * rows[j]![1], rows[j]![0]);
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < cols.length; i++) {
    plate(k, [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], (i + j) % 2 ? IRON_M : mix(IRON_M, IRON_M_DARK, 0.25), MASK_C, { gloss: 0.5 });
  }
  const s = maskSurf(0.06);
  // Heavy brows, the eye slits under them, the nose ridge.
  for (const sd of [-1, 1]) {
    k.decal([sd * 0.7, 34.75, sd * 2.6, 35.0, sd * 2.75, 34.55, sd * 0.85, 34.35], '#0E0B09', s);
    metalEdge(k, [maskPoint(sd * 0.4, 35.25, 0.15), maskPoint(sd * 1.6, 35.75, 0.15), maskPoint(sd * 3.0, 35.55, 0.15)], 0.3, GM.IRON_LIT);
  }
  k.rod(maskPoint(0, 35.0, 0.1), maskPoint(0, 32.6, 0.55), 0.55, IRON_M, { r1: 0.85, seg: 4, gloss: 0.55, hull: 0.6 });
  // The brass moustache, swept down past the mouth, and the mouth slit; breathing holes on the cheeks.
  for (const sd of [-1, 1]) metalEdge(k, [maskPoint(sd * 0.2, 32.2, 0.2), maskPoint(sd * 1.3, 31.9, 0.2), maskPoint(sd * 1.9, 31.1, 0.15), maskPoint(sd * 2.0, 30.4, 0.12)], 0.3, STUD);
  k.line([-1.0, 31.3, 1.0, 31.3], 0.3, '#0E0B09', s);
  for (const sd of [-1, 1]) for (const [x, y] of [[2.8, 32.7], [3.2, 31.7]] as const) k.decal(ell(sd * x, y, 0.2, 0.2, 4), '#0E0B09', s);
  if (worn(w, 1)) scratches(k, s, [[-3.4, 33.6, -2.2, 32.4], [1.8, 35.9, 3.0, 35.5]], SCRATCH, 0.2);
  if (worn(w, 2)) dent(k, s, 2.6, 33.6, 0.55, GM.BLACK_IRON);
  if (worn(w, 3)) crack(k, s, [-2.6, 36.2, -2.2, 35.2, -2.7, 34.2], 0.2);
  if (w.blood >= 1) smear(k, s, -1.6, 34.4, 0.1, -1, 3.0, 0.9);
}

/**
 * The defender's helm: a tall bowl of iron plates with a brass brow band, a knob on top, a mail aventail round the
 * sides and back, and the face mask hinged at the temples. Broken (and since), the mask is torn off for good: torn
 * hinges at the temples and the bare face under it.
 */
export function maskHelm(k: Kit, w: Wear): void {
  const base: V3 = [FACE[0], 36.0, FACE[2] - 0.4];
  const open = helmBroken(w);
  const h = segHelm(k, {
    base, rings: [[0, 5.05], [2.2, 4.85], [4.6, 3.6], [6.4, 1.5], [7.0, 0]], seg: 8, colour: GM.BLACK_IRON, alt: mix(GM.BLACK_IRON, GM.BLACK_IRON_DARK, 0.45), seam: GM.IRON_LIT, seamEvery: 2,
  });
  k.frustum([base[0], 0, base[2]], base[1] - 0.2, base[1] + 1.1, 5.3, 5.1, STUD, { seg: 16, sz: 1, gloss: 0.55, open: true });
  k.ball([base[0], base[1] + 7.1, base[2]], 0.75, STUD, { detail: 0, gloss: 0.6 });
  // The aventail: mail hanging round the sides and the back onto the shoulders; closed under the mask's chin.
  const arc: [number, number] = open ? [1.0, Math.PI * 2 - 2.0] : [0.55, Math.PI * 2 - 1.1];
  k.frustum([base[0], 0, base[2] - 0.4], 28.4, base[1] + 0.1, 6.2, 5.15, MAIL_M, { arc, seg: 12, sz: 1, gloss: 0.35 });
  k.frustum([base[0], 0, base[2] - 0.4], 28.2, 29.0, 6.3, 6.15, mix(MAIL_M, '#000000', 0.4), { arc, seg: 12, sz: 1, hull: 0 });
  if (!open) faceMask(k, w);
  else for (const sd of [-1, 1]) {
    // The hinges at the temples, torn: a stub of the mask's edge on each.
    const t = maskPoint(sd * 4.1, 35.6, 0.05), b = maskPoint(sd * 4.0, 34.2, 0.05);
    k.box([t[0], (t[1] + b[1]) / 2, t[2]], [0.6, 2.0, 0.7], GM.BLACK_IRON_DARK, { rot: [0, sd * 0.8, 0], hull: 0.5 });
    tornEdge(k, [[t[0] - sd * 0.5, t[1], t[2] + 0.3], [b[0] - sd * 0.8, (t[1] + b[1]) / 2, b[2] + 0.4], [b[0] - sd * 0.4, b[1], b[2] + 0.3]], 0.18);
  }
  const front = h.facet(0, 1), side = h.facet(1, 0);
  if (worn(w, 1)) { scratches(k, side, [[1.6, 38.0, 2.8, 37.4]], SCRATCH, 0.22); scratches(k, front, [[-0.9, 39.4, 0.5, 38.8]], SCRATCH, 0.22); }
  if (worn(w, 2)) { dent(k, front, 0.6, 39.0, 0.55, GM.BLACK_IRON); dent(k, h.facet(7, 0), -2.6, 37.8, 0.5, GM.BLACK_IRON); }
  if (worn(w, 3)) crack(k, side, [2.4, 38.4, 2.9, 37.6, 2.5, 37.0], 0.2);
}

/**
 * The great shield: rawhide stretched on a frame of dark poles and lashed to it, painted solid in the owner's colour
 * (David, 2026-11-30), brass studs, a border and a tamga in the owner's accent over it. Battered, the hide is torn at the top corner and a flap hangs; broken (and since),
 * the lower corner is gone: the near pole snapped, the hide torn ragged, the paint clipped at the break.
 */
export function hideShield(k: Kit, c: Look, w: Wear): void {
  const hw = 8.1, hh = 11.7, arch = 3.0;
  const field = mix(vivid(c.main), GM.HIDE, 0.18), paint = mix(c.accent, GM.HIDE, 0.25);
  const torn = worn(w, 3), broken = worn(w, 4);
  // The outline at an inset: straight sides and bottom, an arched top.
  const outline = (d: number): number[] => {
    const pts: number[] = [-hw + d, -hh + d, hw - d, -hh + d];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      pts.push(Math.cos(a) * (hw - d), hh - arch + Math.sin(a) * (arch - d * 0.4) - d * 0.6);
    }
    return pts;
  };
  // The hide's own outline: torn at the top corner (battered), the lower corner gone (broken).
  const BRK = [-hw - 0.4, 0.8, -hw + 1.8, -0.4, -hw + 2.6, -2.8, -hw + 3.8, -3.6, -hw + 4.4, -6.4, -hw + 5.6, -8.0, -hw + 5.4, -hh - 0.4];
  const hidePoly = (d: number): number[] => {
    let p = outline(d);
    if (torn) {
      // Replace the arch's right shoulder with a ragged tear.
      const keep: number[] = [];
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i]!, y = p[i + 1]!;
        if (x > hw * 0.35 && y > hh - arch - 1.4) continue;
        keep.push(x, y);
        if (i === 2) keep.push(hw - d, hh - arch - 1.6, hw - 1.8, hh - arch - 0.6, hw - 2.6, hh - 1.2, hw * 0.35 - 0.2, hh - 0.9 - d * 0.6);
      }
      p = keep;
    }
    if (broken) {
      // Drop what lies left of and below the break, and close along the break.
      const cut: number[] = [];
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i]!, y = p[i + 1]!;
        if (!(x < -hw + 5.6 && y < 0.8)) cut.push(x, y);
      }
      // The broken outline runs: from the break's foot along the bottom, up the right side, over the arch, down the
      // left side to the break, and back along it.
      p = [-hw + 5.4 + d * 0.3, -hh + d, ...cut, ...BRK.slice(0, -2).map((v, i) => (i % 2 ? v : Math.max(-hw + d, v + d * 0.6)))];
    }
    return p;
  };
  const hide = hidePoly(0.4);
  k.slab(hide, 0.7, field, [0, 0, 0], [0, 0, 0], { hull: 0.6 });
  const s = flat(0.37);
  const keep = (x: number, y: number): boolean => inside(hidePoly(1.0), x, y);
  // Mottling where the paint has worn thin on the hide.
  for (const [x, y, rx, ry] of [[-3.6, 6.2, 1.6, 1.0], [4.4, -5.6, 1.4, 0.9], [-4.8, -7.2, 1.2, 0.8], [3.8, 4.4, 1.0, 0.7]] as const) {
    if (keep(x, y)) k.decal(ell(x, y, rx, ry, 7, 0.4), mix(field, '#000000', 0.22), s);
  }
  // The painted border, inside the frame, and the tamga: a ring over a stem, a fork rising from it.
  const bw = 1.3, b = outline(2.2);
  clippedLine(k, [...b, b[0]!, b[1]!], bw, paint, s, keep);
  const cy = 0.4, R = 2.8;
  const ring: number[] = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; ring.push(Math.cos(a) * R, cy + Math.sin(a) * R); }
  clippedLine(k, ring, 1.4, paint, s, keep);
  clippedLine(k, [0, cy - R, 0, -7.0, -1.6, -8.0], 1.4, paint, s, keep);
  clippedLine(k, [0, -7.0, 1.6, -8.0], 1.4, paint, s, keep);
  clippedLine(k, [0, cy + R, 0, 5.6], 1.4, paint, s, keep);
  clippedLine(k, [-2.6, 7.6, -2.2, 5.6, 0, 4.8, 2.2, 5.6, 2.6, 7.6], 1.4, paint, s, keep);
  if (keep(0, cy)) k.decal(ell(0, cy, 0.9, 0.9, 8), paint, s);
  // Brass studs round the tamga and down the hide.
  const studs: [number, number][] = [[-R - 1.4, cy], [R + 1.4, cy], [-4.6, 8.2], [4.6, 8.2], [-4.6, -7.4], [4.6, -7.4], [-5.4, cy - 4.0], [5.4, cy - 4.0], [-5.4, cy + 4.0], [5.4, cy + 4.0]];
  for (const [x, y] of studs) {
    if (!keep(x, y)) continue;
    k.decal(ell(x, y, 0.4, 0.4, 5), STUD, s);
  }
  // The frame: poles round the edge, standing proud of the hide, lashed at intervals; the near pole snapped when
  // broken, the arch's right end torn loose when battered.
  const z = 0.55, pr = 0.62;
  const o = outline(0);
  const P = (i: number): V3 => [o[i * 2]!, o[i * 2 + 1]!, z];
  const n = o.length / 2;
  const segs: [V3, V3][] = [];
  for (let i = 0; i < n; i++) segs.push([P(i), P((i + 1) % n)]);
  for (const [a, bb] of segs) {
    let a2 = a, b2 = bb;
    // Broken: the bottom pole starts at the break; the left pole stops above it.
    if (broken && a[1] < -hh + 0.1 && bb[1] < -hh + 0.1) a2 = [-hw + 5.4, a[1], z];
    if (broken && a[0] < -hw + 0.1 && bb[0] < -hw + 0.1) b2 = [bb[0], Math.max(bb[1], 0.4), z];
    if (broken && a[0] < -hw + 0.1 && a[1] < 0 && bb[0] < -hw + 0.1) a2 = [a[0], 0.4, z];
    if (broken && b2[1] === -hh && a2[1] === -hh && a2[0] < -hw + 5.4) continue;
    if (torn && a[0] > hw * 0.45 && a[1] > hh - arch - 0.2 && bb[0] > hw * 0.2) continue;
    k.rod(a2, b2, pr, GM.POLE, { seg: 5 });
  }
  // The lashings: dark leather wraps round the poles, and the laces running in to the hide.
  const lash: [number, number, number][] = [[-hw, 6.0, 1], [-hw, -6.0, 1], [hw, 6.0, -1], [hw, 0, -1], [hw, -6.0, -1], [-4.0, -hh, 0], [4.0, -hh, 0], [0, hh, 0]];
  for (const [x, y, dir] of lash) {
    if (broken && x < -hw + 5.6 && y < 0.8) continue;
    if (torn && x > 0 && y > 4) continue;
    const vert = dir !== 0;
    k.rod(vert ? [x, y - 0.35, z] : [x - 0.35, y, z], vert ? [x, y + 0.35, z] : [x + 0.35, y, z], pr + 0.1, LEATHER_DARK, { seg: 5, hull: 0, caps: false });
    const ix = vert ? x + dir * 1.3 : x, iy = vert ? y : y - Math.sign(y) * 1.3;
    k.line([x, y, ix, iy], 0.28, LEATHER_DARK, s);
  }
  if (torn) {
    // The torn corner: a dark ragged edge, a flap of hide hanging from it, the pole's broken end.
    k.line([hw - 0.4, hh - arch - 1.6, hw - 1.8, hh - arch - 0.6, hw - 2.6, hh - 1.2, hw * 0.35 - 0.2, hh - 1.1], 0.35, GT.TORN, flat(0.42));
    k.slab([0, 0, 1.8, 0.2, 1.5, -2.6, 0.6, -3.4, -0.2, -2.0], 0.3, GM.HIDE_DARK, [hw - 2.4, hh - 1.4, 0.6], [0.2, 0, -0.4], { hull: 0.5 });
    k.rod([hw, hh - arch, z], [hw - 0.3, hh - arch + 1.2, z + 0.2], pr, GM.POLE, { r1: 0.2, seg: 5 });
  }
  if (broken) {
    // The break: a dark ragged hide edge, the snapped poles' splintered ends.
    k.line(BRK.map((v, i) => (i % 2 ? v : v + 0.5)), 0.42, GT.TORN, flat(0.42));
    k.rod([-hw, 0.4, z], [-hw + 0.4, -0.8, z + 0.2], pr, GM.POLE, { r1: 0.18, seg: 5 });
    k.rod([-hw + 5.4, -hh, z], [-hw + 4.4, -hh + 0.3, z + 0.2], pr, GM.POLE, { r1: 0.18, seg: 5 });
    crack(k, s, [-1.2, -3.2, -2.4, -4.6, -2.0, -6.0], 0.28);
  }
  if (worn(w, 1)) { dirt(k, s, 2.8, -9.6, 3.4, GM.HIDE); scratches(k, s, [[-5.0, 3.4, -3.2, 4.6], [2.2, -2.6, 4.0, -1.6]], GM.HIDE_LIT, 0.3); }
  if (worn(w, 2)) { dent(k, s, 3.6, 2.6, 1.0, GM.HIDE); dent(k, s, -2.6, -4.2, 0.9, GM.HIDE); }
  if (worn(w, 3)) crack(k, s, [4.6, 6.6, 3.8, 4.8, 4.4, 3.4], 0.3);
  if (w.blood >= 1) smear(k, s, 3.0, 7.4, -0.2, -1, 3.4, 1.3);
  if (heavy(w)) {
    smear(k, s, -3.4, 2.6, 0.3, -1, 3.8, 1.4);
    for (const [x, y, r] of [[5.4, -1.0, 0.4], [-1.2, 9.0, 0.35], [1.4, -6.0, 0.4]] as const) k.decal(ell(x, y, r, r, 6), BLOOD, s);
    k.decal(ell(5.2, -1.3, 0.2, 0.2, 5), BLOOD_LIGHT, flat(0.45));
  }
}

/** The Defender: the great hide shield, the heaviest kit, a masked iron helm. */
export function mongolDefender(k: Kit, { look: c, wear: w }: FootOpts): Shadow {
  const lace = vivid(c.main);
  stand(k, () => {
    steppeLegs(k, w, { shin: FELT_BOOT, knee: GM.BLACK_IRON, boot: FELT_BOOT, tall: 6.2, cop: GM.BLACK_IRON });
    skirt(k, w, { colour: c.main, hem: c.dark, pleats: false, y0: 6.8, y1: 10.6, r0: 7.4, r1: 7.0 });
    // The heavy lamellar to the hips, laced in the owner's colour, a lamellar hem over the deel.
    shellBody(k, HEAVY_LAM, GM.BLACK_IRON, { gloss: 0.4 });
    const s = bodyFront(HEAVY_LAM, 0.12);
    // Only the rows over the chest and the hem show past the shield.
    lamellae(k, s, -6.0, 6.0, [24.8, 22.8, 20.8, 18.8], lace, 1.5, undefined, GM.BLACK_IRON_DARK);
    lamellae(k, s, -6.0, 6.0, [12.8, 10.9], lace, 1.5, undefined, GM.BLACK_IRON_DARK);
    belt(k, HEAVY_LAM, 14.0, LEATHER_DARK, STUD);
    k.frustum([0, 0, -0.2], 25.2, 27.4, 6.0, 4.4, mix(MAIL_M, '#000000', 0.15), { sz: 0.82, seg: 10 });
    if (worn(w, 1)) scratches(k, s, [[2.4, 21.6, 4.2, 22.8]], GM.IRON_LIT, 0.3);
    if (worn(w, 2)) dent(k, s, 3.4, 18.0, 0.9, GM.BLACK_IRON);
    if (worn(w, 3)) crack(k, s, [2.4, 24.4, 3.2, 22.4, 2.6, 21.0], 0.3);
    steppeNeck(k);
    // The free arm: a layered shoulder guard, a deel sleeve, an iron vambrace, a gauntleted fist.
    tierGuard(k, [6.1, 25.6, 0], 1, GM.BLACK_IRON, lace);
    limb(k, [5.8, 24.4, 0], [7.8, 20.6, 0.2], [7.6, 18.6, 2.2], { upper: c.main, lower: c.main, bracer: GM.BLACK_IRON });
    fist(k, [7.5, 17.8, 2.9], [0.2, 0.2, 1], [1, 0, 0], 0.95, LEATHER_DARK);
    if (helmBroken(w)) steppeFace(k, w, { hair: STEPPE_HAIR }, FACE, 3.9);
    maskHelm(k, w);
    // The shield arm behind the great shield, which covers him from chin to ankle.
    k.pivot(SHIELD, [-2.75, H(-17), 3.0], () => {
      tierGuard(k, [-6.1, 25.6, 0], -1, GM.BLACK_IRON, lace, 2);
      // The arm is behind the shield: no vambrace drawn.
      limb(k, [-5.8, 24.4, 0], [-7.4, 20.6, 1.6], [-4.4, 18.4, 3.6], { upper: c.main, lower: GM.BLACK_IRON });
      k.frame([-2.75, H(-8.7) + (2.4 * SQUASH) / COS_E, 8.4], [-0.22, 0, 0], () => hideShield(k, c, w));
    }, { axis: TIP_FORWARD });
    if (w.blood >= 1) groundDrops(k, 6.5, 8, true, w.blood >= 2);
  });
  return NARROW;
}
