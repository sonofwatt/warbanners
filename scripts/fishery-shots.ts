// rules 12: shots of a Fishery's fishing boat on a phone in the 3D look. The save is built from the engine (seed 7,
// Spartans against Mongols): a fish tile beside the player's capital with a Fishery on it, and an unbuilt fish tile
// beside it to compare, then the built app is opened from it at 412 x 915 with WebGL. Shots: the board at the default
// zoom, the boat close up (and a crop of it), the boat a moment later (it bobs), and the same tiles in the 2D look.
// With --2d it stays in the 2D look and shoots the board at the default zoom, the boat close up and a crop of it.
// Run (after a build with GITHUB_PAGES_BASE=/warbanners/): GITHUB_PAGES_BASE=/warbanners/ npx tsx scripts/fishery-shots.ts [--2d] [out dir]
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { newRecord } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { writeSave } from '../src/app/saves';
import { createMatch, hashState, key, neighbors, parseKey, range } from '../src/engine';
import type { HexKey } from '../src/engine';
import { cameraStill, frames, openApp } from '../src/browser/harness';

const flat = process.argv.includes('--2d');
const out = process.argv.slice(2).find((a) => a !== '--2d') ?? (flat ? 'docs/superpowers/plans/shots/boat2d' : 'docs/superpowers/plans/shots/fishery');
mkdirSync(out, { recursive: true });

const s = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
const city = s.cities.find((c) => c.owner === 0)!;
const capital = parseKey(city.pos);
const taken = new Set<HexKey>([...s.units.map((u) => u.pos), ...s.cities.map((c) => c.pos)]);
// The boat's tile: a free tile beside the capital, in its territory, with a free neighbour also beside the capital for
// the unbuilt fish (both picked from the engine's own neighbours, in the board's order).
const ring = neighbors(capital).map(key).filter((k) => s.tiles[k] !== undefined && !taken.has(k));
let boatAt: HexKey | null = null, fishAt: HexKey | null = null;
for (const a of ring) {
  const b = neighbors(parseKey(a)).map(key).find((k) => k !== a && ring.includes(k));
  if (b !== undefined && boatAt === null) { boatAt = a; fishAt = b; }
}
if (boatAt === null || fishAt === null) throw new Error('no room by the capital');
s.tiles[boatAt] = { ...s.tiles[boatAt]!, terrain: 'water', resource: 'fish', building: 'fishery', harvested: false, road: false, village: false, treasure: false };
s.tiles[fishAt] = { ...s.tiles[fishAt]!, terrain: 'water', resource: 'fish', building: null, harvested: false, road: false, village: false, treasure: false };
const p0 = s.players[0]!;
for (const t of ['fishing', 'boats'] as const) if (!p0.techs.includes(t)) p0.techs.push(t);
p0.explored = [...new Set([...p0.explored, ...range(capital, 4).map(key).filter((k) => s.tiles[k] !== undefined)])].sort();
console.log(`capital ${city.pos}, fishery ${boatAt}, fish ${fishAt}`);

const settings = { seed: 7, factions: ['spartans', 'mongols'] as ['spartans', 'mongols'] };
const record: MatchRecord = { ...newRecord('fishery', settings, ['Ann', 'Ben'], 1_000_000), snapshot: { count: 0, hash: hashState(s), state: s } };
const map = new Map<string, string>();
if (!writeSave({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } }, record, s).saved) throw new Error('not saved');
const entries = [...map.entries()];

async function centreOf(page: Page, k: HexKey): Promise<{ x: number; y: number } | null> {
  const b = await page.locator(`[data-centre="${k}"]`).boundingBox();
  return b === null ? null : { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function bring(page: Page, k: HexKey, x: number, y: number): Promise<void> {
  for (let i = 0; i < 5; i++) {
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
function crop(src: string, dst: string, box: { x: number; y: number; w: number; h: number }, dpr: number): void {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', `crop=${Math.round(box.w * dpr)}:${Math.round(box.h * dpr)}:${Math.round(box.x * dpr)}:${Math.round(box.y * dpr)}`, dst]);
}

const { page, close } = await openApp('', {
  width: 412, height: 915, webgl: !flat,
  beforeOpen: (c) => {
    void c.addInitScript((items: [string, string][]) => {
      try { for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch { /* none */ }
    }, entries);
  },
});
try {
  page.on('pageerror', (e) => console.error(e));
  await page.getByTestId('continue').tap();
  await page.getByTestId('ready').tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-unit]').first().waitFor({ state: 'attached' });
  if (flat) {
    await frames(page);
    await cameraStill(page);
    const dpr = await page.evaluate(() => window.devicePixelRatio);
    const shot = async (name: string): Promise<string> => { const path = join(out, name); await page.screenshot({ path }); console.log(path); return path; };
    await bring(page, boatAt, 206, 430);
    await cameraStill(page);
    await shot('boat2d-board.png');
    await zoom(page, 9);
    await bring(page, boatAt, 206, 430);
    await cameraStill(page);
    await frames(page);
    const close1 = await shot('boat2d-close.png');
    const c = (await centreOf(page, boatAt))!;
    const near = (await centreOf(page, fishAt))!;
    const step = Math.hypot(near.x - c.x, near.y - c.y);
    const box = { x: Math.max(0, c.x - step * 1.1), y: Math.max(0, c.y - step * 1.0), w: step * 2.2, h: step * 1.6 };
    crop(close1, join(out, 'boat2d-crop.png'), box, dpr);
    console.log(join(out, 'boat2d-crop.png'));
    await close();
    process.exit(0);
  }
  await page.getByTestId('open-menu').tap();
  await page.getByTestId('toggle-terrain3d').tap();
  await page.getByTestId('close-sheet').tap();
  await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 60_000 });
  await frames(page);
  await cameraStill(page);
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const shot = async (name: string): Promise<string> => { const path = join(out, name); await page.screenshot({ path }); console.log(path); return path; };

  await shot('fishery-board.png');
  await bring(page, boatAt, 206, 430);
  await zoom(page, 9);
  await bring(page, boatAt, 206, 430);
  await cameraStill(page);
  await frames(page);
  const close1 = await shot('fishery-close.png');
  const c = (await centreOf(page, boatAt))!;
  const near = (await centreOf(page, fishAt))!;
  const step = Math.hypot(near.x - c.x, near.y - c.y);
  const box = { x: Math.max(0, c.x - step * 1.1), y: Math.max(0, c.y - step * 1.0), w: step * 2.2, h: step * 1.6 };
  crop(close1, join(out, 'fishery-boat-crop.png'), box, dpr);
  console.log(join(out, 'fishery-boat-crop.png'));
  await page.waitForTimeout(1400);
  await frames(page);
  const close2 = await shot('fishery-close-later.png');
  crop(close2, join(out, 'fishery-boat-crop-later.png'), box, dpr);
  console.log(join(out, 'fishery-boat-crop-later.png'));
  // The 2D look: the same tiles with the 2D boat.
  await page.getByTestId('open-menu').tap();
  await page.getByTestId('toggle-terrain3d').tap();
  await page.getByTestId('close-sheet').tap();
  await page.locator('[data-terrain3d="on"]').waitFor({ state: 'detached', timeout: 60_000 });
  await frames(page);
  await cameraStill(page);
  await shot('fishery-2d-close.png');
} finally {
  await close();
}
