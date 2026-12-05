// Six seats, 1 against 5, in 3D: how long the 3D board takes to appear, a zoomed-out shot, and how long the five AI
// turns of the first rounds take in the browser. Run after `vite build` with GITHUB_PAGES_BASE=/warbanners/:
//   npx tsx scripts/six3d-shots.ts [out dir] [cpu slowdown]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { frames, openApp } from '../src/browser/harness';

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/six3d';
const slow = Number(process.argv[3] ?? 1);
mkdirSync(out, { recursive: true });
const app = await openApp('', { width: 412, height: 915, webgl: true, scale: 2 });
try {
  const { page } = app;
  if (slow > 1) { const s = await page.context().newCDPSession(page); await s.send('Emulation.setCPUThrottlingRate', { rate: slow }); }
  await page.getByTestId('new-match').tap();
  await page.getByTestId('players-6').tap();
  await page.getByTestId('teams-oneVsAll').tap();
  await page.getByTestId('start').tap();
  const ready = page.getByTestId('ready');
  if (await ready.isVisible({ timeout: 3000 }).catch(() => false)) await ready.tap();
  await page.getByTestId('match').waitFor();
  await page.keyboard.press('Escape');
  await page.getByTestId('open-menu').tap();
  await page.getByTestId('toggle-terrain3d').tap();
  await page.getByTestId('close-sheet').tap();
  const t0 = Date.now();
  await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 120_000 });
  console.log('3D on after', Date.now() - t0, 'ms');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, 'start-3d.png') });
  for (let i = 0; i < 6; i++) { await page.mouse.move(206, 450); await page.mouse.wheel(0, 240); await frames(page); }
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, 'zoomed-out-3d.png') });
  for (let round = 1; round <= 4; round++) {
    const t = Date.now();
    await page.getByTestId('end-turn').tap();
    const anyway = page.getByRole('button', { name: /end turn/i }).nth(1);
    if (await anyway.isVisible({ timeout: 400 }).catch(() => false)) await anyway.tap();
    await page.waitForFunction((n) => document.querySelector('[data-testid="turn"]')?.textContent?.endsWith(` ${n}`) === true && document.querySelector('[data-testid="thinking"]') === null, round + 1, { timeout: 300_000, polling: 200 });
    await page.waitForTimeout(300);
    console.log('round', round, 'AI turns took', Date.now() - t, 'ms');
  }
  await page.screenshot({ path: join(out, 'round5-3d.png') });
} finally { await app.close(); }
