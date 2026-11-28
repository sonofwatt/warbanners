import type { FactionId, PlayerId } from '../../engine';

export type Ground = 'grass' | 'water' | 'rock' | 'sand' | 'fog';

/** Each ground as [top face, left wall, right wall]. The light comes from the left. */
export const GROUND: Record<Ground, readonly [string, string, string]> = {
  grass: ['#A9D975', '#86B957', '#74A54A'],
  water: ['#7CC8EE', '#57A6CF', '#4792BB'],
  rock: ['#CFC8B6', '#ABA493', '#989181'],
  sand: ['#EAD7A0', '#C9B47A', '#B5A069'],
  fog: ['#E9EEF2', '#CBD3DA', '#B9C2CA'],
};

export const SKIN = '#E8B88A';

export const PLAYER_COLOURS: Record<FactionId, { main: string; dark: string }> = {
  spartans: { main: '#B3261E', dark: '#8E1D17' },
  mongols: { main: '#2D6DB5', dark: '#1F4F87' },
  woodland: { main: '#EBAA1E', dark: '#B07A0E' },
};

export const ACCENT: Record<FactionId, string> = {
  spartans: '#C8963E',
  mongols: '#D4A72C',
  woodland: '#A4452C',
};

/** A faction's own colour: faction cards and pickers. A player on the board uses seatColour. */
export function playerColour(faction: FactionId): { main: string; dark: string } {
  return PLAYER_COLOURS[faction];
}

/** The second player's colour in a mirror match, so the two sides never look alike. */
export const MIRROR_COLOUR: { main: string; dark: string } = { main: '#6B3FA0', dark: '#4E2D77' };
export const MIRROR_ACCENT = '#C9B6E4';

/** The third seat to lead a faction already led twice in a three seat match: a deep teal of its own. */
export const THIRD_COLOUR: { main: string; dark: string } = { main: '#137A72', dark: '#0C5650' };
export const THIRD_ACCENT = '#A9E2D6';

/**
 * Which look a seat wears: 0 its faction's own, 1 the mirror colours (the second seat to lead that faction), 2 the
 * third colours (the third seat to lead it).
 */
export type Shade = 0 | 1 | 2;
export function seatShade(factions: readonly FactionId[], id: PlayerId): Shade {
  const f = factions[id];
  if (f === undefined) return 0;
  let n = 0;
  for (let j = 0; j < id; j++) if (factions[j] === f) n += 1;
  return n >= 2 ? 2 : n === 1 ? 1 : 0;
}

/** A seat that leads a faction an earlier seat leads too (mirror or third colours). */
export const mirrorSeat = (factions: readonly FactionId[], id: PlayerId): boolean => seatShade(factions, id) !== 0;

/** The colours of a shade other than the faction's own. */
export const SHADE_COLOUR: Record<1 | 2, { main: string; dark: string }> = { 1: MIRROR_COLOUR, 2: THIRD_COLOUR };
export const SHADE_ACCENT: Record<1 | 2, string> = { 1: MIRROR_ACCENT, 2: THIRD_ACCENT };

/** A player's colour: their faction's, except a later seat leading a faction an earlier seat leads. */
export function seatColour(factions: readonly FactionId[], id: PlayerId): { main: string; dark: string } {
  const f = factions[id];
  if (f === undefined) return PLAYER_COLOURS.spartans;
  const shade = seatShade(factions, id);
  return shade === 0 ? PLAYER_COLOURS[f] : SHADE_COLOUR[shade];
}

/** A player's accent, paired with seatColour. */
export function seatAccent(factions: readonly FactionId[], id: PlayerId): string {
  const f = factions[id];
  if (f === undefined) return ACCENT.spartans;
  const shade = seatShade(factions, id);
  return shade === 0 ? ACCENT[f] : SHADE_ACCENT[shade];
}

/** How one player is drawn: their colour and accent (seatLook gives a match's player; lookOf a faction's own). */
export interface Look { colour: { main: string; dark: string }; accent: string }
export const seatLook = (factions: readonly FactionId[], id: PlayerId): Look => ({ colour: seatColour(factions, id), accent: seatAccent(factions, id) });
export const factionLook = (f: FactionId): Look => ({ colour: PLAYER_COLOURS[f], accent: ACCENT[f] });
