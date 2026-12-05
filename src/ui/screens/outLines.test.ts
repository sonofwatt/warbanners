import { expect, test } from 'vitest';
import { createMatch } from '../../engine';
import type { FactionId, MatchState } from '../../engine';
import { outLines } from './outLines';

// The knocked out lines (David, 2026-12-05): who went out and who knocked them out, "Unseen team" for one never met.

const F: FactionId[] = ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'];
const NAMES = ['Ann', 'Normal AI', 'Normal AI 3', 'Normal AI 4', 'Normal AI 5', 'Normal AI 6'];

/** A six seat match with `teams`, player `by` to move, and player `out` knocked out in `after`. */
function knock(teams: number[], by: number, out: number[], alsoOut: number[] = []): { before: MatchState; after: MatchState } {
  const before = createMatch({ seed: 7, factions: F, teams });
  before.current = by;
  const after = structuredClone(before);
  for (const p of [...out, ...alsoOut]) after.players[p]!.alive = false;
  return { before, after };
}
const ev = (...ps: number[]) => ps.map((player) => ({ type: 'eliminated' as const, player }));

test('a met player knocked out by a met player is named, and so is the one who did it', () => {
  const { before, after } = knock([0, 1, 2, 3, 4, 5], 1, [2]);
  expect(outLines(ev(2), before, after, 0, new Set([0, 1, 2]), NAMES)).toEqual(['Normal AI 3 has been eliminated by Normal AI']);
});

test('one never met is an unseen team; an unseen knocker is an unseen team too', () => {
  const { before, after } = knock([0, 1, 2, 3, 4, 5], 1, [2]);
  expect(outLines(ev(2), before, after, 0, new Set([0, 1]), NAMES)).toEqual(['Unseen team has been eliminated by Normal AI']);
  expect(outLines(ev(2), before, after, 0, new Set([0]), NAMES)).toEqual(['Unseen team has been eliminated']);
  expect(outLines(ev(2), before, after, 0, new Set([0, 2]), NAMES)).toEqual(['Normal AI 3 has been eliminated by an unseen team']);
});

test('the last player of a team of two or more names the team; one whose team plays on is named', () => {
  const teams = [0, 1, 1, 2, 2, 2];
  const last = knock(teams, 0, [2], [1]);
  expect(outLines(ev(2), last.before, last.after, 0, new Set([0, 1, 2]), NAMES)).toEqual(['Team 2 has been eliminated by Ann']);
  const first = knock(teams, 0, [1]);
  expect(outLines(ev(1), first.before, first.after, 0, new Set([0, 1, 2]), NAMES)).toEqual(['Normal AI has been eliminated by Ann']);
});

test('a resignation says so; only knocked out events make lines', () => {
  const { before, after } = knock([0, 1, 2, 3, 4, 5], 3, [3]);
  expect(outLines(ev(3), before, after, 0, new Set([0, 3]), NAMES)).toEqual(['Normal AI 4 has resigned']);
  expect(outLines([{ type: 'endTurn' } as never], before, after, 0, new Set([0]), NAMES)).toEqual([]);
});
