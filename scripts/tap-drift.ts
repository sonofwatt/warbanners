// Whether a tap on a button in the selection card still counts when the finger drifts a little while it is down, as
// it does on a phone. Taps the first button in the card of seed 7's capital with a drift of n css px up, or sideways, and reports
// whether the button saw the click. Run: GITHUB_PAGES_BASE=/warbanners/ npx tsx scripts/tap-drift.ts
import { openApp, tapTile } from '../src/browser/harness';

const { page, context, close } = await openApp('?seed=7', { outDir: 'dist-perf' });
try {
  await page.getByTestId('new-match').tap();
  await page.getByTestId('start').tap();
  await page.getByTestId('ready').tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
  await tapTile(page, '-2,5');
  await tapTile(page, '0,3');
  await page.waitForTimeout(800);
  await tapTile(page, '-2,5');
  const btn = page.locator('[data-testid="selection"] .card-peek button:not(:disabled)').first();
  await btn.waitFor();
  console.log('button', await btn.getAttribute('data-testid'), 'in card-peek:', await btn.evaluate((el) => el.closest('.card-peek') !== null));
  const cdp = await context.newCDPSession(page);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number): Promise<void> => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1, id: 1 }] });
  };
  for (const [dx, dy] of [[0, 0], [0, -3], [0, -5], [0, -7], [0, -9], [0, 7], [4, 0], [8, 0], [12, 0]] as const) {
    await page.waitForTimeout(400);
    // A fake handler: count the clicks the button itself receives, and keep the real one from firing.
    await btn.evaluate((el) => { (window as unknown as { hits: number }).hits = 0; el.addEventListener('click', (e) => { (window as unknown as { hits: number }).hits++; e.stopImmediatePropagation(); }, { capture: true, once: true }); });
    const b = (await btn.boundingBox())!;
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await touch('touchStart', x, y);
    for (let i = 1; i <= 4; i++) await touch('touchMove', x + (dx * i) / 4, y + (dy * i) / 4);
    await touch('touchEnd', x + dx, y + dy);
    await page.waitForTimeout(250);
    const hits = await page.evaluate(() => (window as unknown as { hits: number }).hits);
    const sheet = await page.getByTestId('selection').getAttribute('data-sheet');
    console.log(`drift x ${dx} y ${dy}: ${hits > 0 ? 'tap counted' : 'TAP LOST'} (card ${sheet})`);
    if (sheet !== 'collapsed') { await page.getByTestId('sheet-handle').tap(); await page.waitForTimeout(400); }
  }
} finally {
  await close();
}
