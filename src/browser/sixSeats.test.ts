/// <reference types="node" />
import type { Page } from 'playwright';
import { describe, expect, test } from 'vitest';
import { LEVEL_DIAL } from '../ai/types';
import { createMatch, hashState, legalActions, UNITS } from '../engine';
import type { MatchSettings, MatchState } from '../engine';
import { newRecord } from '../app/record';
import type { MatchRecord, Seat } from '../app/record';
import { writeSave } from '../app/saves';
import { T } from '../ui/text';
import { frames, openApp } from './harness';

const SETTINGS: MatchSettings = { seed: 7, factions: ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'] };
const ai = (i: number): Seat => ({ name: i === 1 ? T.ai.name.normal : `${T.ai.name.normal} ${i + 1}`, kind: 'ai', level: 'normal', salt: 10 + i, adapt: { dial: LEVEL_DIAL.normal, trend: 0 } });
const SEATS: Seat[] = [{ name: 'Ann', kind: 'human' }, ai(1), ai(2), ai(3), ai(4), ai(5)];

/** Storage entries holding one saved six seat match in `state`, as the store saves one. */
function savedMatch(state: MatchState): [string, string][] {
  const base = newRecord('six', SETTINGS, SEATS, 1_000_000);
  const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
  const map = new Map<string, string>();
  const outcome = writeSave({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } }, record, state);
  expect(outcome.saved).toBe(true);
  return [...map.entries()];
}

/** Ann's Warrior settled on player 3's capital, its last city, with player 3's units gone. */
function onTheirCapital(): { state: MatchState; unit: number } {
  const s = structuredClone(createMatch(SETTINGS));
  const capital = s.cities.find((c) => c.owner === 2 && c.capital)!;
  s.units = s.units.filter((u) => u.owner !== 2);
  const u = s.units.find((x) => x.owner === 0)!;
  Object.assign(u, { type: 'warrior', hp: UNITS.warrior.hp, pos: capital.pos, fresh: false, moved: false, acted: false, enteredTurn: -1 });
  s.players[0]!.explored = [...new Set([...s.players[0]!.explored, capital.pos])].sort();
  return { state: s, unit: u.id };
}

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

  test('taking a player\'s last city puts a line over the board naming them and Ann; an AI\'s turn names that AI in the top bar', async () => {
    const { state, unit } = onTheirCapital();
    expect(legalActions(state).some((a) => a.type === 'capture' && a.unit === unit)).toBe(true);
    const { page, close } = await openApp('', {
      beforeOpen: (c) => { void c.addInitScript((items: [string, string][]) => { for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, savedMatch(state)); },
    });
    try {
      await page.getByTestId('continue').tap();
      await page.getByTestId('match').waitFor();
      await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
      await frames(page);
      await page.getByTestId('next-unit').and(page.locator(':enabled')).waitFor();
      await page.getByTestId('next-unit').tap();
      await page.getByTestId('cmd-capture').waitFor({ timeout: 10_000 });
      await page.getByTestId('cmd-capture').tap();
      await expect.poll(() => page.getByTestId('out-line').allTextContents()).toEqual([`${T.ai.name.normal} 3 has been eliminated by Ann`]);
      // SHOTS=dir saves a picture of the line, and one of an AI's turn, for a look.
      const shots = process.env.SHOTS;
      if (shots !== undefined) await page.screenshot({ path: `${shots}/out-line.png` });
      // Tapping the line puts it away.
      await page.getByTestId('out-line').tap();
      await expect.poll(() => page.getByTestId('out-line').count()).toBe(0);
      // The four AIs still in play: the top bar names whose turn it is, never the bare Thinking line.
      await page.getByTestId('end-turn').tap();
      const seen = new Set<string>();
      await expect.poll(async () => {
        const t = await page.getByTestId('thinking').textContent({ timeout: 100 }).catch(() => null);
        if (t !== null) { if (shots !== undefined && seen.size === 0) await page.screenshot({ path: `${shots}/ai-turn.png` }); seen.add(t); }
        return page.getByTestId('turn').textContent();
      }, { timeout: 60_000, interval: 50 }).toBe(`${T.ui.turn} 2`);
      expect([...seen].some((t) => /^Normal AI( \d)?'s turn$/.test(t)), [...seen].join(' | ')).toBe(true);
      expect([...seen].includes(T.ai.thinking), 'never the bare Thinking line').toBe(false);
    } finally {
      await close();
    }
  }, 120_000);
});
