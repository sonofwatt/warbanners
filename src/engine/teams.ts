// Teams (three player matches). Imports types only, so every engine file can use it without a cycle.
// A state with no `teams` (every two player match) puts each seat on its own team, so a foe is simply another player.
import type { MatchState, PlayerId } from './types';

// The team of seat `p`: its entry in `teams`, or the seat's own id when the match has no teams.
export function teamOf(s: Pick<MatchState, 'teams'>, p: PlayerId): number {
  return s.teams?.[p] ?? p;
}

// Are players `a` and `b` on different teams? A player is never its own foe.
export function areFoes(s: Pick<MatchState, 'teams'>, a: PlayerId, b: PlayerId): boolean {
  return a !== b && teamOf(s, a) !== teamOf(s, b);
}

// Every player on the winning team, alive or not, lowest id first; empty while the match goes on.
export function winners(s: Pick<MatchState, 'teams' | 'players' | 'winner'>): PlayerId[] {
  if (s.winner === null) return [];
  const team = teamOf(s, s.winner);
  return s.players.filter((p) => teamOf(s, p.id) === team).map((p) => p.id);
}

// The players who share `player`'s sight: the player itself, and every living teammate.
export function sightMates(s: Pick<MatchState, 'teams' | 'players'>, player: PlayerId): Set<PlayerId> {
  const out = new Set<PlayerId>([player]);
  if (s.teams === undefined) return out;
  for (const p of s.players) if (p.alive && !areFoes(s, p.id, player)) out.add(p.id);
  return out;
}

// The turns in one round: one per living player (2 in every two player match). A duration counted in stamps that
// means "until the owner's next turn" or "for N rounds" is scaled by it, so it lasts as many rounds with three seats.
export function turnsPerRound(s: Pick<MatchState, 'players'>): number {
  return s.players.filter((p) => p.alive).length;
}
