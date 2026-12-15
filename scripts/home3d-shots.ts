// Home's board strip in the 3D look (David, 2026-12-15): the nine tiles of the old svg strip (a Spartan capital and
// Hoplite, a Mongol town and Horse Archer, mountain, orchard, forest, two waters) on a real board, shot in 3D, and
// Home before and after with the shot in place of the strip. With ISLAND=1 only those tiles exist: the shot is cut out
// of the unexplored ground round it, given tile sides under its bottom edge, trimmed and kept as home-strip.webp (the
// picture src/ui/art/home-strip.webp is, made with ISLAND=1 SCALE=3 DEPTH=36 ZOOMS=3). Helpers copied from
// cities3d-shots.ts. Run after `GITHUB_PAGES_BASE=/warbanners/ npx vite build`, with the same GITHUB_PAGES_BASE:
//   npx tsx scripts/home3d-shots.ts [out dir] [build dir]
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newRecord } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { writeSave } from '../src/app/saves';
import { createMatch, freshDeeds, hashState, maxHpOf, momentumStart } from '../src/engine';
import type { PlayerId, Unit, UnitTypeId } from '../src/engine';
import type { City, HexKey, MatchState, Tile } from '../src/engine';
import { deselect, frames, openApp, tapTile } from '../src/browser/harness';

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/home3d';
const outDir = process.argv[3];
mkdirSync(out, { recursive: true });

function saveOf(state: MatchState, name: string): [string, string][] {
  const all = Object.keys(state.tiles).sort();
  for (const p of state.players) p.explored = all;
  const base = newRecord(name, { seed: 7, factions: ['spartans', 'mongols'] }, ['Ann', 'Ben'], 1_000_000);
  const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
  const map = new Map<string, string>();
  writeSave({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } }, record, state);
  return [...map.entries()];
}

const hexLen = ([q, r]: [number, number]): number => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

async function open(entries: [string, string][], width: number, height: number, scale?: number) {
  const app = await openApp('', {
    width, height, webgl: true, ...(outDir !== undefined ? { outDir } : {}), ...(scale !== undefined ? { scale } : {}),
    beforeOpen: (c) => { void c.addInitScript((items: [string, string][]) => { for (const [k, v] of items) localStorage.setItem(k, v); }, entries); },
  });
  const { page } = app;
  // Stills are taken with reduced motion, so the board is not redrawing 20 times a second under SwiftShader while the
  // screenshot waits for a frame; the flicker frames turn motion back on.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(120_000);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('page:', m.text().slice(0, 400)); });
  await page.getByTestId('continue').tap();
  await page.getByTestId('ready').tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
  await page.keyboard.press('Escape');
  return app;
}
type Page = Awaited<ReturnType<typeof openApp>>['page'];
async function toggle(page: Page): Promise<void> {
  await page.getByTestId('open-menu').tap();
  await page.getByTestId('toggle-terrain3d').tap();
  await page.getByTestId('close-sheet').tap();
  await frames(page);
}
async function on3d(page: Page): Promise<void> {
  await toggle(page);
  await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(800);
  await frames(page);
}
async function centreOf(page: Page, k: HexKey): Promise<{ x: number; y: number } | null> {
  const b = await page.locator(`[data-centre="${k}"]`).boundingBox();
  return b === null ? null : { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** Drag the board so tile k sits at (x, y) on screen. */
async function bring(page: Page, k: HexKey, x: number, y: number): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const c = await centreOf(page, k);
    if (c === null) return;
    if (Math.hypot(c.x - x, c.y - y) < 3) return;
    const sx = Math.min(Math.max(c.x, 40), x * 2 - 40), sy = Math.min(Math.max(c.y, 140), y * 2 - 40);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + (x - c.x) / 2, sy + (y - c.y) / 2, { steps: 4 });
    await page.mouse.move(sx + (x - c.x), sy + (y - c.y), { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(250);
    await frames(page);
  }
}
async function zoom(page: Page, steps: number): Promise<void> {
  const box = await page.getByTestId('board-slot').boundingBox();
  if (box === null) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < Math.abs(steps); i++) { await page.mouse.wheel(0, steps > 0 ? -120 : 120); await frames(page); }
  await page.waitForTimeout(300);
}



// The Home strip's nine tiles (HomeScene.tsx), around the map's middle.
const state = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
for (const p of state.players) p.explored = Object.keys(state.tiles);
state.cities.find((c) => c.owner === 0)!.radius = 30;
const [mq, mr] = [Number(process.env.MQ ?? 0), Number(process.env.MR ?? 0)];
const at = (q: number, r: number): HexKey => `${mq + q},${mr + r}`;
const plain = { resource: null, building: null, harvested: false, road: false, village: false, treasure: false, cityId: null } as const;
for (const [k, t] of Object.entries(state.tiles)) {
  const [q, r] = k.split(',').map(Number) as [number, number];
  if (hexLen([q - mq, r - mr]) <= Number(process.env.CLEAR ?? 6) && !state.cities.some((c) => c.pos === k)) state.tiles[k] = { ...t, ...plain, terrain: 'field' };
}
state.units = state.units.filter((u) => hexLen(u.pos.split(',').map(Number).map((v, i) => v - (i === 0 ? mq : mr)) as [number, number]) > 5);
if (process.env.ISLAND === '1') {
  const keep = new Set([at(-2, 0), at(-1, 0), at(0, 0), at(1, 0), at(2, 0), at(-2, 1), at(-1, 1), at(0, 1), at(1, 1), ...state.cities.map((c) => c.pos)]);
  for (const k of Object.keys(state.tiles)) if (!keep.has(k)) delete state.tiles[k];
  for (const p of state.players) p.explored = Object.keys(state.tiles);
}
const set = (k: HexKey, tile: Partial<Tile>): void => { state.tiles[k] = { ...state.tiles[k]!, ...tile }; };
set(at(-2, 0), { terrain: 'water' });
set(at(-1, 0), { terrain: 'mountain' });
set(at(1, 0), { terrain: 'forest' });
set(at(-1, 1), { resource: 'orchard' });
set(at(0, 1), { terrain: 'water' });
let id = Math.max(...state.cities.map((c) => c.id)) + 1;
const city = (k: HexKey, c: Partial<City>): void => {
  const full: City = { id: id++, pos: k, owner: 0, capital: false, level: 1, growth: 0, radius: 1, walls: false, market: false,
    incomeBonus: 0, capacityBonus: 0, pendingRewards: [], linked: true, ...c };
  state.cities.push(full);
  state.tiles[k]!.cityId = full.id;
};
city(at(0, 0), { owner: 0, level: Number(process.env.SPL ?? 2), capital: true });
city(at(2, 0), { owner: 1, level: Number(process.env.MOL ?? 1) });
// Both with a full turn left: a unit with nothing left to do is drawn darker (spent).
// (Built here: the app reaches the engine only through its index, and spawnUnit is not in it.)
const unit = (type: UnitTypeId, owner: PlayerId, pos: HexKey): void => {
  const u: Unit = {
    id: state.nextUnitId++, type, owner, pos, hp: 0, mp: 4, bonusMp: 0, attacks: 1, home: null, enteredTurn: state.stamp,
    moved: false, acted: false, rested: false, taunted: false, blinded: false, lure: null, fresh: false, deeds: freshDeeds(),
    heroTraits: [], item: null, itemTurn: null, hunkered: false, momentum: momentumStart(type), turnEnded: false,
  };
  u.hp = maxHpOf(u);
  state.units.push(u);
};
unit('hoplite', 0, at(-2, 1));
unit('horseArcher', 1, at(1, 1));

const W = 412, H = 915;
const SCALE = Number(process.env.SCALE ?? 2);
const app = await open(saveOf(state, 'home3d'), W, H, SCALE);
try {
  const { page } = app;
  await on3d(page);
  await deselect(page);
  await page.keyboard.press('Escape');
  if (process.env.BANNERS !== '1') await page.addStyleTag({ content: '.banner-place { display: none !important; }' });
  await frames(page);
  const Y = 400;
  await bring(page, at(0, 0), W / 2, Y);
  for (const z of (process.env.ZOOMS ?? '0,1,2').split(',').map(Number)) {
    if (z > 0) await zoom(page, 1);
    await bring(page, at(0, 0), W / 2, Y);
    for (let i = 0; i < 4 && (await page.locator('[data-testid="selection"]').count()) > 0; i++) { await tapTile(page, at(0, 0)); await frames(page); }
    await bring(page, at(0, 0), W / 2, Y);
    await page.waitForTimeout(600);
    await frames(page);
    await page.screenshot({ path: join(out, `board-z${z}.png`) });
    const sh = Number(process.env.STRIP ?? 190);
    await page.screenshot({ path: join(out, `strip${process.env.ISLAND === '1' ? '-island' : ''}-z${z}.png`), clip: { x: 0, y: Y - sh * 0.55, width: W, height: sh } });
    console.log('selection cards', await page.locator('[data-testid="selection"]').count(), 'marks', await page.locator('[data-mark]').count());
    await page.addStyleTag({ content: '[data-testid="board-units3d"] { visibility: hidden !important; }' });
    await frames(page);
    await page.screenshot({ path: join(out, `ground${process.env.ISLAND === '1' ? '-island' : ''}-z${z}.png`), clip: { x: 0, y: Y - sh * 0.55, width: W, height: sh } });
    await page.addStyleTag({ content: '[data-testid="board-units3d"] { visibility: visible !important; }' });
    await frames(page);
  }
} finally { await app.close(); }

// Before: Home as it is today; after: the same Home with the 3D strip in place of the svg strip.
{
  const app = await openApp('', { width: W, height: H, ...(outDir !== undefined ? { outDir } : {}), scale: 2 });
  try {
    const { page } = app;
    await page.locator('.home-scene').waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(out, 'home-before.png') });
    const z = process.env.PICK ?? '3';
    const src = `data:image/png;base64,${readFileSync(join(out, `strip${process.env.ISLAND === '1' ? '-island' : ''}-z${z}.png`)).toString('base64')}`;
    const island = process.env.ISLAND === '1';
    await page.evaluate('window.__name = (f) => f');
    const groundSrc = `data:image/png;base64,${readFileSync(join(out, `ground${process.env.ISLAND === '1' ? '-island' : ''}-z${z}.png`)).toString('base64')}`;
    await page.evaluate(async ({ src, island, groundSrc, depth }) => {
      if (island) {
        // Cut the tiles out of the grey unexplored ground round them (flood from the edges through light grey), then
        // give them sides: the ground-only shot, cut the same way, drawn darker a few pixels lower under the full one.
        const cut = async (url: string): Promise<HTMLCanvasElement> => {
          const im = new Image(); im.src = url; await im.decode();
          const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
          const cx = cv.getContext('2d')!; cx.drawImage(im, 0, 0);
          const d = cx.getImageData(0, 0, cv.width, cv.height); const W = cv.width, H = cv.height, p = d.data;
          const seen = new Uint8Array(W * H); const q: number[] = [];
          for (let x = 0; x < W; x++) q.push(x, (H - 1) * W + x);
          for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
          while (q.length > 0) {
            const j = q.pop()!; if (seen[j] === 1) continue; seen[j] = 1;
            const r = p[j * 4]!, g = p[j * 4 + 1]!, b = p[j * 4 + 2]!;
            // Only the unexplored ground's cool grey and its grid lines (a touch bluer than red, never cream or white):
            // a looser test ran on through the water tiles' pale shores and opened gaps between tiles (David).
            if (!(r >= 186 && r <= 238 && b - r >= 4 && b - r <= 18 && g >= r && g <= b)) continue;
            p[j * 4 + 3] = 0;
            const x = j % W, y = (j - x) / W;
            if (x > 0) q.push(j - 1); if (x < W - 1) q.push(j + 1); if (y > 0) q.push(j - W); if (y < H - 1) q.push(j + W);
          }
          cx.putImageData(d, 0, 0);
          return cv;
        };
        const full = await cut(src); const ground = await cut(groundSrc);
        const D = depth;
        const out = document.createElement('canvas'); out.width = full.width; out.height = full.height + D;
        const ox = out.getContext('2d')!;
        // Sides: under each column's lowest ground pixel, the ground's own colour there, darker going down (a slab).
        const gd = ground.getContext('2d')!.getImageData(0, 0, ground.width, ground.height);
        const sd = ox.createImageData(out.width, out.height);
        const GW = ground.width, GH = ground.height;
        // Each column's lowest ground pixel and the ground colour a little above it (clear of a border line), then the
        // colours smoothed along the edge so the sides read as flat faces, not streaks.
        const yb = new Int32Array(GW).fill(-1); const col = new Float32Array(GW * 3);
        for (let x = 0; x < GW; x++) {
          for (let y = GH - 1; y >= 0; y--) if (gd.data[(y * GW + x) * 4 + 3]! > 200) { yb[x] = y; break; }
          if (yb[x]! < 20) { yb[x] = -1; continue; }
          for (let k = 10; k < 18; k++) { const i = ((yb[x]! - k) * GW + x) * 4; col[x * 3] = col[x * 3]! + gd.data[i]! / 8; col[x * 3 + 1] = col[x * 3 + 1]! + gd.data[i + 1]! / 8; col[x * 3 + 2] = col[x * 3 + 2]! + gd.data[i + 2]! / 8; }
        }
        const R = 14;
        for (let x = 0; x < GW; x++) {
          if (yb[x]! < 0) continue;
          let r = 0, g = 0, b = 0, n = 0;
          for (let j = Math.max(0, x - R); j <= Math.min(GW - 1, x + R); j++) if (yb[j]! >= 0 && Math.abs(yb[j]! - yb[x]!) < 30) { r += col[j * 3]!; g += col[j * 3 + 1]!; b += col[j * 3 + 2]!; n++; }
          r /= n; g /= n; b /= n;
          for (let k = 0; k <= D; k++) {
            const f = k === D ? 0.45 : 0.72 - 0.16 * (k / D);
            const i = ((yb[x]! + k) * out.width + x) * 4;
            sd.data[i] = r * f; sd.data[i + 1] = g * f; sd.data[i + 2] = b * f; sd.data[i + 3] = 255;
          }
        }
        ox.putImageData(sd, 0, 0);
        ox.drawImage(full, 0, 0);
        // Trim to the island and keep a webp of it: the picture Home shows (src/ui/art/home-strip.webp).
        const od = ox.getImageData(0, 0, out.width, out.height).data;
        let x0 = out.width, y0 = out.height, x1 = 0, y1 = 0;
        for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) if (od[(y * out.width + x) * 4 + 3]! > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const trim = document.createElement('canvas'); trim.width = x1 - x0 + 1; trim.height = y1 - y0 + 1;
        trim.getContext('2d')!.drawImage(out, -x0, -y0);
        (window as unknown as { strip: string }).strip = trim.toDataURL('image/webp', 0.88);
        src = out.toDataURL('image/png');
      }
      const svg = document.querySelector('.home-scene')!;
      const img = document.createElement('img');
      img.src = src;
      img.className = svg.getAttribute('class')!;
      const cs = getComputedStyle(svg);
      img.style.cssText = `display:block;width:${svg.getBoundingClientRect().width}px;margin-left:${cs.marginLeft};margin-right:${cs.marginRight};height:auto;object-fit:cover;-webkit-mask-image:linear-gradient(to bottom, transparent 0, #000 28%, #000 80%, transparent 100%);mask-image:linear-gradient(to bottom, transparent 0, #000 28%, #000 80%, transparent 100%)`;
      if (island) img.style.maskImage = img.style.webkitMaskImage = 'none';
      svg.replaceWith(img);
    }, { src, island, groundSrc, depth: Number(process.env.DEPTH ?? 24) });
    if (island) {
      const strip = await page.evaluate(() => (window as unknown as { strip: string }).strip);
      (await import('node:fs')).writeFileSync(join(out, 'home-strip.webp'), Buffer.from(strip.split(',')[1]!, 'base64'));
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `home-after${process.env.ISLAND === '1' ? '-island' : ''}.png`) });
  } finally { await app.close(); }
}
console.log('wrote', out);
