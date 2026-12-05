// The line over the board when a player is knocked out (David, 2026-12-05): who went out and who knocked them out,
// or "Unseen team" for one the viewer has never met. A team of two or more is named as the team once its last player
// goes; a player whose team plays on, or who plays alone, is named.
import { playerView, teamOf } from '../../engine';
import type { GameEvent, MatchState, PlayerId } from '../../engine';
import { T, fill } from '../text';

/** The players the viewer has met in this state: their own, any whose unit it sees or whose city lies on its map. */
export function metIn(s: MatchState, viewer: PlayerId): Set<PlayerId> {
  const v = playerView(s, viewer);
  const out = new Set<PlayerId>([viewer]);
  for (const u of v.units) out.add(u.owner);
  for (const c of v.cities) out.add(c.owner);
  return out;
}

/**
 * The lines for one accepted action: one per player it knocked out, in order. `before` is the state the action was
 * taken in (its acting player knocked them out, or resigned), `after` the state it made, `met` the players the viewer
 * met before it and `names` each seat's name.
 */
export function outLines(events: readonly GameEvent[], before: MatchState, after: MatchState, viewer: PlayerId, met: ReadonlySet<PlayerId>, names: readonly string[]): string[] {
  const by = before.current;
  const seen = new Set(met);
  for (const p of metIn(before, viewer)) seen.add(p);
  const out: string[] = [];
  for (const e of events) {
    if (e.type !== 'eliminated') continue;
    const p = e.player;
    const team = teamOf(after, p);
    const mates = after.players.filter((x) => teamOf(after, x.id) === team);
    const teamOut = mates.length > 1 && mates.every((x) => !x.alive);
    const who = teamOut ? fill(T.ui.teamN, { n: team + 1 }) : names[p] ?? '';
    const byName = seen.has(by) ? names[by] ?? '' : T.ui.outByUnseen;
    if (by === p) out.push(seen.has(p) ? fill(T.ui.outResigned2, { who }) : T.ui.outUnseen);
    else if (!seen.has(p)) out.push(seen.has(by) ? fill(T.ui.outUnseenBy, { by: byName }) : T.ui.outUnseen);
    else out.push(fill(T.ui.outBy, { who, by: byName }));
  }
  return out;
}
