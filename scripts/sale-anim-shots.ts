// Frames of a sale (rules 18): the unit fading and its coin floating up, in the 3D look and the SVG one. Run after
// `vite build`, with the same GITHUB_PAGES_BASE: npx tsx scripts/sale-anim-shots.ts <out dir>
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { newRecord } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { writeSave } from '../src/app/saves';
import { UNITS, createMatch, hashState } from '../src/engine';
import { frames, openApp } from '../src/browser/harness';

const state = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
const cap = state.cities.find((c) => c.owner === 0)!;
const seller = state.units.find((u) => u.owner === 0)!;
state.units = state.units.filter((u) => u.owner !== 0 || u === seller);
const [q, r] = cap.pos.split(',').map(Number) as [number, number];
const spot = ([[1, 0], [0, 1], [1, -1], [0, -1], [-1, 0], [-1, 1]] as const).map(([a, b]) => [q + a, r + b] as const)
  .find(([a, b]) => state.tiles[`${a},${b}`]?.terrain === 'field')!;
const at = `${spot[0]},${spot[1]}`;
Object.assign(seller, { type: 'knight', pos: at, hp: UNITS.knight.hp, mp: 2 * UNITS.knight.move });
const base = newRecord('sale', { seed: 7, factions: ['spartans', 'mongols'] }, ['Ann', 'Ben'], 1_000_000);
const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
const kv = new Map<string, string>();
writeSave({ getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => { kv.set(k, v); }, removeItem: (k) => { kv.delete(k); } }, record, state);
const out = process.argv[2] ?? 'docs/superpowers/plans/shots/sale';
mkdirSync(out, { recursive: true });
for (const look of ['3d', 'svg'] as const) {
  const entries: [string, string][] = [...kv.entries(), ['warbanners.terrain3d', look === '3d' ? '1' : '0']];
  const app = await openApp('', {
    webgl: true, scale: 2,
    beforeOpen: (c) => { void c.addInitScript((items: [string, string][]) => { for (const [k, v] of items) localStorage.setItem(k, v); }, entries); },
  });
  try {
    const { page } = app;
    await page.getByTestId('continue').tap();
    await page.getByTestId('ready').tap();
    await page.getByTestId('match').waitFor();
    if (look === '3d') await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 60_000 });
    await page.keyboard.press('Escape');
    await page.getByTestId('next-unit').tap();
    await page.getByTestId('cmd-sell').tap();
    await page.addStyleTag({ content: '.fx-fall, .fx-coin, .fx-coin-face { animation-duration: 600s !important; }' });
    await page.waitForTimeout(800);
    const shoot = async (name: string): Promise<void> => {
      const b = (await page.locator(`[data-centre="${at}"]`).boundingBox())!;
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.screenshot({ path: join(out, `${look}-${name}.png`), clip: { x: x - 75, y: y - 110, width: 150, height: 160 } });
    };
    await shoot('0-before');
    await page.getByTestId('cmd-sell-confirm').tap();
    await page.locator('.fx-coin').waitFor({ state: 'attached' });
    for (const t of [10, 30, 50, 70, 90]) {
      await page.evaluate((share) => {
        for (const a of document.getAnimations()) {
          const el = (a.effect as KeyframeEffect | null)?.target;
          if (el instanceof Element && el.matches('.fx-fall, .fx-coin, .fx-coin-face')) a.currentTime = 6000 * share;
        }
      }, t);
      await frames(page); await page.waitForTimeout(500);
      await shoot(String(t));
    }
  } finally { await app.close(); }
}
console.log('wrote', out);
