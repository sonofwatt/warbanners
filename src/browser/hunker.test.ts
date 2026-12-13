/// <reference types="node" />
import { describe, expect, test } from 'vitest';
import { newRecord } from '../app/record';
import type { MatchRecord } from '../app/record';
import { writeSave } from '../app/saves';
import { createMatch, hashState } from '../engine';
import type { HexKey } from '../engine';
import { T } from '../ui/text';
import type { BrowserContext } from 'playwright';
import { frames, openApp, tapTile } from './harness';

// Rules 7, Hunker, in a real browser: seed 7's first unit (not fresh, nothing done yet) is offered Hunker on its card;
// tapping it puts the Hunkered line on the card and the shield on the board. The save is built from the engine.

function startSave(hurt = 0): { entries: [string, string][]; at: HexKey } {
  const state = createMatch({ seed: 7, factions: ['spartans', 'mongols'] });
  const u = state.units.find((x) => x.owner === 0);
  if (u === undefined) throw new Error('player 0 has no unit');
  u.hp -= hurt;
  const settings = { seed: 7, factions: ['spartans', 'mongols'] as ['spartans', 'mongols'] };
  const base = newRecord('hunker', settings, ['Ann', 'Ben'], 1_000_000);
  const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
  const map = new Map<string, string>();
  const outcome = writeSave({
    getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); },
  }, record, state);
  expect(outcome.saved).toBe(true);
  return { entries: [...map.entries()], at: u.pos };
}

const seed = (entries: [string, string][]) => (c: BrowserContext): void => {
  void c.addInitScript((items: [string, string][]) => {
    try {
      for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    } catch { /* the test fails below when Continue is not there */ }
  }, entries);
};

describe.runIf(process.env.BROWSER === '1')('hunker in the browser', () => {
  test('a hurt unit is offered Hunker until healed, and its card then says it rests until healed', async () => {
    const { entries, at } = startSave(4);
    const { page, close } = await openApp('', { width: 412, height: 915, beforeOpen: seed(entries) });
    try {
      await page.getByTestId('continue').tap();
      await page.getByTestId('ready').tap();
      await page.getByTestId('match').waitFor();
      await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
      await frames(page);

      await tapTile(page, at);
      const heal = page.getByTestId('cmd-hunkerHeal');
      await heal.waitFor({ state: 'visible' });
      await page.getByTestId('cmd-hunker').waitFor({ state: 'visible' });
      if (process.env.SHOT_DIR) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOT_DIR}/heal-buttons-412x915.png` }); }
      await heal.tap();
      await page.locator('[data-hunker-mark]').first().waitFor({ state: 'attached' });
      await frames(page);
      await tapTile(page, at);
      await page.getByTestId('healing').waitFor({ state: 'attached' });
      expect(await page.getByTestId('cmd-hunkerHeal').count()).toBe(0);
      if (process.env.SHOT_DIR) {
        await page.locator('.sheet-handle').tap();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${process.env.SHOT_DIR}/healing-card-412x915.png` });
      }
    } finally {
      await close();
    }
  }, 60_000);

  test('the unit card offers Hunker, and a hunkered unit shows the line and the shield', async () => {
    const { entries, at } = startSave();
    const { page, close } = await openApp('', {
      width: 360, height: 640,
      beforeOpen: (c) => {
        void c.addInitScript((items: [string, string][]) => {
          try {
            for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
          } catch { /* the test fails below when Continue is not there */ }
        }, entries);
      },
    });
    try {
      await page.getByTestId('continue').tap();
      await page.getByTestId('ready').tap();
      await page.getByTestId('match').waitFor();
      await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
      await frames(page);

      await tapTile(page, at);
      const button = page.getByTestId('cmd-hunker');
      await button.waitFor({ state: 'visible' });
      expect(await page.locator('[data-hunker-mark]').count()).toBe(0);
      if (process.env.SHOT_DIR) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOT_DIR}/hunker-button.png` }); }
      await button.tap();
      await page.locator('[data-hunker-mark]').first().waitFor({ state: 'attached' });
      await frames(page);
      await tapTile(page, at);
      const panel = page.locator('.unit-panel');
      await panel.waitFor();
      expect((await panel.textContent()) ?? '').toContain(T.ui.hunkered);
      expect(await page.getByTestId('cmd-hunker').count()).toBe(0);
      if (process.env.SHOT_DIR) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOT_DIR}/hunkered.png` }); }
    } finally {
      await close();
    }
  }, 60_000);
});
