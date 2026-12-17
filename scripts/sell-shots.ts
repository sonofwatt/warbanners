// The unit card with its Sell button, then its confirm question, on a phone (412 wide) and a wide window. Run after
// `vite build`, with the same GITHUB_PAGES_BASE: npx tsx scripts/sell-shots.ts <out dir>
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { newRecord } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { writeSave } from '../src/app/saves';
import { createMatch, hashState } from '../src/engine';
import { openApp } from '../src/browser/harness';

const state = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
state.units.find((u) => u.owner === 0)!.hp -= 3;   // hurt, so every hunker button shows too
const base = newRecord('sell', { seed: 7, factions: ['spartans', 'mongols'] }, ['Ann', 'Ben'], 1_000_000);
const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
const kv = new Map<string, string>();
writeSave({ getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => { kv.set(k, v); }, removeItem: (k) => { kv.delete(k); } }, record, state);
const entries = [...kv.entries()];
const out = process.argv[2] ?? 'docs/superpowers/plans/shots/sell';
mkdirSync(out, { recursive: true });
for (const [w, h] of [[412, 915], [1280, 800]] as const) {
  const app = await openApp('', {
    width: w, height: h, scale: 2,
    beforeOpen: (c) => { void c.addInitScript((items: [string, string][]) => { for (const [k, v] of items) localStorage.setItem(k, v); }, entries); },
  });
  try {
    const { page } = app;
    await page.getByTestId('continue').tap();
    await page.getByTestId('ready').tap();
    await page.getByTestId('match').waitFor();
    await page.keyboard.press('Escape');
    await page.getByTestId('next-unit').tap();
    await page.getByTestId('cmd-sell').waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `card-${w}.png`) });
    await page.getByTestId('cmd-sell').tap();
    await page.getByTestId('cmd-sell-confirm').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, `ask-${w}.png`) });
    const gold = async (): Promise<string | null> => page.getByTestId('gold').textContent().catch(() => null);
    await page.getByTestId('cmd-sell-confirm').tap();
    await page.getByTestId('cmd-sell-confirm').waitFor({ state: 'detached' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `sold-${w}.png`) });
    console.log(w, 'sold', await gold());
  } finally { await app.close(); }
}
