/// <reference types="node" />
import type { Page } from 'playwright';
import { describe, expect, test } from 'vitest';
import { LEVEL_DIAL } from '../ai/types';
import { newRecord } from '../app/record';
import type { MatchRecord, Seat } from '../app/record';
import { writeSave } from '../app/saves';
import { applyAction, createMatch, hashState, legalActions, UNITS, winners } from '../engine';
import type { MatchSettings, MatchState } from '../engine';
import { T, fill } from '../ui/text';
import { frames, openApp } from './harness';

// Three seat matches in the real app: set up on the new match screen, or opened from a save written the way the app
// writes one. The person with an Easy AI ally against an Easy AI foe (2v1, teams 0, 0, 1).

const SETTINGS: MatchSettings = { seed: 7, factions: ['spartans', 'mongols', 'woodland'], teams: [0, 0, 1] };
const ai = (level: 'easy', salt: number): Seat => ({ name: T.ai.name[level], kind: 'ai', level, salt, adapt: { dial: LEVEL_DIAL[level], trend: 0 } });
const SEATS: Seat[] = [{ name: 'Person', kind: 'human' }, ai('easy', 11), { ...ai('easy', 12), name: `${T.ai.name.easy} 3` }];

/** Storage entries holding one saved match: `state` after no actions, as the store saves a new match. */
function savedMatch(state: MatchState, settings: MatchSettings = SETTINGS, seats: Seat[] = SEATS): [string, string][] {
  const base = newRecord('three', settings, seats, 1_000_000);
  const record: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
  const map = new Map<string, string>();
  const outcome = writeSave({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } }, record, state);
  expect(outcome.saved).toBe(true);
  return [...map.entries()];
}

/**
 * Near the end: the foe has no units left, and the person's first unit has stood on the foe's capital since an earlier
 * turn, so its card offers Capture, which takes the foe's last city and wins the match for the person's team.
 */
function nearTheEnd(): { state: MatchState; unit: number } {
  const s = structuredClone(createMatch(SETTINGS));
  const capital = s.cities.find((c) => c.owner === 2 && c.capital)!;
  s.units = s.units.filter((u) => u.owner !== 2);
  // The person's starting Scout cannot take a city, so a Warrior stands there in its place.
  const u = s.units.find((x) => x.owner === 0)!;
  Object.assign(u, { type: 'warrior', hp: UNITS.warrior.hp, pos: capital.pos, fresh: false, moved: false, acted: false, enteredTurn: -1 });
  s.players[0]!.explored = [...new Set([...s.players[0]!.explored, capital.pos])].sort();
  return { state: s, unit: u.id };
}

async function open(entries: [string, string][]): Promise<Awaited<ReturnType<typeof openApp>>> {
  // BROWSER_DIST serves another build folder (one built beside another session's dist).
  return openApp('', {
    ...(process.env.BROWSER_DIST !== undefined ? { outDir: process.env.BROWSER_DIST } : {}),
    beforeOpen: (c) => {
      void c.addInitScript((items: [string, string][]) => {
        try { for (const [k, v] of items) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch { /* Continue is then missing */ }
      }, entries);
    },
  });
}

async function intoMatch(page: Page): Promise<void> {
  await page.getByTestId('continue').tap();
  await page.getByTestId('match').waitFor();
  await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
  await frames(page);
}

const savedActions = (page: Page): Promise<{ type: string }[]> => page.evaluate(() =>
  (JSON.parse(localStorage.getItem('warbanners.save.three') ?? '{}') as { actions?: { type: string }[] }).actions ?? []);

interface Saved { settings: MatchSettings; players: Seat[] }
/** The match records saved on this phone. */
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

describe.runIf(process.env.BROWSER === '1')('three seats in the browser', () => {
  test('set up on the new match screen: three players, two Easy AI seats, 2v1; it starts and the AI seats play', async () => {
    const { page, close } = await openApp('?seed=7');
    try {
      await page.getByTestId('new-match').tap();
      await page.getByTestId('name-0').fill('Ann');
      await page.getByTestId('players-3').tap();
      expect(await page.getByTestId('players-3').getAttribute('aria-checked')).toBe('true');
      expect(await page.locator('[data-testid^="seat-card-"]').count()).toBe(3);
      for (const seat of [1, 2]) await page.getByTestId(`seat-kind-${seat}`).selectOption('easy');
      // Two Easy AI seats get two names.
      expect(await page.getByTestId('name-1').inputValue()).toBe(T.ai.name.easy);
      expect(await page.getByTestId('name-2').inputValue()).toBe(`${T.ai.name.easy} 3`);
      // Every player on one team cannot start.
      for (const seat of [1, 2]) {
        await page.getByTestId(`seat-card-${seat}`).tap();
        await page.getByTestId(`pick-team-${seat}-0`).tap();
        await page.getByTestId('pick-done').tap();
      }
      expect(await page.getByTestId('start').isDisabled()).toBe(true);
      expect(await page.getByTestId('one-team').textContent()).toBe(T.ui.oneTeam);
      // The third on a team of its own: 2v1. Three team chips to pick from with three players.
      await page.getByTestId('seat-card-2').tap();
      expect(await page.locator('[data-testid^="pick-team-2-"]').count()).toBe(3);
      await page.getByTestId('pick-team-2-1').tap();
      await page.getByTestId('pick-done').tap();
      expect(await page.getByTestId('seat-card-1').textContent()).toContain('Team 1');
      expect(await page.getByTestId('seat-card-2').textContent()).toContain('Team 2');
      expect(await page.getByTestId('start').isEnabled()).toBe(true);
      expect(await page.getByTestId('one-team').count()).toBe(0);
      // It fits the phone: nothing sticks out sideways, and the controls are thumb sized.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
      for (const id of ['players-3', 'seat-kind-1', 'seat-card-2', 'start']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);

      await page.getByTestId('start').tap();
      // Against the AI only: no curtain.
      await page.getByTestId('match').waitFor();
      expect(await page.getByTestId('pass').count()).toBe(0);
      await page.locator('[data-centre]').first().waitFor({ state: 'attached' });
      const [rec] = (await savedRecords(page)).filter((r) => r.settings.factions.length === 3);
      expect(rec!.settings).toMatchObject({ seed: 7, factions: ['spartans', 'mongols', 'woodland'], teams: [0, 0, 1], weather: 'random' });
      expect(rec!.players.map((x) => x.name)).toEqual(['Ann', T.ai.name.easy, `${T.ai.name.easy} 3`]);
      expect(await page.getByTestId('who').textContent()).toBe('Ann');
      expect(await page.getByTestId('turn').textContent()).toBe(`${T.ui.turn} 1`);
      await page.getByTestId('end-turn').and(page.locator(':enabled')).waitFor();
      await page.getByTestId('end-turn').tap();
      await expect.poll(() => page.getByTestId('turn').textContent(), { timeout: 30_000 }).toBe(`${T.ui.turn} 2`);
      await expect.poll(() => page.getByTestId('thinking').count(), { timeout: 30_000 }).toBe(0);
      expect(await page.getByTestId('who').textContent()).toBe('Ann');
    } finally {
      await close();
    }
  }, 90_000);

  test('the person ends a turn; the AI ally and the AI foe play in turn, and it is the person again on Turn 2', async () => {
    const { page, close } = await open(savedMatch(createMatch(SETTINGS)));
    try {
      expect(await page.getByTestId('save').textContent()).toContain(`Person (${T.faction.spartans}) and ${T.ai.name.easy} (${T.faction.mongols}) against`);
      expect(await page.locator('[data-testid="save"] .banner-mark').count()).toBe(3);
      await intoMatch(page);
      expect(await page.getByTestId('pass').count()).toBe(0);
      expect(await page.getByTestId('turn').textContent()).toBe(`${T.ui.turn} 1`);
      await page.getByTestId('end-turn').and(page.locator(':enabled')).waitFor();
      await page.getByTestId('end-turn').tap();
      await expect.poll(() => page.getByTestId('turn').textContent(), { timeout: 30_000 }).toBe(`${T.ui.turn} 2`);
      await expect.poll(() => page.getByTestId('thinking').count(), { timeout: 30_000 }).toBe(0);
      // Both AI seats ended a turn after the person's: three End turns, the last two the AI seats'.
      const actions = await savedActions(page);
      expect(actions.filter((a) => a.type === 'endTurn'), JSON.stringify(actions)).toHaveLength(3);
      expect(actions[0]).toEqual({ type: 'endTurn' });
      await expect.poll(() => page.getByTestId('end-turn').isEnabled()).toBe(true);
    } finally {
      await close();
    }
  }, 90_000);

  test('capturing the foe\'s last city wins for the team: the result names the person and the AI ally', async () => {
    const { state, unit } = nearTheEnd();
    // Checked against the engine first: the capture is offered and ends the match for team 0.
    const capture = legalActions(state).find((a) => a.type === 'capture' && a.unit === unit);
    expect(capture).toBeDefined();
    const won = applyAction(state, capture!);
    if (!won.ok) throw new Error(won.reason);
    expect(winners(won.state)).toEqual([0, 1]);

    const { page, close } = await open(savedMatch(state));
    try {
      await intoMatch(page);
      // The Warrior stands far off across the map: Next unit selects it and brings it into view.
      await page.getByTestId('next-unit').and(page.locator(':enabled')).waitFor();
      await page.getByTestId('next-unit').tap();
      await expect.poll(() => page.locator('[data-testid="selection"]').count()).toBe(1);
      await page.getByTestId('cmd-capture').waitFor({ timeout: 10_000 });
      await page.getByTestId('cmd-capture').tap();
      await page.getByTestId('result').waitFor();
      expect(await page.getByTestId('winner').textContent()).toBe(`Person and ${T.ai.name.easy} win`);
      expect(await page.locator('[data-testid="result-tally"] th[scope="col"]').count()).toBe(3);
    } finally {
      await close();
    }
  }, 90_000);

  test('1v1v1 against two AIs: the person resigns to the AI and is out at once, with a loss in the stats', async () => {
    const settings: MatchSettings = { seed: 7, factions: ['spartans', 'mongols', 'woodland'] };
    const { page, close } = await open(savedMatch(createMatch(settings), settings, [SEATS[0]!, SEATS[1]!, { ...SEATS[2]!, name: `${T.ai.name.easy} 3` }]));
    try {
      await intoMatch(page);
      await page.getByTestId('open-menu').tap();
      await page.getByTestId('resign').tap();
      // Three seats: the AI plays the person's cities from now on, and the confirm says so.
      expect(await page.getByTestId('resign-ask').textContent()).toBe(T.ui.resignAskAi);
      await page.getByTestId('resign-yes').tap();
      await page.getByTestId('result').waitFor();
      expect(await page.getByTestId('winner').textContent()).toBe(fill(T.ui.isOut, { name: 'Person' }));
      expect(await page.locator('.result-card').textContent()).toContain(fill(T.ui.outResigned, { name: 'Person' }));
      expect(await page.locator('.confetti').count()).toBe(0);
      // No engine action, and the AI seats did not play on: the save holds no actions.
      expect(await savedActions(page)).toEqual([]);
      expect((await savedRecords(page))[0]?.players[0]).toMatchObject({ name: 'Person', kind: 'ai', level: 'normal', resigned: true });
      const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('warbanners.stats.v1') ?? '{}') as { lines?: { name: string; won: boolean }[] });
      expect(stats.lines?.map((l) => [l.name, l.won])).toEqual([['Person', false]]);
      await page.getByTestId('result-home').tap();
      await page.getByTestId('new-match').waitFor();
      expect(await page.locator('[data-testid="save"]').count()).toBe(0);
    } finally {
      await close();
    }
  }, 90_000);
});
