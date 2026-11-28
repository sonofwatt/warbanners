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
import { Result } from './Result';

// The screens with three seats: the curtain, the match, the result and Home's save row.

const thinker = (): AiClient => ({ think: async (input, opts) => planTurn(input, opts), dispose: () => {} });
function fakeStore() {
  const map = new Map<string, string>();
  const kv: KeyValue = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
  const deps: Deps = { kv, now: () => 1000, newSeed: () => 7, newId: () => 'm1', ai: thinker(), sleep: async () => {} };
  return createAppStore(deps);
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

test('a team win names both winners, and the tally has a column for each seat', () => {
  const store = fakeStore();
  store.getState().startMatch(PEOPLE);
  store.getState().ready(); store.getState().run({ type: 'endTurn' });
  store.getState().ready(); store.getState().run({ type: 'endTurn' });
  store.getState().ready(); store.getState().run({ type: 'resign' });
  expect(store.getState().screen).toBe('result');
  const html = render(store, <Result />);
  expect(html).toContain('Ann and Ben win');
  expect(html).toContain(T.ui.byResignationOf);
  expect(html.match(/<th scope="col">/g)?.length).toBe(3);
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
