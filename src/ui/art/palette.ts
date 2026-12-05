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

/** Four to six seat matches (2026-12-05): three more colours, so six players never look alike. */
export const MAGENTA_COLOUR: { main: string; dark: string } = { main: '#B8326F', dark: '#8A2453' };
export const MAGENTA_ACCENT = '#F1C2D8';
export const SLATE_COLOUR: { main: string; dark: string } = { main: '#454B57', dark: '#2F343D' };
export const SLATE_ACCENT = '#D5DAE2';
export const PINE_COLOUR: { main: string; dark: string } = { main: '#2C7A3F', dark: '#1F5A2E' };
export const PINE_ACCENT = '#C3E6B4';

/**
 * Which look a seat wears: 0 its faction's own, else the number of a spare colour (1 the mirror colours, 2 the third,
 * 3 to 5 the six seat ones). A seat wears its faction's own colours unless an earlier seat leads the same faction; then
 * it takes the first spare colour no earlier seat wears, so no two seats share a colour. With two or three seats this
 * gives what it always did: the second seat on a faction 1, the third 2.
 */
export type Shade = 0 | 1 | 2 | 3 | 4 | 5;
export type Spare = Exclude<Shade, 0>;
export function seatShade(factions: readonly FactionId[], id: PlayerId): Shade {
  if (factions[id] === undefined) return 0;
  let next = 1;
  let mine: Shade = 0;
  for (let j = 0; j <= id; j++) {
    const f = factions[j]!;
    const own = factions.slice(0, j).indexOf(f) === -1;
    const shade: Shade = own ? 0 : (next++ as Shade);
    if (j === id) mine = shade;
  }
  return mine;
}

/** Whether a seat wears other colours than its faction's own (a later seat on a faction an earlier seat leads). */
export const mirrorSeat = (factions: readonly FactionId[], id: PlayerId): boolean => seatShade(factions, id) !== 0;

/** The colours of each spare shade. */
export const SHADE_COLOUR: Record<Spare, { main: string; dark: string }> = { 1: MIRROR_COLOUR, 2: THIRD_COLOUR, 3: MAGENTA_COLOUR, 4: SLATE_COLOUR, 5: PINE_COLOUR };
export const SHADE_ACCENT: Record<Spare, string> = { 1: MIRROR_ACCENT, 2: THIRD_ACCENT, 3: MAGENTA_ACCENT, 4: SLATE_ACCENT, 5: PINE_ACCENT };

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
