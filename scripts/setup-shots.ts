// Screenshots of the new match screen (branch three-players). Run after `vite build`:
//   npx tsx scripts/setup-shots.ts [out dir] [after | before | names]
// after: two players, three with an AI seat, the picker, 2v1, one team, each in portrait and landscape.
// before: the screen as it opens only. names: three people with names typed before on this phone.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openApp } from '../src/browser/harness';

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/setup';
mkdirSync(out, { recursive: true });

type Page = Awaited<ReturnType<typeof openApp>>['page'];

async function sizes(page: Page, label: string): Promise<void> {
  const s = await page.evaluate(() => {
    const el = document.querySelector('.screen.setup')!;
    return { scroll: el.scrollHeight, client: el.clientHeight, width: document.documentElement.scrollWidth, inner: innerWidth };
  });
  console.log(label, JSON.stringify(s), s.scroll > s.client ? 'SCROLLS' : 'fits', s.width > s.inner ? 'OVERFLOWS SIDEWAYS' : '');
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log('wrote', name);
}

const mode = process.argv[3] ?? 'after';
if (mode === 'names') {
  for (const [w, h, tag] of [[412, 915, 'portrait'], [915, 412, 'landscape']] as const) {
    const app = await openApp('', {
      width: w, height: h, scale: 2,
      beforeOpen: (c) => { void c.addInitScript(() => { localStorage.setItem('warbanners.names.v1', JSON.stringify(['Ann', 'Ben', 'Cat', 'Dmitri', 'Eleanor'])); }); },
    });
    try {
      const { page } = app;
      await page.getByTestId('new-match').tap();
      await page.getByTestId('players-3').tap();
      await sizes(page, `${tag} names`);
      await shot(page, `${tag}-3p-names`);
    } finally {
      await app.close();
    }
  }
  process.exit(0);
}
for (const [w, h, tag] of [[412, 915, 'portrait'], [915, 412, 'landscape']] as const) {
  const app = await openApp('', { width: w, height: h, scale: 2 });
  try {
    const { page } = app;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('new-match').tap();
    await sizes(page, `${tag} 2p`);
    await shot(page, mode === 'before' ? `before-${tag}-2p` : `${tag}-2p`);
    if (mode === 'before') continue;
    await page.getByTestId('players-3').tap();
    await page.getByTestId('seat-kind-2').selectOption('hard');
    await sizes(page, `${tag} 3p`);
    await shot(page, `${tag}-3p-ai`);
    await page.getByTestId('seat-card-1').tap();
    await shot(page, `${tag}-picker`);
    await page.getByTestId('pick-team-1-0').tap();
    await page.getByTestId('pick-faction-1-woodland').tap();
    await shot(page, `${tag}-picker-picked`);
    await page.getByTestId('pick-done').tap();
    await sizes(page, `${tag} 2v1`);
    await shot(page, `${tag}-2v1`);
    await page.getByTestId('seat-card-2').tap();
    await page.getByTestId('pick-team-2-0').tap();
    await page.getByTestId('pick-done').tap();
    await shot(page, `${tag}-one-team`);
  } finally {
    await app.close();
  }
}
