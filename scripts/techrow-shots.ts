// The tech sheet's Research buttons, ready and too costly side by side, on a phone (412 wide) and a wide window
// (1280 x 800), to check they stand in the same place (David, 2026-12-15). Run after `vite build`:
//   npx tsx scripts/techrow-shots.ts [out dir]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { newRecord } from '../src/app/record';
import type { MatchRecord } from '../src/app/record';
import { writeSave } from '../src/app/saves';
import { createMatch, hashState } from '../src/engine';
import { openApp } from '../src/browser/harness';

// A fresh match with gold for the cheapest techs only, so the sheet has both ready and too costly rows.
const state = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
state.players[0]!.gold = Number(process.env.GOLD ?? 5);
const base = newRecord('techrow', { seed: 7, factions: ['spartans', 'mongols'] }, ['Ann', 'Ben'], 1_000_000);
const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
const kv = new Map<string, string>();
writeSave({ getItem: (k) => kv.get(k) ?? null, setItem: (k, v) => { kv.set(k, v); }, removeItem: (k) => { kv.delete(k); } }, record, state);
const entries = [...kv.entries()];

const out = process.argv[2] ?? 'docs/superpowers/plans/shots/techrow';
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
    await page.getByTestId('open-tech').tap();
    await page.locator('[data-testid^="research-short-"]').first().waitFor();
    await page.locator('[data-testid^="research-short-"]').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(out, `tech-${w}.png`) });
  } finally { await app.close(); }
}
console.log('wrote', out);
