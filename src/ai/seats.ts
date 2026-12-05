// Seats and teams as the AI reads them from a believed state (three player matches). In a two player match every
// helper here gives exactly what the old two player code did: the other player is the foe, and the map is mirrored.
import { areFoes, mirror, rotate, seatLayout, turn60 } from '../engine';
import type { City, Hex, MatchState, PlayerId } from '../engine';

// Is player `p` a foe of `me`? Never itself, never an ally.
export function foe(b: Pick<MatchState, 'teams'>, p: PlayerId, me: PlayerId): boolean {
  return areFoes(b, p, me);
}

// Is `p` a living foe of `me`?
export function liveFoe(b: Pick<MatchState, 'teams' | 'players'>, p: PlayerId, me: PlayerId): boolean {
  return areFoes(b, p, me) && b.players[p]?.alive === true;
}

// Could `me` take this city: a foe's, or one left by a player who is out (an ally who resigned included).
export function takeable(b: Pick<MatchState, 'teams' | 'players'>, c: Pick<City, 'owner'>, me: PlayerId): boolean {
  return c.owner !== me && (areFoes(b, c.owner, me) || b.players[c.owner]?.alive !== true);
}

// The starting capital of each seat.
export function startCapitals(seats: number): readonly string[] {
  return seatLayout(seats).capitals;
}

// The tiles the map's symmetry makes alike to `h`: its mirror with two seats, its two rotations with three, its five
// turns with four to six (one map of six starts, used or not).
export function imagesOf(seats: number, h: Hex): Hex[] {
  if (seats === 2) return [mirror(h)];
  if (seats === 3) { const once = rotate(h); return [once, rotate(once)]; }
  const out: Hex[] = [];
  let a = h;
  for (let i = 0; i < 5; i++) { a = turn60(a); out.push(a); }
  return out;
}
