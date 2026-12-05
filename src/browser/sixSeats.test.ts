/// <reference types="node" />
import type { Page } from 'playwright';
import { describe, expect, test } from 'vitest';
import type { MatchSettings } from '../engine';
import type { Seat } from '../app/record';
import { T } from '../ui/text';
import { openApp } from './harness';

// Four to six seat matches in the real app (David, 2026-12-05): a 1 against 5 match against the AI, set up with the
// quick teams, saved, and played through the five AI turns of a round.

interface Saved { settings: MatchSettings; players: Seat[] }
const savedRecords = (page: Page): Promise<Saved[]> => page.evaluate(() => {
  const out: Saved[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    try {
      const o = JSON.parse(localStorage.getItem(localStorage.key(i)!) ?? '') as Partial<Saved>;
      if (o.settings && Array.isArray(o.players)) out.push({ settings: o.settings, players: o.players });
    } catch { /* not a save */ }
  }
  return out;
});

describe.runIf(process.env.BROWSER === '1')('six seats in the browser', () => {
  test('six players, Ann against all: the other seats turn to Normal AIs, six colours, and the AIs play a round', async () => {
    const { page, close } = await openApp('?seed=7');
    try {
      await page.getByTestId('new-match').tap();
      await page.getByTestId('name-0').fill('Ann');
      await page.getByTestId('players-6').tap();
      expect(await page.locator('[data-testid^="seat-card-"]').count()).toBe(6);
      for (const seat of [1, 2, 3, 4, 5]) expect(await page.getByTestId(`seat-kind-${seat}`).inputValue()).toBe('normal');
      await page.getByTestId('teams-oneVsAll').tap();
      expect(await page.getByTestId('teams-oneVsAll').getAttribute('aria-pressed')).toBe('true');
      for (const seat of [1, 2, 3, 4, 5]) expect(await page.getByTestId(`seat-card-${seat}`).textContent()).toContain('Team 2');
      // Six different colours on the cards.
      const colours = await page.locator('[data-testid^="seat-card-"]').evaluateAll((els) => els.map((e) => getComputedStyle(e).getPropertyValue('--player')));
      expect(new Set(colours).size).toBe(6);
      // Two sides: seats taking turns.
      await page.getByTestId('teams-halves').tap();
      expect(await page.getByTestId('seat-card-1').textContent()).toContain('Team 2');
      expect(await page.getByTestId('seat-card-2').textContent()).toContain('Team 1');
      await page.getByTestId('teams-oneVsAll').tap();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);

      await page.getByTestId('start').tap();
      await page.getByTestId('match').waitFor();
      expect(await page.getByTestId('pass').count()).toBe(0);
      const [rec] = (await savedRecords(page)).filter((r) => r.settings.factions.length === 6);
      expect(rec!.settings).toMatchObject({ seed: 7, factions: ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'], teams: [0, 1, 1, 1, 1, 1] });
      expect(rec!.players.filter((p) => p.kind === 'ai')).toHaveLength(5);
      await page.getByTestId('end-turn').and(page.locator(':enabled')).waitFor();
      await page.getByTestId('end-turn').tap();
      await expect.poll(() => page.getByTestId('turn').textContent(), { timeout: 60_000 }).toBe(`${T.ui.turn} 2`);
      await expect.poll(() => page.getByTestId('thinking').count(), { timeout: 60_000 }).toBe(0);
      expect(await page.getByTestId('who').textContent()).toBe('Ann');
    } finally {
      await close();
    }
  }, 120_000);
});
