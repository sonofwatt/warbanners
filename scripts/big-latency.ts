// How long taps take late in a big match: six seats on the six-way map, every seat (the player's too) played by the
// AI for some rounds so the player has explored and holds a spread of units, then Next unit taps (a selection) and
// move taps are timed with the CPU slowed down as a phone's would be. Reports the handler time of each tap, the main
// thread's long tasks after it, and how many tiles and units the board shows.
// Build first: GITHUB_PAGES_BASE=/warbanners/ npx vite build --minify false --outDir dist-perf
// Run: GITHUB_PAGES_BASE=/warbanners/ npx tsx scripts/big-latency.ts [svg|3d] [cpu slowdown, 4] [rounds, 10] [profile path]
import { writeFileSync } from 'node:fs';
import { runAiTurn } from '../src/ai/driver';
import { LEVEL_DIAL } from '../src/ai/types';
import { append, restore } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { frames, openApp, tapTile } from '../src/browser/harness';
import { applyAction } from '../src/engine';
import type { MatchState } from '../src/engine';

const look = process.argv[2] ?? 'svg';
const slow = Number(process.argv[3] ?? 4);
const rounds = Number(process.argv[4] ?? 10);
const profileOut = process.argv[5];

type Probe = { long: { start: number; dur: number }[]; events: { name: string; start: number; delay: number; handler: number; paint: number }[] };
const INSTRUMENT = `(() => {
  const w = window;
  w.__probe = { long: [], events: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__probe.long.push({ start: e.startTime, dur: e.duration }); }).observe({ type: 'longtask', buffered: false });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (['pointerup','click'].includes(e.name)) w.__probe.events.push({ name: e.name, start: e.startTime, delay: e.processingStart - e.startTime, handler: e.processingEnd - e.processingStart, paint: e.duration }); }).observe({ type: 'event', durationThreshold: 16, buffered: false });
})()`;

const { page, context, close } = await openApp('?seed=7', { outDir: 'dist-perf', webgl: look === '3d', height: 780 });
try {
  await page.getByTestId('new-match').tap();
  await page.getByTestId('players-6').tap();
  await page.getByTestId('start').tap();
  const ready = page.getByTestId('ready');
  if (await ready.isVisible({ timeout: 3000 }).catch(() => false)) await ready.tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  /** A tile with a move ring, the farthest from the selected one, or null. */
  const moveTarget = (): Promise<string | null> => page.evaluate(() => {
    const keys = [...document.querySelectorAll('[data-hex]')].filter((g) => g.querySelector('[data-mark="move"], [data-mark="moveEnds"]') !== null).map((g) => g.getAttribute('data-hex')!);
    const sel = document.querySelector('[data-hex] [data-mark="selected"]')?.closest('[data-hex]')?.getAttribute('data-hex');
    if (keys.length === 0) return null;
    if (sel === null || sel === undefined) return keys[keys.length - 1]!;
    // No named function in here: tsx wraps those in a helper the page does not have.
    const [sq, sr] = sel.split(',').map(Number) as [number, number];
    const dist = new Map(keys.map((k) => { const [q, r] = k.split(',').map(Number) as [number, number]; return [k, Math.abs(q - sq) + Math.abs(r - sr) + Math.abs(q + r - sq - sr)]; }));
    return keys.sort((a, b) => dist.get(b)! - dist.get(a)!)[0]!;
  });
  // The AI plays every seat, the player's too, for `rounds` rounds, into the saved match; then the match is reopened.
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('warbanners.save.')));
  const saved = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('warbanners.save.'))!; return { k, body: localStorage.getItem(k)! }; });
  let rec = JSON.parse(saved.body) as MatchRecord;
  const got = restore(rec);
  if (!got.ok) throw new Error(`the save did not restore: ${got.reason}`);
  let state: MatchState = got.state;
  const seats = state.players.length;
  for (let turn = 0; turn < seats * rounds && state.winner === null; turn++) {
    const me = state.current;
    const log = runAiTurn(state, { player: me, dial: LEVEL_DIAL.normal, salt: 22 + me });
    let before = state;
    for (const step of log.steps) {
      const r = applyAction(before, step.action);
      if (!r.ok) throw new Error('an AI step did not apply');
      before = r.state;
      rec = append(rec, step.action, before, Date.now());
    }
    state = log.state;
  }
  while (state.winner === null && state.current !== 0) { const log = runAiTurn(state, { player: state.current, dial: LEVEL_DIAL.normal, salt: 22 + state.current }); let b = state; for (const st of log.steps) { const r = applyAction(b, st.action); if (!r.ok) throw new Error('an AI step did not apply'); b = r.state; rec = append(rec, st.action, b, Date.now()); } state = log.state; }
  await page.evaluate(({ k, body }) => localStorage.setItem(k, body), { k: saved.k, body: JSON.stringify(rec) });
  await page.reload();
  await page.getByTestId('continue').first().tap();
  const ready2 = page.getByTestId('ready');
  if (await ready2.isVisible({ timeout: 3000 }).catch(() => false)) await ready2.tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (look === '3d') {
    await page.getByTestId('open-menu').tap();
    await page.getByTestId('toggle-terrain3d').tap();
    await page.getByTestId('close-sheet').tap();
    await page.locator('[data-terrain3d="on"]').waitFor({ state: 'attached', timeout: 120_000 });
  }
  await frames(page);
  await page.waitForTimeout(2500);
  const size = await page.evaluate(() => ({ tiles: document.querySelectorAll('[data-hex]:not([data-fog])').length, fog: document.querySelectorAll('[data-hex][data-fog]').length, units: document.querySelectorAll('[data-unit]').length }));
  await page.evaluate(INSTRUMENT);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });

  const rows: string[] = [];
  const measure = async (label: string, act: () => Promise<void>): Promise<void> => {
    await page.evaluate(() => { const p = (window as unknown as { __probe: Probe }).__probe; p.long = []; p.events = []; });
    if (profileOut !== undefined) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
    await act();
    await page.waitForTimeout(2500);
    if (profileOut !== undefined) { const { profile } = await cdp.send('Profiler.stop'); writeFileSync(`${profileOut}.${label}.json`, JSON.stringify(profile)); }
    const p = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe);
    const first = p.events[0]?.start ?? 0;
    const ev = p.events.map((e) => `${e.name} handler ${Math.round(e.handler)} to paint ${Math.round(e.paint)}`).join('; ');
    const longs = p.long.filter((l) => l.start + l.dur >= first).map((l) => Math.round(l.dur));
    rows.push(`${label}: ${ev}; long tasks after ${JSON.stringify(longs)} (sum ${longs.reduce((a, b) => a + b, 0)} ms)`);
  };
  for (let i = 0; i < 2; i++) {
    if (!(await page.getByTestId('next-unit').isEnabled().catch(() => false))) { rows.push('no unit is ready'); break; }
    await measure(`select${i + 1}`, async () => { await page.getByTestId('next-unit').tap(); });
    const to = await moveTarget();
    if (to !== null) await measure(`move${i + 1}`, () => tapTile(page, to));
  }
  console.log(`${look}, six seats, round ${rounds + 1}, CPU ${slow}x slower; ${size.tiles} tiles seen, ${size.fog} fog, ${size.units} units:\n${rows.join('\n')}`);
} finally {
  await close();
}
