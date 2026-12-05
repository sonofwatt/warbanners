// How long a tap takes to show on screen, in Chromium on a phone-sized touch screen, with the CPU slowed down as a
// phone's would be. Seed 7: Player 1 taps the scout on -2,5 (selection) and then -1,4 (move). Reports, per tap, the
// time from the finger lifting to the first frame that shows the result, the main thread's long tasks in between,
// and the browser's own event timing (input delay, handler time, time to the next paint).
// Build first: GITHUB_PAGES_BASE=/warbanners/ npx vite build --minify false --outDir dist-perf
// Run: GITHUB_PAGES_BASE=/warbanners/ npx tsx scripts/tap-latency.ts [svg|3d] [cpu slowdown, 4] [runs, 3] [profile path]
// With a profile path, the last run writes a CPU profile of each tap: <path>.select.json and <path>.move.json.
import { writeFileSync } from 'node:fs';
import { frames, openApp, tapTile } from '../src/browser/harness';

const look = process.argv[2] ?? 'svg';
const slow = Number(process.argv[3] ?? 4);
const runs = Number(process.argv[4] ?? 3);
const profileOut = process.argv[5];

type Probe = { up: number; shown: number | null; long: { start: number; dur: number }[]; events: { name: string; delay: number; handler: number; paint: number }[] };

const INSTRUMENT = `(() => {
  const w = window;
  w.__probe = null;
  const box = (sel) => { const el = document.querySelector(sel); if (!el) return ''; const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); };
  w.__arm = (sel) => {
    const p = { up: 0, shown: null, long: [], events: [], sel, before: box(sel) };
    w.__probe = p;
    const onUp = (e) => { p.up = e.timeStamp; window.removeEventListener('pointerup', onUp, true);
      const look = () => { if (p.shown !== null) return; if (box(p.sel) !== p.before) { p.shown = performance.now(); return; } requestAnimationFrame(look); };
      requestAnimationFrame(look); };
    window.addEventListener('pointerup', onUp, true);
  };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (w.__probe) w.__probe.long.push({ start: e.startTime, dur: e.duration }); }).observe({ type: 'longtask', buffered: false });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (w.__probe && ['pointerdown','pointerup','click'].includes(e.name)) w.__probe.events.push({ name: e.name, delay: e.processingStart - e.startTime, handler: e.processingEnd - e.processingStart, paint: e.duration }); }).observe({ type: 'event', durationThreshold: 16, buffered: false });
})()`;

const rows: string[] = [];
for (let run = 0; run < runs; run++) {
  const { page, context, close } = await openApp('?seed=7', { outDir: 'dist-perf', webgl: look === '3d', height: 780 });
  try {
    await page.getByTestId('new-match').tap();
    await page.getByTestId('start').tap();
    await page.getByTestId('ready').tap();
    await page.getByTestId('match').waitFor();
    await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
    if (look === '3d') {
      await page.getByTestId('open-menu').tap();
      await page.getByTestId('toggle-terrain3d').tap();
      await page.getByTestId('close-sheet').tap();
      await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 60_000 });
    }
    await frames(page);
    await page.waitForTimeout(1500);
    await page.evaluate(INSTRUMENT);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });

    const measure = async (label: string, hex: string, sel: string, profile = false): Promise<void> => {
      await page.evaluate((s) => (window as unknown as { __arm(s: string): void }).__arm(s), sel);
      if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
      await tapTile(page, hex);
      await page.waitForTimeout(1500 * slow / 4 + 800);
      if (profile) { const { profile: p } = await cdp.send('Profiler.stop'); writeFileSync(`${profileOut!}.${label.split(' ')[0]}.json`, JSON.stringify(p)); }
      const p = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe);
      const lat = p.shown === null ? 'never' : `${Math.round(p.shown - p.up)} ms`;
      const longs = p.long.filter((l) => l.start + l.dur >= p.up - 5).map((l) => Math.round(l.dur));
      const ev = p.events.map((e) => `${e.name} delay ${Math.round(e.delay)} handler ${Math.round(e.handler)} paint ${Math.round(e.paint)}`).join('; ');
      rows.push(`run ${run + 1} ${label}: shown after ${lat}; long tasks ${JSON.stringify(longs)}; ${ev}`);
    };
    await measure('select scout', '-2,5', '[data-testid="selection"]', profileOut !== undefined && run === runs - 1);
    await measure('move scout', '-1,4', '[data-unit="0"]', profileOut !== undefined && run === runs - 1);
  } finally {
    await close();
  }
}
console.log(`${look}, CPU ${slow}x slower:\n${rows.join('\n')}`);
