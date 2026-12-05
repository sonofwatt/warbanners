import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import { CONFIG, FACTIONS, MAX_SEATS, seatLayout } from '../../engine';
import type { FactionId, UnitTypeId } from '../../engine';
import { defaultName, seatNames, setupValid } from '../../app/store';
import type { SeatKind, Setup as SetupInput } from '../../app/store';
import { useApp } from '../../app/useApp';
import { FIGURES } from '../art/factionUnits';
import { seatAccent, seatColour } from '../art/palette';
import { TileBase } from '../art/tiles';
import { BannerMark, HomeIcon, TeamMark } from '../icons';
import { MAX_NAME } from '../../online/wire';
import { NameChips } from './NameChips';
import { AdvancedSection } from './Advanced';
import { INITIAL_ADVANCED } from '../../app/advanced';
import type { Advanced } from '../../app/advanced';
import { T, fill, sidesLine } from '../text';

// Each people shown by one of its own soldiers, in its colours.
const FACE: Record<FactionId, UnitTypeId> = { spartans: 'hoplite', mongols: 'horseArcher', woodland: 'skirmisher' };
const PEOPLES = Object.keys(FACTIONS) as FactionId[];
const KINDS: readonly SeatKind[] = ['human', 'easy', 'normal', 'hard', 'adaptive'];
const kindLabel = (k: SeatKind): string => (k === 'human' ? T.ui.person : T.ai.name[k]);

// One seat as the screen holds it: the name typed for a person (kept while the seat is an AI, so switching back
// brings it back), who plays it, its people and its team (0 to seats - 1). Seats 4 to 6 start as Normal AIs, since a
// big match is most often played against the AI (David, 2026-12-05: "a 1 v 5 game against ai").
interface Seat { typed: string; kind: SeatKind; faction: FactionId; team: number }
const START: readonly Seat[] = Array.from({ length: MAX_SEATS }, (_, i) => ({
  typed: '', kind: i < 3 ? 'human' : 'normal', faction: PEOPLES[i % PEOPLES.length]!, team: i,
}));
const COUNTS = Array.from({ length: MAX_SEATS - 1 }, (_, i) => i + 2);

// Who moves first, and the second player's extra start gold when there is any.
export const setupLine = (first: string, second: string, extra: number): string =>
  extra === 0 ? fill(T.ui.firstMoves, { first }) : fill(T.ui.setupLine, { first, second, n: extra });

// The same with three seats: the second and third players' extra start gold.
export const setupLine3 = (names: readonly string[]): string => {
  const g = CONFIG.startGold3;
  return fill(T.ui.setupLine3, { first: names[0]!, second: names[1]!, third: names[2]!, n: g[1] - g[0], m: g[2] - g[0] });
};

// With four to six seats: who moves first and the last seat's extra start gold.
export const setupLineN = (names: readonly string[]): string => {
  const g = seatLayout(names.length).startGold;
  return fill(T.ui.setupLineN, { first: names[0]!, n: g[g.length - 1]! - g[0]! });
};

// The quick team choices: each alone, the first player against all the others, and (with an even count) two sides
// taking turns, so neither side moves twice in a row.
type Preset = 'each' | 'oneVsAll' | 'halves';
const presetTeams = (p: Preset, n: number): number[] =>
  Array.from({ length: n }, (_, i) => (p === 'each' ? i : p === 'oneVsAll' ? (i === 0 ? 0 : 1) : i % 2));
const presetOn = (p: Preset, teams: readonly number[]): boolean => {
  const want = presetTeams(p, teams.length);
  // the same sides, whatever their numbers
  return teams.every((t, i) => teams.every((u, j) => (t === u) === (want[i] === want[j])));
};

// A seat's soldier on a grass tile, in the colours the seat plays in (a repeated people takes a second colour).
function Picture({ factions, seat }: { factions: readonly FactionId[]; seat: number }): ReactElement {
  return (
    <svg className="picture" viewBox="-31 -40 62 66" aria-hidden="true" focusable="false">
      <TileBase ground="grass" />
      {FIGURES[FACE[factions[seat]!]]({ colour: seatColour(factions, seat), accent: seatAccent(factions, seat) })}
    </svg>
  );
}

const playerVars = (factions: readonly FactionId[], seat: number): CSSProperties => {
  const c = seatColour(factions, seat);
  return { '--player': c.main, '--player-dark': c.dark } as CSSProperties;
};

function TeamPill({ team }: { team: number }): ReactElement {
  return <span className="team-pill" data-team={team}><TeamMark team={team} />{fill(T.ui.teamN, { n: team + 1 })}</span>;
}

// A seat's square: its soldier, its people, its player and its team. Tapping it opens the picker.
function SeatCard({ seat, factions, name, team, onOpen }: {
  seat: number; factions: readonly FactionId[]; name: string; team: number; onOpen: () => void;
}): ReactElement {
  return (
    <button type="button" className="seat-card" data-testid={`seat-card-${seat}`} style={playerVars(factions, seat)} onClick={onOpen} aria-haspopup="dialog">
      {seat === 0 ? <small className="seat-first">{T.ui.movesFirst}</small> : null}
      <Picture factions={factions} seat={seat} />
      <span className="faction-name">{T.faction[factions[seat]!]}</span>
      <strong className="seat-player">{name}</strong>
      <TeamPill team={team} />
      <span className="vh">{T.ui.changeSeat}</span>
    </button>
  );
}

// The picker for one seat: a sheet from the bottom with its people and its team, and Done.
function SeatPicker({ seat, factions, teams, name, onFaction, onTeam, onDone }: {
  seat: number; factions: readonly FactionId[]; teams: readonly number[]; name: string;
  onFaction: (f: FactionId) => void; onTeam: (t: number) => void; onDone: () => void;
}): ReactElement {
  const title = useId();
  const people = useId();
  const team = useId();
  const done = useRef<HTMLButtonElement>(null);
  const finish = useRef(onDone);
  finish.current = onDone;
  // Opened, the focus goes to Done; Escape closes it like Done.
  useEffect(() => {
    done.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') finish.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const options = teams.map((_, i) => i);
  return (
    <div className="picker-scrim" data-testid="seat-picker" onClick={(e) => { if (e.target === e.currentTarget) onDone(); }}>
      <section className="sheet picker" role="dialog" aria-modal="true" aria-labelledby={title} style={playerVars(factions, seat)}>
        <div className="sheet-head">
          <h2 id={title}><BannerMark colour={seatColour(factions, seat)} accent={seatAccent(factions, seat)} /><span>{name}</span></h2>
        </div>
        <span className="vh">{fill(T.ui.pickTitle, { name })}</span>
        <div className="picker-group">
          <span id={people}>{T.ui.peopleLabel}</span>
          <div className="picker-peoples" role="radiogroup" aria-labelledby={people}>
            {PEOPLES.map((f) => {
              const would = factions.map((x, i) => (i === seat ? f : x));
              const on = f === factions[seat];
              return (
                <button
                  key={f} type="button" role="radio" aria-checked={on} className={on ? 'people-chip on' : 'people-chip'}
                  data-testid={`pick-faction-${seat}-${f}`} onClick={() => onFaction(f)} style={playerVars(would, seat)}
                >
                  <Picture factions={would} seat={seat} />
                  <span>{T.faction[f]}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="picker-group">
          <span id={team}>{T.ui.teamLabel}</span>
          <div className="chips picker-teams" role="radiogroup" aria-labelledby={team}>
            {options.map((t) => {
              const on = t === teams[seat];
              return (
                <button
                  key={t} type="button" role="radio" aria-checked={on} className={on ? 'chip on' : 'chip'}
                  data-testid={`pick-team-${seat}-${t}`} onClick={() => onTeam(t)}
                ><TeamMark team={t} />{fill(T.ui.teamN, { n: t + 1 })}</button>
              );
            })}
          </div>
        </div>
        <button ref={done} type="button" className="primary big picker-done" data-testid="pick-done" onClick={onDone}>{T.ui.done}</button>
      </section>
    </div>
  );
}

export function Setup(): ReactElement {
  const startMatch = useApp((s) => s.startMatch);
  const goHome = useApp((s) => s.goHome);
  const recent = useApp((s) => s.names);
  const [count, setCount] = useState<number>(2);
  const [all, setAll] = useState<readonly Seat[]>(() => START.map((s, i) => (i === 0 ? { ...s, typed: recent[0] ?? '' } : s)));
  const [advanced, setAdvanced] = useState<Advanced>(INITIAL_ADVANCED);
  const [picking, setPicking] = useState<number | null>(null);
  const cards = useRef<HTMLDivElement>(null);

  const seats = all.slice(0, count);
  const change = (i: number, patch: Partial<Seat>): void => setAll(all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const names = seatNames(seats.map((s) => ({ name: s.kind === 'human' ? s.typed : '', kind: s.kind })));
  const factions = seats.map((s) => s.faction);
  const teams = seats.map((s) => s.team);
  const setup: SetupInput = {
    seats: seats.map((s) => ({ name: s.kind === 'human' ? s.typed : '', faction: s.faction, team: s.team, kind: s.kind })),
    advanced,
  };
  const valid = setupValid(setup);
  const typed = seats.filter((s) => s.kind === 'human').map((s) => s.typed.trim());
  // Names typed here before are offered under one field only, the first person's field still empty, so three rows of
  // the same chips never stack up.
  const offerAt = seats.findIndex((s) => s.kind === 'human' && s.typed.trim() === '');
  // A new count starts the teams over: every player on their own team.
  // Going to four or more seats, a person seat with no name typed becomes a Normal AI, so a match against five AIs
  // needs no changes seat by seat.
  const players = (n: number): void => {
    setCount(n);
    setAll(all.map((s, i) => ({ ...s, team: i, ...(n > 3 && i > 0 && s.kind === 'human' && s.typed.trim() === '' ? { kind: 'normal' as const } : {}) })));
  };
  const preset = (p: Preset): void => { const t = presetTeams(p, count); setAll(all.map((s, i) => (i < count ? { ...s, team: t[i]! } : s))); };
  const presets: Preset[] = count % 2 === 0 ? ['each', 'oneVsAll', 'halves'] : ['each', 'oneVsAll'];
  const presetLabel = (p: Preset): string => (p === 'each' ? T.ui.teamsEach : p === 'oneVsAll' ? fill(T.ui.teamsOneVsAll, { name: names[0]! }) : T.ui.teamsHalves);
  const close = (): void => {
    const seat = picking;
    setPicking(null);
    if (seat !== null) requestAnimationFrame(() => cards.current?.querySelector<HTMLElement>(`[data-testid="seat-card-${seat}"]`)?.focus({ preventScroll: true }));
  };
  const extra = CONFIG.startGold[1] - CONFIG.startGold[0];
  const line = count === 2 ? setupLine(names[0]!, names[1]!, extra) : count === 3 ? setupLine3(names) : setupLineN(names);
  const factionsLine = count === 2
    ? fill(T.ui.factionsLine, { a: names[0]!, fa: T.faction[factions[0]!], b: names[1]!, fb: T.faction[factions[1]!] })
    : sidesLine(names, factions, teams);

  return (
    <div className={`screen setup seats-${count}${count > 3 ? ' seats-many' : ''}`}>
      <div className="setup-head">
        <h1>{T.ui.setupTitle}</h1>
        <div className="chips setup-count" role="radiogroup" aria-label={T.ui.playersLabel}>
          {COUNTS.map((n) => (
            <button
              key={n} type="button" role="radio" aria-checked={n === count} className={n === count ? 'chip on' : 'chip'}
              data-testid={`players-${n}`} onClick={() => players(n)} aria-label={fill(T.ui.playersN, { n })}
            >{n}</button>
          ))}
        </div>
      </div>
      {count < 3 ? null : (
        <div className="chips setup-presets" role="group" aria-label={T.ui.teamsLabel}>
          {presets.map((p) => {
            const on = presetOn(p, teams);
            return (
              <button key={p} type="button" aria-pressed={on} className={on ? 'chip on' : 'chip'} data-testid={`teams-${p}`} onClick={() => preset(p)}>
                {presetLabel(p)}
              </button>
            );
          })}
        </div>
      )}
      <div className="setup-main">
        <div className="setup-seats">
          {seats.map((s, i) => {
            const id = `seat-name-${i}`;
            const ai = s.kind !== 'human';
            return (
              <div className="seat-row" key={i}>
                <BannerMark colour={seatColour(factions, i)} accent={seatAccent(factions, i)} />
                <label className="vh" htmlFor={id}>{fill(T.ui.nameLabel, { n: i + 1 })}</label>
                <input
                  id={id} data-testid={`name-${i}`} type="text" maxLength={MAX_NAME} disabled={ai}
                  placeholder={defaultName(i)}
                  value={ai ? names[i] : s.typed} onChange={(e) => change(i, { typed: e.target.value })}
                />
                {i === 0 ? <span className="seat-kind fixed" data-testid="seat-kind-0">{T.ui.person}</span> : (
                  <select
                    className={ai ? 'seat-kind ai' : 'seat-kind'} data-testid={`seat-kind-${i}`} aria-label={fill(T.ui.seatKindOf, { n: i + 1 })}
                    value={s.kind} onChange={(e) => change(i, { kind: e.target.value as SeatKind })}
                  >
                    {KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                  </select>
                )}
                {i !== offerAt ? null : <NameChips names={recent} taken={typed} onPick={(n) => change(i, { typed: n })} testid={`name-chip-${i}`} />}
              </div>
            );
          })}
        </div>
        <div className="seat-cards" ref={cards}>
          {seats.map((s, i) => (
            <SeatCard key={i} seat={i} factions={factions} name={names[i]!} team={s.team} onOpen={() => setPicking(i)} />
          ))}
        </div>
      </div>
      <p className="vh" data-testid="factions-line" aria-live="polite">{factionsLine}</p>
      {valid
        ? <p className="setup-line">{line}</p>
        : <p className="setup-line warn" data-testid="one-team" role="status">{T.ui.oneTeam}</p>}
      <AdvancedSection value={advanced} onChange={setAdvanced} />
      <div className="setup-row">
        <button type="button" className="primary big" data-testid="start" disabled={!valid} onClick={() => startMatch(setup)}>{T.ui.start}</button>
        <button type="button" data-testid="setup-back" onClick={goHome}><HomeIcon />{T.ui.home}</button>
      </div>
      {picking !== null && picking < count ? (
        <SeatPicker
          seat={picking} factions={factions} teams={teams} name={names[picking]!}
          onFaction={(f) => change(picking, { faction: f })} onTeam={(t) => change(picking, { team: t })} onDone={close}
        />
      ) : null}
    </div>
  );
}
