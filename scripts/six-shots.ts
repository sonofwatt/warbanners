// Screenshots of the new match screen with six seats, 1 against 5. Run after `vite build`:
//   npx tsx scripts/six-shots.ts [out dir]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openApp } from '../src/browser/harness';

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/six';
mkdirSync(out, { recursive: true });
for (const [w, h, tag] of [[412, 915, 'portrait'], [915, 412, 'landscape']] as const) {
  const app = await openApp('', { width: w, height: h, scale: 2 });
  try {
    const { page } = app;
    await page.getByTestId('new-match').tap();
    await page.getByTestId('players-6').tap();
    await page.getByTestId('teams-oneVsAll').tap();
    const s = await page.evaluate(() => { const el = document.querySelector('.screen.setup')!; return { scroll: el.scrollHeight, client: el.clientHeight, width: document.documentElement.scrollWidth, inner: innerWidth }; });
    console.log(tag, JSON.stringify(s));
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(out, `${tag}-6p.png`) });
    if (tag === 'portrait') {
      await page.getByTestId('start').tap();
      await page.waitForTimeout(4000);
      await page.screenshot({ path: join(out, `${tag}-6p-match.png`) });
    }
  } finally { await app.close(); }
}
