import { describe, expect, test } from 'vitest';
import { hashState, replay, winners } from '../engine';
import { runMatch } from '../ai/sim';
import type { Action, MatchSettings, MatchState } from '../engine';
import { planTurn } from '../ai/plan';
import type { AiClient } from './aiClient';
import { roundOf, newRecord, restore } from './record';
import type { MatchRecord, Seat } from './record';
import { listSaves, readSave } from './saves';
import type { KeyValue } from './saves';
import { linesFor, readLines } from './stats';
import { matchTallies } from './tally';
import { createAppStore, nextPerson, setupValid } from './store';
import type { Deps, Setup } from './store';
import { seatAccent, seatColour, seatShade, MIRROR_COLOUR, PLAYER_COLOURS, THIRD_ACCENT, THIRD_COLOUR } from '../ui/art/palette';
import { joinAnd, sidesLine } from '../ui/text';

// Three seat matches in the app: setup, AI seats in a row, pass-the-phone, saves, stats and colours.

const thinker = (): AiClient => ({ think: async (input, opts) => planTurn(input, opts), dispose: () => {} });
async function settle(done: () => boolean, limit = 20_000): Promise<void> {
  for (let i = 0; i < limit && !done(); i++) await new Promise(r => setTimeout(r, 0));
}
let ids = 0;
function deps(over: Partial<Deps> = {}) {
  const map = new Map<string, string>();
  const kv: KeyValue = { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: k => { map.delete(k); } };
  // Ids unique across the file: the tallies are cached by match id, as real ids (random) always differ.
  return { map, kv, d: { kv, now: () => 1000, newSeed: () => 7, newId: () => `m${++ids}`, ai: thinker(), sleep: async () => {}, ...over } as Deps };
}

// The person with an AI ally against an AI foe (2v1).
const ALLY_AND_FOE: Setup = { seats: [
  { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
  { name: '', faction: 'mongols', team: 0, kind: 'easy' },
  { name: '', faction: 'woodland', team: 1, kind: 'easy' },
] };

describe('starting', () => {
  test('a 2v1 with an AI ally and an AI foe: teams in the settings, three seats, the three seat map', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch(ALLY_AND_FOE);
    const { record, state } = get();
    expect(record!.settings).toEqual({ seed: 7, factions: ['spartans', 'mongols', 'woodland'], teams: [0, 0, 1] });
    expect(record!.players.map(p => [p.name, p.kind])).toEqual([['Ann', 'human'], ['Easy AI', 'ai'], ['Easy AI 3', 'ai']]);
    expect(state!.players).toHaveLength(3);
    expect(state!.teams).toEqual([0, 0, 1]);
    expect(state!.radius).toBe(7);
    expect(get()).toMatchObject({ screen: 'match', viewer: 0, aiBusy: false });
  });

  test('1v1v1 carries no teams (every seat its own), and a blank third person is Player 3', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: 'Ben', faction: 'mongols', team: 1, kind: 'human' },
      { name: ' ', faction: 'woodland', team: 2, kind: 'human' },
    ] });
    expect(get().record!.settings).toEqual({ seed: 7, factions: ['spartans', 'mongols', 'woodland'] });
    expect(get().record!.players.map(p => p.name)).toEqual(['Ann', 'Ben', 'Player 3']);
    expect(get().screen).toBe('pass');
  });

  test('a setup on one team, with an AI first or with four seats does not start', () => {
    const one: Setup = { seats: ALLY_AND_FOE.seats.map(s => ({ ...s, team: 1 })) };
    const aiFirst: Setup = { seats: [{ ...ALLY_AND_FOE.seats[1]!, team: 1 }, { ...ALLY_AND_FOE.seats[0]!, team: 0 }] };
    const four: Setup = { seats: [...ALLY_AND_FOE.seats, { name: 'Dan', faction: 'spartans', team: 2, kind: 'human' }] };
    for (const s of [one, aiFirst, four]) {
      expect(setupValid(s)).toBe(false);
      const x = deps(); const store = createAppStore(x.d);
      store.getState().startMatch(s);
      expect(store.getState().record).toBeNull();
    }
    expect(setupValid(ALLY_AND_FOE)).toBe(true);
  });
});

describe('AI seats', () => {
  test('two AI seats in a row (an ally then a foe) both play, and the turn comes back to the person with a report', async () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch(ALLY_AND_FOE);
    get().run({ type: 'endTurn' });
    expect(get().aiBusy).toBe(true);
    await settle(() => !get().aiBusy && get().state!.current === 0);
    const actions = get().record!.actions;
    expect(get()).toMatchObject({ screen: 'match', viewer: 0, aiBusy: false });
    expect(actions.filter(a => a.type === 'endTurn')).toHaveLength(3);
    expect(Array.isArray(get().digest)).toBe(true);
    expect(hashState(replay(get().record!.settings, actions))).toBe(hashState(get().state!));
    expect(roundOf(get().state!)).toBe(2);
  }, 60_000);

  test('people sharing the phone with an AI seat: the AI plays behind the curtain, which waits for it', async () => {
    let release: () => void = () => {};
    let held = false;
    const slow: AiClient = {
      think: async (input, opts) => { if (!held) { held = true; await new Promise<void>(r => { release = r; }); } return planTurn(input, opts); },
      dispose: () => {},
    };
    const x = deps({ ai: slow }); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: 'Ben', faction: 'mongols', team: 1, kind: 'human' },
      { name: '', faction: 'woodland', team: 2, kind: 'normal' },
    ] });
    expect(get().screen).toBe('pass');
    get().ready(); get().run({ type: 'endTurn' });
    expect(get()).toMatchObject({ screen: 'pass', viewer: null });
    expect(get().state!.current).toBe(1);
    get().ready(); get().run({ type: 'endTurn' });
    // Seat 2 is the AI: it plays behind the curtain; the curtain names Ann, and Ready does nothing yet.
    expect(get()).toMatchObject({ screen: 'pass', viewer: null, aiBusy: true });
    expect(nextPerson(get().record!, get().state!)).toBe(0);
    get().ready();
    expect(get().screen).toBe('pass');
    await settle(() => held);
    release();
    await settle(() => !get().aiBusy);
    expect(get().state!.current).toBe(0);
    expect(get()).toMatchObject({ screen: 'pass', viewer: null, aiBusy: false });
    get().ready();
    expect(get()).toMatchObject({ screen: 'match', viewer: 0 });
  }, 60_000);
});

// Plays a 2v1 match to its end the quick way: seats 0 and 1 end their turns, seat 2 resigns.
function teamWin(): { settings: MatchSettings; actions: Action[]; state: MatchState } {
  const settings: MatchSettings = { seed: 3, factions: ['spartans', 'woodland', 'mongols'], teams: [0, 0, 1] };
  const actions: Action[] = [{ type: 'endTurn' }, { type: 'endTurn' }, { type: 'resign' }];
  return { settings, actions, state: replay(settings, actions) };
}

describe('saves and stats', () => {
  test('a three seat match saves, lists with every seat and its teams, and restores to the same state', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch(ALLY_AND_FOE);
    const [summary] = listSaves(x.kv);
    expect(summary).toMatchObject({ names: ['Ann', 'Easy AI', 'Easy AI 3'], factions: ['spartans', 'mongols', 'woodland'], teams: [0, 0, 1], current: 0 });
    const back = restore(readSave(x.kv, get().record!.id));
    if (!back.ok) throw new Error(back.reason);
    expect(back.repaired).toBe(false);
    expect(hashState(back.state)).toBe(hashState(get().state!));
    // Without its snapshot, it is rebuilt from the settings to the same state.
    const bare = restore({ ...get().record!, snapshot: null });
    if (!bare.ok) throw new Error(bare.reason);
    expect(hashState(bare.state)).toBe(hashState(get().state!));
    // Resumed, the AI seats play on.
    const again = createAppStore(x.d);
    again.getState().resume(get().record!.id);
    expect(again.getState()).toMatchObject({ screen: 'match', viewer: 0 });
    expect(again.getState().record!.players).toHaveLength(3);
  });

  test('a record whose seats do not match its factions, or with teams of the wrong length, is corrupt', () => {
    const { settings } = teamWin();
    const rec = newRecord('r', settings, ['Ann', 'Ben', 'Cat'], 1);
    expect(restore(rec).ok).toBe(true);
    expect(restore({ ...rec, players: rec.players.slice(0, 2) })).toEqual({ ok: false, reason: 'corrupt' });
    expect(restore({ ...rec, settings: { ...settings, teams: [0, 1] } })).toEqual({ ok: false, reason: 'corrupt' });
    expect(restore({ ...rec, settings: { ...settings, teams: [0, 0, 0] } })).toEqual({ ok: false, reason: 'corrupt' });
  });

  test('a team win counts as a win for each winner and a loss for the loser', () => {
    const { settings, actions, state } = teamWin();
    expect(winners(state)).toEqual([0, 1]);
    const rec: MatchRecord = { ...newRecord('t', settings, ['Ann', 'Ben', 'Cat'], 1), actions };
    const lines = linesFor(rec, 'local', null, 5)!;
    expect(lines.map(l => [l.name, l.kind, l.won, l.opponent?.name])).toEqual([
      ['Ann', 'pass', true, 'Cat'], ['Ben', 'pass', true, 'Cat'], ['Cat', 'pass', false, 'Ann'],
    ]);
    const foe: Seat = { name: 'Hard AI', kind: 'ai', level: 'hard', salt: 1, adapt: { dial: 0.8, trend: 0 } };
    const ally: Seat = { name: 'Easy AI', kind: 'ai', level: 'easy', salt: 2, adapt: { dial: 0.2, trend: 0 } };
    const solo: MatchRecord = { ...newRecord('s', settings, ['Ann', ally, foe], 1), actions };
    expect(linesFor(solo, 'local', null, 5)!.map(l => [l.name, l.kind, l.won, l.ai])).toEqual([['Ann', 'computer', true, 'hard']]);
  });

  test('1v1v1 between people: one resigns, the match goes on behind the curtain, and the next round skips them', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: 'Ben', faction: 'woodland', team: 1, kind: 'human' },
      { name: 'Cat', faction: 'mongols', team: 2, kind: 'human' },
    ] });
    get().ready(); get().run({ type: 'resign' });
    expect(get()).toMatchObject({ screen: 'pass', viewer: null });
    expect(get().state!.winner).toBeNull();
    expect(get().state!.current).toBe(1);
    get().ready(); get().run({ type: 'endTurn' });
    get().ready(); get().run({ type: 'endTurn' });
    expect(get().state!.current).toBe(1);
    expect(nextPerson(get().record!, get().state!)).toBe(1);
  });

  test('solo 1v1v1 against two AIs: the person resigns, and the match is over for them at once with a loss', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: '', faction: 'mongols', team: 1, kind: 'easy' },
      { name: '', faction: 'woodland', team: 2, kind: 'easy' },
    ] });
    get().run({ type: 'resign' });
    expect(get()).toMatchObject({ screen: 'result', viewer: null, aiBusy: false });
    expect(get().state!.winner).toBeNull();
    expect(get().record!.actions).toEqual([{ type: 'resign' }]);   // the AI seats do not play on
    expect(readLines(x.kv, 5).map(l => [l.name, l.won, l.kind])).toEqual([['Ann', false, 'computer']]);
    expect(listSaves(x.kv)[0]).toMatchObject({ over: true });
    // Reopened from Home it is the result again; Home from the result clears the save, as for a won match.
    const again = createAppStore(x.d);
    again.getState().resume(get().record!.id);
    expect(again.getState().screen).toBe('result');
    get().goHome();
    expect(listSaves(x.kv)).toEqual([]);
  });

  test('2v1 with an AI ally: the person resigns and is out, even though the ally plays on', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch(ALLY_AND_FOE);
    get().run({ type: 'resign' });
    expect(get()).toMatchObject({ screen: 'result', aiBusy: false });
    expect(readLines(x.kv, 5).map(l => [l.name, l.won])).toEqual([['Ann', false]]);
  });

  test('between people: one resigns, is skipped, and loses even when their team wins later', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: 'Ben', faction: 'woodland', team: 0, kind: 'human' },
      { name: 'Cat', faction: 'mongols', team: 1, kind: 'human' },
    ] });
    get().ready(); get().run({ type: 'resign' });
    expect(get()).toMatchObject({ screen: 'pass' });
    expect(nextPerson(get().record!, get().state!)).toBe(1);
    get().ready(); get().run({ type: 'endTurn' });
    expect(nextPerson(get().record!, get().state!)).toBe(2);
    get().ready(); get().run({ type: 'resign' });
    expect(get().screen).toBe('result');
    expect(winners(get().state!)).toEqual([0, 1]);
    expect(readLines(x.kv, 5).map(l => [l.name, l.won]).sort()).toEqual([['Ann', false], ['Ben', true], ['Cat', false]]);
  });

  test('the store records the team win in the stats when the match ends', () => {
    const x = deps(); const store = createAppStore(x.d); const get = store.getState;
    get().startMatch({ seats: [
      { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
      { name: 'Ben', faction: 'woodland', team: 0, kind: 'human' },
      { name: 'Cat', faction: 'mongols', team: 1, kind: 'human' },
    ] });
    get().ready(); get().run({ type: 'endTurn' });
    get().ready(); get().run({ type: 'endTurn' });
    get().ready(); get().run({ type: 'resign' });
    expect(get().screen).toBe('result');
    expect(readLines(x.kv, 5).map(l => [l.name, l.won]).sort()).toEqual([['Ann', true], ['Ben', true], ['Cat', false]]);
  });

  test('three seat tallies: every point of damage dealt is taken by someone, and kills never outnumber deaths', () => {
    const settings: MatchSettings = { seed: 5, factions: ['spartans', 'mongols', 'woodland'] };
    const { actions } = runMatch({ seed: 5, factions: ['spartans', 'mongols', 'woodland'], seats: [{ level: 'normal' }, { level: 'normal' }, { level: 'normal' }], maxRounds: 25 });
    const t = matchTallies(settings, actions);
    expect(t.tallies).toHaveLength(3);
    const sum = (k: 'dealt' | 'taken' | 'kills' | 'deaths') => t.tallies.reduce((n, x) => n + x[k], 0);
    expect(sum('dealt')).toBeGreaterThan(0);
    expect(sum('dealt')).toBe(sum('taken'));
    expect(sum('kills')).toBeLessThanOrEqual(sum('deaths'));
  }, 120_000);
});

describe('colours and lines', () => {
  test('three seats leading one faction: its own colours, the mirror colours, then the third colours', () => {
    const all = ['woodland', 'woodland', 'woodland'] as const;
    expect([0, 1, 2].map(p => seatShade(all, p))).toEqual([0, 1, 2]);
    expect(seatColour(all, 0)).toEqual(PLAYER_COLOURS.woodland);
    expect(seatColour(all, 1)).toEqual(MIRROR_COLOUR);
    expect(seatColour(all, 2)).toEqual(THIRD_COLOUR);
    expect(seatAccent(all, 2)).toBe(THIRD_ACCENT);
    // Repeated by seats 0 and 2: seat 2 is the mirror seat; seat 1 keeps its own.
    const split = ['spartans', 'mongols', 'spartans'] as const;
    expect(seatColour(split, 1)).toEqual(PLAYER_COLOURS.mongols);
    expect(seatColour(split, 2)).toEqual(MIRROR_COLOUR);
    // Three peoples, three own colours.
    const three = ['spartans', 'mongols', 'woodland'] as const;
    expect([0, 1, 2].map(p => seatColour(three, p))).toEqual([PLAYER_COLOURS.spartans, PLAYER_COLOURS.mongols, PLAYER_COLOURS.woodland]);
    const mains = [...Object.values(PLAYER_COLOURS), MIRROR_COLOUR].map(c => c.main);
    expect(mains).not.toContain(THIRD_COLOUR.main);
  });

  test('the save line names the sides', () => {
    expect(sidesLine(['Ann', 'Ben'], ['spartans', 'mongols'])).toBe('Ann (Spartans) against Ben (Mongols)');
    expect(sidesLine(['Ann', 'Ben', 'Cat'], ['spartans', 'mongols', 'woodland'], [0, 0, 1]))
      .toBe('Ann (Spartans) and Ben (Mongols) against Cat (Woodland Nations)');
    expect(sidesLine(['Ann', 'Ben', 'Cat'], ['spartans', 'mongols', 'woodland']))
      .toBe('Ann (Spartans) against Ben (Mongols) against Cat (Woodland Nations)');
    expect(joinAnd(['A', 'B', 'C'])).toBe('A, B and C');
  });
});
