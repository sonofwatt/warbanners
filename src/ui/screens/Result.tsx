import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { winners } from '../../engine';
import type { AppState } from '../../app/store';
import { isPerson, peopleOut, personOut, roundOf } from '../../app/record';
import type { MatchRecord } from '../../app/record';
import type { MatchState, PlayerId } from '../../engine';
import { cachedTallies } from '../../app/tally';
import type { Tally } from '../../app/tally';
import { useApp } from '../../app/useApp';
import { seatAccent, seatColour } from '../art/palette';
import { BannerTile, HomeIcon } from '../icons';
import { play } from '../sound';
import type { SoundName } from '../sound';
import { T, fill, joinAnd } from '../text';

// Flat confetti around the winner's banner: [x %, y %, turn in degrees, which colour]. Fixed, so every win looks the same.
const CONFETTI: readonly [number, number, number, 'main' | 'gold' | 'grass' | 'sky'][] = [
  [8, 10, 20, 'gold'], [22, 4, -30, 'main'], [38, 14, 50, 'sky'], [62, 6, -15, 'gold'], [78, 12, 35, 'main'], [92, 4, -45, 'grass'],
  [4, 40, -20, 'main'], [14, 62, 40, 'grass'], [88, 36, 25, 'gold'], [96, 58, -35, 'sky'], [30, 30, 70, 'grass'], [72, 32, -60, 'sky'],
];

// The winning action switches straight to this screen, so the match screen never plays its sound: it is played
// here. A finished match opened from Home has no last action and stays quiet.
export function resultSound(last: AppState['last']): SoundName | null {
  return last !== null && last.events.some((e) => e.type === 'matchOver') ? 'win' : null;
}

const ROWS: readonly [keyof Tally, string][] = [
  ['dealt', T.stats.tallyDealt], ['kills', T.stats.tallyKills], ['deaths', T.stats.tallyDeaths],
  ['cities', T.stats.tallyCities], ['heroes', T.stats.tallyHeroes], ['treasures', T.stats.tallyTreasures],
];

// Whether the match ended for the people here on a resignation: the engine's resign is the last action (two seats, or
// a 0.10.0 save), or (three seats, every person out) a seat was handed to the AI after the last action.
export function endedByResign(record: MatchRecord, out: boolean): boolean {
  if (record.actions[record.actions.length - 1]?.type === 'resign') return true;
  return out && record.players.some((p) => p.kind === 'ai' && p.resigned === true && p.resignedAt === record.actions.length);
}

// The winners the heading names: the winning side's seats still in (a person who resigned or fell, or an AI seat that
// fell, is not). With no person of the winning side left in, the whole side is named, as the engine has it.
export function namedWinners(record: MatchRecord, state: MatchState): PlayerId[] {
  const all = winners(state);
  const kept = all.filter((p) => !personOut(record, state, p));
  return kept.some((p) => record.players[p]?.kind === 'human') ? kept : all;
}

// Every seat's numbers for this match, counted from its actions: a column each.
function TallyTable({ record }: { record: MatchRecord }): ReactElement {
  const t = cachedTallies(record);
  const names = record.settings.factions.map((_, i) => record.players[i]?.name ?? '');
  return (
    <table className="result-tally" data-testid="result-tally">
      <caption>{T.stats.tallyTitle}</caption>
      <thead><tr><td />{names.map((n, i) => <th key={i} scope="col">{n}</th>)}</tr></thead>
      <tbody>
        {ROWS.map(([k, label]) => (
          <tr key={k}><th scope="row">{label}</th>{names.map((_, i) => <td key={i}>{t.tallies[i]?.[k] ?? 0}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

export function Result(): ReactElement | null {
  const record = useApp((s) => s.record);
  const state = useApp((s) => s.state);
  const last = useApp((s) => s.last);
  const goHome = useApp((s) => s.goHome);
  const sending = useApp((s) => s.mode === 'online' && s.online?.sending === true);
  const played = useRef<number | null>(null);
  useEffect(() => {
    const name = resultSound(last);
    if (last === null || name === null || played.current === last.seq) return;
    played.current = last.seq;
    play(name);
  }, [last]);
  if (record === null || state === null) return null;
  // Three seats: every person here is out while AI seats play on. The screen says so, without a winner or confetti.
  const out = peopleOut(record, state);
  if (state.winner === null && !out) return null;
  const resigned = endedByResign(record, out);
  // The winning side: one player, or a team ("Ann and Ben win"), each with their people; or the people who are out.
  const side = out ? record.players.flatMap((p, i) => (isPerson(p) ? [i] : [])) : namedWinners(record, state);
  const names = side.map((p) => record.players[p]?.name ?? '');
  const heading = out
    ? (names.length <= 1 ? fill(T.ui.isOut, { name: names[0] ?? '' }) : fill(T.ui.areOut, { a: names.slice(0, -1).join(', '), b: names[names.length - 1]! }))
    : names.length <= 1 ? fill(T.ui.wins, { name: names[0] ?? '' })
      : fill(T.ui.teamWins, { a: names.slice(0, -1).join(', '), b: names[names.length - 1]! });
  const peoples = joinAnd([...new Set(side.map((p) => T.faction[state.players[p]!.faction]))]);
  // With three seats a match also ends when the last of the other side resigns, so the line names no one player.
  const resignLine = out ? (names.length === 1 ? fill(T.ui.outResigned, { name: names[0]! }) : T.ui.outResignedMany)
    : state.players.length > 2 ? T.ui.byResignationOf : T.ui.byResignation;
  const adaptive = record.players.find((p) => p.kind === 'ai' && p.level === 'adaptive');
  const seats = state.players.map((x) => x.faction);
  const shown = side[0] ?? 0;
  const colour = seatColour(seats, shown);
  const style = { '--player': colour.main, '--player-dark': colour.dark } as CSSProperties;
  return (
    <div className="screen result" style={style} data-testid="result" data-out={out ? 'true' : undefined}>
      <div className="trophy">
        {out ? null : (
          <div className="confetti" aria-hidden="true">
            {CONFETTI.map(([x, y, turn, c], i) => (
              <i key={i} className={`bit ${c}`} style={{ left: `${x}%`, top: `${y}%`, '--turn': `${turn}deg`, '--delay': `${i * 30}ms` } as CSSProperties} />
            ))}
          </div>
        )}
        <BannerTile className="result-banner" colour={colour} accent={seatAccent(seats, shown)} />
        <h1 data-testid="winner">{heading}</h1>
        <p className="result-faction">{peoples}</p>
      </div>
      <div className="result-card">
        <p>{fill(T.ui.endedOn, { n: roundOf(state) })}</p>
        <p>{resigned ? resignLine : T.ui.byLastCity}</p>
        {adaptive?.kind === 'ai' ? <p data-testid="ai-settled">{T.ai.settled(Math.round(adaptive.adapt.dial * 10))}</p> : null}
        {sending ? <p className="online-line" data-testid="result-sending" role="status">{T.ui.sending}</p> : null}
      </div>
      <TallyTable record={record} />
      <button type="button" className="primary big" data-testid="result-home" onClick={goHome}><HomeIcon />{T.ui.homeButton}</button>
    </div>
  );
}
