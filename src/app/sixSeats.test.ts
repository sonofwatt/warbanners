import { expect, test } from 'vitest';
import { seatNames, setupValid, defaultName } from './store';
import type { Setup } from './store';
import { INITIAL_ADVANCED } from './advanced';

// Four to six player matches (David, 2026-12-05): a 1 against 5 match against the AI.

const seats = (n: number, teams: number[]): Setup => ({
  seats: Array.from({ length: n }, (_, i) => ({ name: i === 0 ? 'Ann' : '', faction: 'spartans' as const, team: teams[i]!, kind: i === 0 ? 'human' as const : 'normal' as const })),
  advanced: INITIAL_ADVANCED,
});

test('a six seat setup is valid with two or more teams, teams up to 5; seven seats are not', () => {
  expect(setupValid(seats(6, [0, 1, 1, 1, 1, 1]))).toBe(true);
  expect(setupValid(seats(6, [0, 1, 2, 3, 4, 5]))).toBe(true);
  expect(setupValid(seats(6, [1, 1, 1, 1, 1, 1]))).toBe(false);
  expect(setupValid(seats(6, [0, 1, 1, 1, 1, 6]))).toBe(false);
  expect(setupValid(seats(7, [0, 1, 1, 1, 1, 1, 1]))).toBe(false);
});

test('six seats get distinct names: Player 1 to 6 for people, numbered AIs', () => {
  expect(defaultName(5)).toBe('Player 6');
  const names = seatNames(seats(6, [0, 1, 1, 1, 1, 1]).seats);
  expect(names[0]).toBe('Ann');
  expect(new Set(names).size).toBe(6);
});

test('the turn number counts rounds of the living seats: one out does not hold it back', async () => {
  const { roundOf } = await import('./record');
  const { createMatch, applyAction } = await import('../engine');
  let s = createMatch({ seed: 3, factions: ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'] });
  s.players[2]!.alive = false;
  s.units = s.units.filter((u) => u.owner !== 2);
  for (let i = 0; i < 5; i++) { expect(roundOf(s)).toBe(1); const r = applyAction(s, { type: 'endTurn' }); if (!r.ok) throw new Error(r.reason); s = r.state; }
  expect(s.current).toBe(0);
  expect(roundOf(s)).toBe(2);
});
