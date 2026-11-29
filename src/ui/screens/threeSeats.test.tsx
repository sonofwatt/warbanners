import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { expect, test } from 'vitest';
import { createAppStore } from '../../app/store';
import type { Deps, Setup } from '../../app/store';
import type { AiClient } from '../../app/aiClient';
import { planTurn } from '../../ai/plan';
import type { KeyValue } from '../../app/saves';
import { StoreContext } from '../../app/useApp';
import { T } from '../text';
import { Home } from './Home';
import { Match } from './Match';
import { Pass } from './Pass';
import { endedByResign, Result } from './Result';
import { hashState, replay } from '../../engine';
import type { Action, MatchSettings } from '../../engine';
import { newRecord } from '../../app/record';
import type { MatchRecord } from '../../app/record';
import { writeSave } from '../../app/saves';

// The screens with three seats: the curtain, the match, the result and Home's save row.

const thinker = (): AiClient => ({ think: async (input, opts) => planTurn(input, opts), dispose: () => {} });
const kvs = new WeakMap<object, KeyValue>();
function fakeStore() {
  const map = new Map<string, string>();
  const kv: KeyValue = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
  const deps: Deps = { kv, now: () => 1000, newSeed: () => 7, newId: () => 'm1', ai: thinker(), sleep: async () => {} };
  const store = createAppStore(deps);
  kvs.set(store, kv);
  return store;
}
const kvOf = (store: ReturnType<typeof fakeStore>): KeyValue => kvs.get(store)!;
async function settle(done: () => boolean, limit = 20_000): Promise<void> {
  for (let i = 0; i < limit && !done(); i++) await new Promise(r => setTimeout(r, 0));
}
const render = (store: ReturnType<typeof fakeStore>, el: ReactElement): string =>
  renderToStaticMarkup(<StoreContext.Provider value={store}>{el}</StoreContext.Provider>);

const PEOPLE: Setup = { seats: [
  { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
  { name: 'Ben', faction: 'spartans', team: 0, kind: 'human' },
  { name: 'Cat', faction: 'mongols', team: 1, kind: 'human' },
] };

test('the curtain passes to each of three people in turn', () => {
  const store = fakeStore();
  store.getState().startMatch(PEOPLE);
  expect(render(store, <Pass />)).toContain("I&#x27;m Ann");
  store.getState().ready(); store.getState().run({ type: 'endTurn' });
  expect(render(store, <Pass />)).toContain("I&#x27;m Ben");
  store.getState().ready(); store.getState().run({ type: 'endTurn' });
  expect(render(store, <Pass />)).toContain("I&#x27;m Cat");
});

test('the match screen draws a three seat board for the viewer', () => {
  const store = fakeStore();
  store.getState().startMatch(PEOPLE);
  store.getState().ready();
  const html = render(store, <Match />);
  expect(html).toContain('data-testid="end-turn"');
  expect(html).toContain('Ann');
});

test('a team win names both winners, and the tally has a column for each seat (a 0.10.0 save with an engine resign)', () => {
  const settings: MatchSettings = { seed: 7, factions: ['spartans', 'spartans', 'mongols'], teams: [0, 0, 1] };
  const actions: Action[] = [{ type: 'endTurn' }, { type: 'endTurn' }, { type: 'resign' }];
  const state = replay(settings, actions);
  const store = fakeStore();
  const rec: MatchRecord = { ...newRecord('old', settings, ['Ann', 'Ben', 'Cat'], 1), actions, snapshot: { count: 3, hash: hashState(state), state } };
  writeSave(kvOf(store), rec, state);
  store.getState().resume('old');
  expect(store.getState().screen).toBe('result');
  const html = render(store, <Result />);
  expect(html).toContain('Ann and Ben win');
  expect(html).toContain(T.ui.byResignationOf);
  expect(html.match(/<th scope="col">/g)?.length).toBe(3);
});

test('pass-the-phone with an AI seat: both people resign, the AI takes each seat, and the result says the last resigned', async () => {
  const store = fakeStore();
  const get = store.getState;
  store.getState().startMatch({ seats: [
    { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
    { name: 'Ben', faction: 'mongols', team: 1, kind: 'human' },
    { name: '', faction: 'woodland', team: 2, kind: 'easy' },
  ] });
  get().ready(); get().run({ type: 'resign' });
  await settle(() => !get().aiBusy && get().state!.current === 1);
  // The curtain names Ben, never Ann again.
  expect(render(store, <Pass />)).toContain("I&#x27;m Ben");
  get().ready(); get().run({ type: 'resign' });
  expect(get().screen).toBe('result');
  const html = render(store, <Result />);
  expect(html).toContain('Ann and Ben are out');
  expect(html).toContain(T.ui.outResignedMany);
  expect(html).not.toContain('confetti');
}, 60_000);

test('endedByResign: the engine resign last, or every person out with the last of them resigned to the AI', () => {
  const settings: MatchSettings = { seed: 1, factions: ['spartans', 'mongols', 'woodland'] };
  const annAi = { name: 'Ann', kind: 'ai', level: 'normal', salt: 1, adapt: { dial: 0.5, trend: 0 }, resigned: true } as const;
  expect(endedByResign({ ...newRecord('x', settings, ['Ann', 'Ben', 'Cat'], 1), actions: [{ type: 'endTurn' }, { type: 'resign' }] }, true)).toBe(true);
  // No seat resigned to the AI and no engine resign last: not a resignation.
  expect(endedByResign({ ...newRecord('y', settings, ['Ann', 'Ben', 'Cat'], 1), actions: [{ type: 'endTurn' }] }, true)).toBe(false);
  // Ben was out before the last action (a 0.10.0 engine resign); Ann resigned to the AI after it: a resignation.
  expect(endedByResign({ ...newRecord('z', settings, [annAi, 'Ben', 'Cat'], 1), actions: [{ type: 'endTurn' }, { type: 'resign' }, { type: 'endTurn' }] }, true)).toBe(true);
  // Every person resigned to the AI: a resignation, with no replay needed.
  expect(endedByResign({ ...newRecord('w', settings, [annAi, { ...annAi, name: 'Ben' }, 'Cat'], 1), actions: [] }, true)).toBe(true);
  // Not over for the people: never a resignation without the engine's.
  expect(endedByResign({ ...newRecord('v', settings, [annAi, 'Ben', 'Cat'], 1), actions: [] }, false)).toBe(false);
});

test("Home's save row shows three banners and the sides", () => {
  const store = fakeStore();
  store.getState().startMatch(PEOPLE);
  store.getState().goHome();
  const html = render(store, <Home />);
  expect(html).toContain('Ann (Spartans) and Ben (Spartans) against Cat (Mongols)');
  const row = html.slice(html.indexOf('data-testid="save"'));
  expect(row.slice(0, row.indexOf('save-text')).match(/banner-mark/g)?.length).toBe(3);
});

test('every person out against AI seats: the result says so, with no winner and no confetti', () => {
  const store = fakeStore();
  store.getState().startMatch({ seats: [
    { name: 'Ann', faction: 'spartans', team: 0, kind: 'human' },
    { name: '', faction: 'mongols', team: 1, kind: 'easy' },
    { name: '', faction: 'woodland', team: 2, kind: 'easy' },
  ] });
  store.getState().run({ type: 'resign' });
  const html = render(store, <Result />);
  expect(html).toContain('Ann is out');
  expect(html).toContain('Ann resigned.');
  expect(html).not.toContain('confetti');
  expect(html).not.toContain(' win<');
});
