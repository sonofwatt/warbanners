import type { Page } from 'playwright';
import { describe, expect, test } from 'vitest';
import { APP_VERSION } from '../version';
import { deselect, frames, openApp, tapTile } from './harness';

// The game in WebKit, Safari's engine, on Playwright's iPhone and iPad profiles: Home with the iPhone install hint,
// a hot-seat turn played by touch, and the 3D terrain drawing on its canvas. Every other browser suite runs in
// Chromium. WebKit on Linux is close to Safari but not the same (above all for WebGL), so this catches layout, touch
// and script problems; it does not stand in for a real iPhone. Seed 7: Player 1's scout (unit 0) on the capital at
// -2,5 can use its whole move going to 0,3.

const DEVICES = ['iPhone 15', 'iPad (gen 11)', 'iPad (gen 11) landscape'] as const;

/** The share of the board slot's pixels that are not the sea, with the svg board hidden: what the 3D canvas draws. */
async function landShare(page: Page): Promise<number> {
  await page.locator('svg.board').evaluate((el) => { (el as SVGElement).style.visibility = 'hidden'; });
  await frames(page);
  const png = await page.getByTestId('board-slot').screenshot();
  await page.locator('svg.board').evaluate((el) => { (el as SVGElement).style.visibility = ''; });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0, land = 0;
    for (let i = 0; i < d.length; i += 4 * 5) {
      n++;
      if (Math.abs(d[i]! - 0x3e) + Math.abs(d[i + 1]! - 0x80) + Math.abs(d[i + 2]! - 0xae) > 30) land++;
    }
    return land / n;
  }, png.toString('base64'));
}

/** Nothing of the page sticks out past the screen's sides, so it never scrolls sideways. */
const noSideScroll = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

describe.runIf(process.env.BROWSER === '1')('in WebKit on an iPhone and an iPad', () => {
  for (const device of DEVICES) {
    test(`${device}: Home, a turn by touch, and the 3D terrain`, async () => {
      const errors: string[] = [];
      const { page, close } = await openApp('?seed=7', {
        device,
        beforeOpen: (c) => c.on('weberror', (e) => errors.push(String(e.error()))),
      });
      try {
        // Really WebKit on the named device, not Chromium dressed up as one.
        const ua = await page.evaluate(() => navigator.userAgent);
        expect(ua).toContain(device.startsWith('iPad') ? 'iPad' : 'iPhone');
        expect(ua).not.toMatch(/Chrome|CriOS/);

        // Home: the version, and the iPhone and iPad hint to add the game from the Share menu.
        await page.getByTestId('new-match').waitFor();
        expect(await page.locator('.version').textContent()).toContain(APP_VERSION);
        expect(await page.getByTestId('install-ios').count()).toBe(1);
        expect(await noSideScroll(page), 'Home fits the screen').toBe(true);

        // A hot-seat turn: through the curtain, the scout moved by touch, End turn, the next player's curtain.
        await page.getByTestId('new-match').tap();
        await page.getByTestId('start').tap();
        await page.getByTestId('ready').tap();
        await page.getByTestId('match').waitFor();
        await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
        await frames(page);
        expect(await noSideScroll(page), 'the match fits the screen').toBe(true);
        await tapTile(page, '-2,5');
        await expect.poll(() => page.locator('[data-mark="move"]').count()).toBeGreaterThan(0);
        await tapTile(page, '0,3');
        await expect.poll(() => page.locator('[data-unit="0"]').getAttribute('data-at')).toBe('0,3');
        await deselect(page);
        await expect.poll(() => page.getByTestId('end-turn').isEnabled()).toBe(true);
        await page.getByTestId('end-turn').tap();
        await page.getByTestId('pass').waitFor();
        expect(await page.locator('body').textContent()).toContain('Player 2');
        await page.getByTestId('ready').tap();
        await page.getByTestId('match').waitFor();
        await page.locator('[data-centre]').first().waitFor({ state: 'attached' });

        // The 3D terrain, from the match menu: WebKit's WebGL draws the board on the canvas.
        await page.getByTestId('open-menu').tap();
        await page.getByTestId('toggle-terrain3d').tap();
        await page.getByTestId('close-sheet').tap();
        await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 60_000 });
        await frames(page);
        expect(await landShare(page), 'the 3D canvas draws the board').toBeGreaterThan(0.3);
        expect(await noSideScroll(page), 'the 3D match fits the screen').toBe(true);

        // SAFARI_SHOTS=<folder> saves each device's 3D match, to look at by eye.
        const shots = process.env.SAFARI_SHOTS;
        if (shots !== undefined) await page.screenshot({ path: `${shots}/${device.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}.png` });
        expect(errors, 'no script errors').toEqual([]);
      } finally {
        await close();
      }
    }, 180_000);
  }
});
