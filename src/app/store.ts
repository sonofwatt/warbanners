import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import { applyAction, areFoes, createMatch, hashState, maxHpOf, playerView, winners, MAX_SEATS } from '../engine';
import type { Action, FactionId, GameEvent, MatchSettings, MatchState, PlayerId } from '../engine';
import { adaptStep, betweenMatches, gapOf } from '../ai/adapt';
import type { AdaptState } from '../ai/adapt';
import { afterAct, afterThink, aiStep, FIRST_THINK_MS, REPLAN_MS, START } from '../ai/driver';
import type { Cursor } from '../ai/driver';
import { aiInputFor } from '../ai/input';
import { LEVEL_DIAL } from '../ai/types';
import type { AiLevel } from '../ai/types';
import { watchMs } from '../ui/board/effects';
import { advancedPart } from './advanced';
import type { Advanced } from './advanced';
import { movesWalk3d } from '../ui/terrain3d/option';
import { afterAction, indexActions, isOffered, NONE, nextUnit as nextUnitOf, offered, tap as tapLogic } from '../ui/interaction';
import type { Armed, Hit, Selection } from '../ui/interaction';
import { T, fill } from '../ui/text';
import { netReady } from '../netReady';
import { BUILD } from '../version';
import type { Net } from '../net/net';
import type { SessionView } from '../online/session';
import { codeFromSearch } from '../online/wire';
import type { ClockSec } from '../online/wire';
import { createAiClient, isSuperseded } from './aiClient';
import { createOnlineSide, onPageVisible, realTimer, setRoomInUrl } from './onlineStore';
import type { AiClient } from './aiClient';
import { readDial, writeDial } from './aiMemory';
import { readHealing, stillHealing, writeHealing } from './healing';
import { digestFor } from './digest';
import type { DigestLine, TurnStep } from './digest';
import { append, isPerson, newRecord, overForPeople, resignToAi, restore, setAdapt } from './record';
import type { MatchRecord, Seat } from './record';
import { listOnline, takePendingRoom } from './onlineList';
import type { OnlineEntry } from './onlineList';
import { forgetPlayer as forgetStats, isCounted, pruneLines, linesFor, matchKey, readLines, recentNames, recordLines, rememberNames } from './stats';
import type { StatLine } from './stats';
import { deleteSave, listSaves, readSave, withSave, writeSave } from './saves';
import type { KeyValue, SaveSummary } from './saves';
import type { UpdateState, Updater } from './update';

export interface Deps {
  kv: KeyValue; now(): number; newSeed(): number; newId(): string; updater?: Updater;
  ai: AiClient; sleep(ms: number): Promise<void>;
  // Online play. All optional, so plan 2's and 3's deps stand as they are; without openNet and netReady there is none.
  openNet?: () => Promise<Net>;                 // loads src/net on first use: Firebase never loads for local play
  online?: () => boolean;                       // the platform says it has a connection
  roomFromUrl?: () => string | null;            // ?room= in the address the app was opened with
  roomToUrl?: (code: string) => void;           // the room the player is in, kept in the address so a reload comes back
  clearRoomFromUrl?: () => void;                // on leaving, so a reload does not reopen a room the player has left
  inviteBase?: () => string;                    // origin plus the base path, for the invite link
  build?: string;
  setTimer?: (fn: () => void, ms: number) => () => void;
  pause?: () => Promise<void>;                  // the session's pause between replay chunks; tests pass their own
  netReady?: () => boolean;                     // this build has a Firebase backend to talk to
  onVisible?: (fn: () => void) => () => void;   // fn on each return of the page to view; returns the unsubscribe
}
// Who sits in a seat at setup: a person, or the AI at a level.
export type SeatKind = 'human' | AiLevel;
// One seat at setup. `team` is 0, 1 or 2; seats on one team are allies. An AI seat's name may be left blank (its
// level's name is used).
export interface SetupSeat { name: string; faction: FactionId; team: number; kind: SeatKind }
// Two or three seats, the first always a person, on at least two teams. advanced: the defaults if left out.
export interface Setup { seats: SetupSeat[]; advanced?: Partial<Advanced> }

// The two seat setup in the shape the setup screen had before three seats: the first a person, the second a person
// or the AI ('human' if left out), on teams 0 and 1.
export interface PairSetup { names: readonly [string, string]; factions: readonly [FactionId, FactionId]; second?: SeatKind; advanced?: Partial<Advanced> }
export function pairSetup(p: PairSetup): Setup {
  const second = p.second ?? 'human';
  return {
    seats: [
      { name: p.names[0], faction: p.factions[0], team: 0, kind: 'human' },
      { name: second === 'human' ? p.names[1] : '', faction: p.factions[1], team: 1, kind: second },
    ],
    ...(p.advanced !== undefined ? { advanced: p.advanced } : {}),
  };
}

// The names a setup's seats play under: a blank person is "Player n"; a blank AI is its level's name, numbered when an
// earlier seat has that name. The setup screen shows the same names.
export function seatNames(seats: readonly Pick<SetupSeat, 'name' | 'kind'>[]): string[] {
  const taken: string[] = [];
  return seats.map((s, i) => {
    const typed = s.name.trim();
    let name = typed !== '' ? typed : s.kind === 'human' ? defaultName(i) : T.ai.name[s.kind];
    if (s.kind !== 'human' && taken.includes(name)) name = `${name} ${i + 1}`;
    taken.push(name);
    return name;
  });
}

// A person's name when none is typed: "Player 1" to "Player 6".
export const defaultName = (i: number): string => fill(T.ui.playerN, { n: i + 1 });

// Whether a setup can start: two to six seats, a person first, teams 0 to seats - 1 with at least two of them.
export function setupValid(setup: Setup): boolean {
  const s = setup.seats;
  if (s.length < 2 || s.length > MAX_SEATS) return false;
  if (s[0]!.kind !== 'human') return false;
  if (!s.every(x => Number.isInteger(x.team) && x.team >= 0 && x.team < s.length)) return false;
  return new Set(s.map(x => x.team)).size >= 2;
}
export type Screen = 'home' | 'setup' | 'stats' | 'pass' | 'match' | 'result' | 'onlineSetup' | 'lobby' | 'join';
export type Notice = 'saveFailed' | 'saveRepaired' | 'saveDropped' | 'saveUnreadable' | 'saveOldVersion' | 'blockedUnseen' | 'aiPassed'
  | 'needsConnection' | 'notSetUp' | 'serverOutOfDate' | 'roomGone' | 'updateDuringOnline'
  | 'onlineListDropped' | 'onlineListFailed' | 'resignLost';

// The least time the person gets to watch an AI action they can see.
export const AI_STEP_MS = 450;
export { FIRST_THINK_MS, REPLAN_MS };

export interface AppState {
  screen: Screen;
  record: MatchRecord | null; state: MatchState | null;
  viewer: PlayerId | null;          // whose view may be drawn; null whenever the curtain is up or no match is open
  selection: Selection;
  last: { seq: number; events: GameEvent[]; before: MatchState } | null;   // the last accepted action, for effects and sound
  digest: DigestLine[];
  notice: Notice | null;
  saves: SaveSummary[];
  update: UpdateState;              // what the service worker has reported
  aiBusy: boolean;                  // the AI is playing its turn; the person can only watch or go home
  statLines: StatLine[];            // this phone's player stats, read when the Stats screen opens
  names: string[];                  // names typed here before, newest first, to offer at setup
  openStats(): void;
  forgetPlayer(name: string): void; // drops a name and its stats from this phone
  openSetup(): void; startMatch(setup: Setup): void; resume(id: string): void; removeSave(id: string): void;
  ready(): void;                    // the player named on the curtain now has the phone
  tap(hit: Hit): void; run(action: Action): void; arm(armed: Armed | null): void; select(sel: Selection): void;
  nextUnit(): void;                 // selects the next of the viewer's units that can still act
  healing: number[];                // hunker until healed: units resting until healed, which Next unit skips (healing.ts)
  hunkerUntilHealed(unit: number): void;   // hunkers the unit and marks it resting until it is healed
  setUpdate(s: UpdateState): void;
  applyUpdate(confirmed?: boolean): void;   // a new build is applied only from home; with an unfinished online match, only once confirmed === true
  goHome(): void; dismissNotice(): void; dismissDigest(): void;
  recover(): void;                  // back to home after a screen failed to draw, keeping every save

  mode: 'local' | 'online';
  online: SessionView | null;       // the open session's view; null in local mode
  onlineList: OnlineEntry[];        // this phone's online matches, for Home
  inviteLink: string | null;        // for the lobby's share button
  openOnline(): void;               // the online setup screen
  openJoin(): void;                 // the join screen, with a code field
  createRoom(input: { name: string; factions: [FactionId, FactionId]; clock: ClockSec }): Promise<void>;   // the host's side, then the guest's
  openRoom(code: string): void;     // from a link, a typed code, or Continue on Home
  joinAs(name: string): Promise<void>;
  takeSeat(seat: PlayerId): Promise<void>;
  setLobby(patch: { clock?: ClockSec; hostFaction?: FactionId; guestFaction?: FactionId; name?: string }): void;
  startOnline(advanced?: Partial<Advanced>): void;   // host only; advanced: the match options, the defaults if left out
  resignOnline(): void;             // on either player's turn: the Menu's Resign in online mode
  onlineBlocked(): 'notSetUp' | 'needsConnection' | null;   // why Home cannot offer online play now; never loads src/net
  forgetRoom(code: string): void;   // Home's remove: forget it here, and delete the room when made here and over
  updateForRoom(): void;            // the join screen on a newer room: remember the room, then Home to update
}

type AiSeat = Extract<Seat, { kind: 'ai' }>;
const END_TURN: Action = { type: 'endTurn' };

// The one person's seat in a match against the AI, or null in a match between people. A seat a person resigned to the
// AI still counts, so a match between people keeps its curtain when one of them resigns.
export function soloSeat(record: MatchRecord): PlayerId | null {
  const people = record.players.flatMap((p, i) => (isPerson(p) ? [i] : []));
  return people.length === 1 ? people[0]! : null;
}

// The seats people still play, in seat order (a seat resigned to the AI is not among them).
export const peopleOf = (record: MatchRecord): PlayerId[] => record.players.flatMap((p, i) => (p.kind === 'human' ? [i] : []));

// The next person to move from the seat whose turn it is, in turn order (skipping AI seats and players who are out):
// the name the curtain shows while AI seats play behind it. Null when no person is left in the match.
export function nextPerson(record: MatchRecord, state: MatchState): PlayerId | null {
  const n = state.players.length;
  for (let i = 0; i < n; i++) {
    const p = (state.current + i) % n;
    if (record.players[p]?.kind === 'human' && state.players[p]?.alive !== false) return p;
  }
  return null;
}

const aiSeatAt = (record: MatchRecord, p: PlayerId): AiSeat | null => {
  const seat = record.players[p];
  return seat !== undefined && seat.kind === 'ai' ? seat : null;
};

// The AI's turn has not started when nothing of it is saved: the match is new or the last action ended a turn.
const turnFresh = (record: MatchRecord): boolean => {
  const lastAction = record.actions[record.actions.length - 1];
  return lastAction === undefined || lastAction.type === 'endTurn';
};

export function createAppStore(deps: Deps): StoreApi<AppState> {
  let seq = 0;
  // What happened since each person's own turn ended, for their turn report: every accepted action is added to the
  // log of each person whose turn it is not, and a person's log is read and emptied as their turn comes round.
  const logs = new Map<PlayerId, TurnStep[]>();
  const resetLogs = (): void => { logs.clear(); };
  const takeDigest = (p: PlayerId): DigestLine[] => { const lines = digestFor(p, logs.get(p) ?? []); logs.set(p, []); return lines; };
  let aiRun = 0;                    // which AI loop may still act; opening or leaving a match stops the one running
  const kv = deps.kv;
  // Names typed at setup, kept to offer next time. The default names stand for a blank field and are not offered.
  const rememberTyped = (names: readonly string[]): void => {
    rememberNames(kv, names.filter(n => !Array.from({ length: MAX_SEATS }, (_, i) => defaultName(i)).includes(n)));
  };


  const store = createStore<AppState>((set, get) => {
    // Opens a match. Between two people it opens behind the curtain: nobody's view is drawn until ready(). Against
    // the AI there is no curtain: the person's view is drawn at once, and the AI plays at once if it is to move.
    // AI seats play at once wherever they are to move: on the person's screen in a solo match, behind the curtain
    // when people share the phone.
    const openMatch = (record: MatchRecord, state: MatchState, extra: Partial<AppState> = {}): void => {
      resetLogs();
      aiRun += 1;
      closeSession();
      const solo = soloSeat(record);
      const over = overForPeople(record, state);
      set({
        screen: over ? 'result' : solo !== null ? 'match' : 'pass', record, state, viewer: over ? null : solo,
        selection: NONE, last: null, digest: [], saves: listSaves(kv), aiBusy: false,
        mode: 'local', online: null, inviteLink: null, ...extra,
      });
      if (!over && aiSeatAt(record, state.current) !== null) void playAi();
    };

    // The turn has passed (the state's current seat is to move): to an AI seat, which plays at once, or to a person,
    // who gets the report of what happened since their own turn (between people, behind the curtain first).
    const handOver = (patch: Partial<AppState>, record: MatchRecord, state: MatchState): void => {
      const solo = soloSeat(record);
      const curtain: Partial<AppState> = solo === null ? { screen: 'pass', viewer: null } : {};
      if (aiSeatAt(record, state.current) !== null) {
        set({ ...patch, ...curtain, selection: NONE, ...(solo === null ? { digest: [] } : {}) });
        void playAi();
        return;
      }
      set({ ...patch, ...curtain, selection: NONE, aiBusy: false, digest: takeDigest(state.current) });
    };

    // Writes the dial an adaptive AI ended a match on, nudged by who won, under the person's name. With three seats
    // the dial is the first adaptive AI that played against the person (an adaptive ally's is not written).
    const remember = (record: MatchRecord, state: MatchState): void => {
      const solo = soloSeat(record);
      if (solo === null || !overForPeople(record, state)) return;
      const ai = record.players.find((p, i): p is AiSeat => p.kind === 'ai' && p.level === 'adaptive' && areFoes(state, i, solo));
      if (ai === undefined) return;
      writeDial(kv, record.players[solo]!.name, betweenMatches(ai.adapt.dial, state.winner !== null && winners(state).includes(solo) && state.players[solo]!.alive ? 'person' : 'ai'));
    };

    // An action the engine accepted, from a person or the AI: append it, save, log it for the digest, and hand it to
    // the screen as `last`. Returns the state change for the caller to complete.
    const commit = (record: MatchRecord, before: MatchState, action: Action, res: { state: MatchState; events: GameEvent[] }): Partial<AppState> => {
      const next = append(record, action, res.state, deps.now());
      const saved = writeSave(kv, next, res.state);
      const step: TurnStep = { before, after: res.state, events: res.events };
      for (const p of peopleOf(record)) {
        if (p === before.current || res.state.players[p]?.alive === false) continue;   // an out person reads no report
        const log = logs.get(p);
        if (log === undefined) logs.set(p, [step]); else log.push(step);
      }
      seq += 1;
      const patch: Partial<AppState> = {
        record: next, state: res.state, saves: withSave(get().saves, saved), last: { seq, events: res.events, before },
      };
      // A failure is reported at once; a later save that works makes the report out of date, so it goes. So does a
      // refused move's explanation once something else happened.
      const notice = get().notice;
      if (!saved.saved) patch.notice = 'saveFailed';
      else if (saved.droppedUnfinished) patch.notice = 'saveDropped';
      else if (notice === 'saveFailed' || notice === 'blockedUnseen') patch.notice = null;
      if (overForPeople(next, res.state)) remember(next, res.state);
      return patch;
    };

    // A person's action: only on the match screen, only on their own turn, never while the AI plays.
    const accept = (action: Action): void => {
      const { record, state, viewer, selection, aiBusy } = get();
      if (get().screen !== 'match' || record === null || state === null || viewer === null || viewer !== state.current || aiBusy) return;
      if (isOnline()) { acceptOnline(action); return; }
      // Three seats here: a resign hands the seat to the AI, with no action for the engine.
      if (action.type === 'resign' && state.players.length > 2) { resignHere(record, state, viewer); return; }
      const res = applyAction(state, action);
      if (!res.ok) {
        // The screen offered this from what the person knows, so something they cannot see is in the way.
        if (isOffered(state, viewer, action) && get().notice !== 'saveFailed') {
          set({ notice: 'blockedUnseen' });
        }
        return;
      }
      const patch = commit(record, state, action, res);
      // The match is won, or (three seats) every person is out: it is over for the people here.
      if (overForPeople(record, res.state)) {
        set({ ...patch, screen: 'result', viewer: null, selection: NONE });
      } else if (action.type === 'endTurn' || res.state.current !== state.current) {
        // An end of turn, or (three seats) a resignation the match goes on after: the next seat is to move.
        handOver(patch, record, res.state);
      } else {
        set({ ...patch, selection: afterAction(selection, playerView(res.state, viewer), offered(res.state, viewer)) });
      }
    };

    // A person resigns in a three seat local match: their seat becomes a Normal AI under their name, marked resigned,
    // and they are out. With every person out the match is over for the people here; otherwise the AI finishes this
    // turn of the seat (between people, behind the curtain) and plays it from then on.
    const resignHere = (record: MatchRecord, state: MatchState, seat: PlayerId): void => {
      if (record.players[seat]?.kind !== 'human') return;
      const next = resignToAi(record, seat, deps.newSeed() >>> 0, deps.now());
      const saved = writeSave(kv, next, state);
      logs.delete(seat);
      const patch: Partial<AppState> = { record: next, saves: withSave(get().saves, saved) };
      const notice = get().notice;
      if (!saved.saved) patch.notice = 'saveFailed';
      else if (saved.droppedUnfinished) patch.notice = 'saveDropped';
      else if (notice === 'saveFailed' || notice === 'blockedUnseen') patch.notice = null;
      if (overForPeople(next, state)) {
        remember(next, state);
        set({ ...patch, screen: 'result', viewer: null, selection: NONE, aiBusy: false });
        return;
      }
      handOver(patch, next, state);
    };

    // The AI's whole turn, played one saved action at a time: on the person's screen in a solo match, behind the
    // curtain (nobody watching) between people. After every wait it checks that this loop is still the one that may
    // act and that the match has not moved on; if not, it stops and drops what it was waiting for. A think that fails
    // (superseded, or the client gone) stops it the same way. When its turn ends on another AI seat, that one plays.
    const playAi = async (): Promise<void> => {
      const run = ++aiRun;
      const start = get();
      if (start.mode !== 'local') return;   // an online AI seat is played by the session's host, never here
      if (start.record === null || start.state === null) return;
      if (start.screen === 'match' ? start.viewer === null : start.screen !== 'pass') return;
      const id = start.record.id;
      const screen = start.screen;
      const viewer = start.viewer;           // null behind the curtain
      const ai = start.state.current;
      const seat = aiSeatAt(start.record, ai);
      if (seat === null || start.state.winner !== null) return;
      let count = start.record.actions.length;
      const live = (): boolean => run === aiRun && get().screen === screen && get().record?.id === id && get().record?.actions.length === count;

      // The adaptive dial moves once, as the turn starts. It is saved with the turn's first action, so a turn left
      // before that action restarts from the same dial and moves it the same way again.
      let adapt: AdaptState | null = null;
      if (seat.level === 'adaptive' && turnFresh(start.record)) adapt = adaptStep(seat.adapt, gapOf(start.state, ai));
      const dial = seat.level === 'adaptive' ? (adapt ?? seat.adapt).dial : LEVEL_DIAL[seat.level];
      const aiSeat = { player: ai, dial, salt: seat.salt };

      set({ aiBusy: true, selection: NONE, notice: get().notice === 'aiPassed' ? null : get().notice });
      let cur: Cursor = START;
      let failed = false;      // the step being tried has failed once already

      // Applies one AI action the engine accepted. Returns true when the AI's turn is over (or the match is).
      const play = (record: MatchRecord, state: MatchState, action: Action, res: { state: MatchState; events: GameEvent[] }, passed = false): boolean => {
        const withAdapt = adapt !== null ? setAdapt(record, ai, adapt) : record;
        adapt = null;
        const patch = commit(withAdapt, state, action, res);
        count += 1;
        if (passed && patch.notice !== 'saveFailed') patch.notice = 'aiPassed';
        if (overForPeople(record, res.state)) {
          set({ ...patch, screen: 'result', viewer: null, selection: NONE, aiBusy: false });
          return true;
        }
        if (action.type === 'endTurn') {
          handOver(patch, withAdapt, res.state);
          return true;
        }
        set(patch);
        return false;
      };

      // The AI could not decide twice running: it ends its turn, which is always legal, and the person is told.
      const pass = (): void => {
        const { record, state } = get();
        if (record === null || state === null) return;
        const res = applyAction(state, END_TURN);
        if (res.ok) play(record, state, END_TURN, res, true);
        else set({ aiBusy: false });
      };

      for (;;) {
        try {
          const { record, state } = get();
          if (record === null || state === null) return;
          const step = aiStep(cur, state, aiSeat);
          if (step.kind === 'think') {
            const deadlineMs = cur.plan === null && cur.refused.length === 0 ? FIRST_THINK_MS : REPLAN_MS;
            const plan = await deps.ai.think(aiInputFor(state, ai), { dial, seed: step.seed, refused: step.refused, deadlineMs });
            if (!live()) return;
            cur = afterThink(cur, plan);
            failed = false;
            continue;
          }
          const res = applyAction(state, step.action);
          cur = afterAct(cur, step.action, res.ok);
          failed = false;
          if (!res.ok) {
            if (step.action.type === 'endTurn') { set({ aiBusy: false }); return; }   // cannot happen; never loop on it
            continue;
          }
          if (play(record, state, step.action, res)) return;
          // Let the screen draw what it can see, and never hold the main thread through a long run of unseen actions.
          const watch = viewer === null ? 0 : watchMs(res.events, state, res.state, viewer, movesWalk3d());
          await deps.sleep(watch > 0 ? Math.max(AI_STEP_MS, watch) : 0);
          if (!live()) return;
        } catch (e) {
          // A newer think or Home took over: that one owns the turn now. Should nothing have, aiBusy is not left set.
          if (isSuperseded(e) || !live()) { if (run === aiRun) set({ aiBusy: false }); return; }
          // Anything else (a planner or worker failure): try the same step once more, then pass the turn.
          if (!failed) { failed = true; continue; }
          pass();
          return;
        }
      }
    };

    const leave = (why: Notice | null = null): void => {
      resetLogs();
      aiRun += 1;
      closeSession();
      const kept = get().notice === 'blockedUnseen' || get().notice === 'aiPassed' || get().notice === 'resignLost' ? null : get().notice;
      set({
        screen: 'home', record: null, state: null, viewer: null, selection: NONE, last: null, digest: [], saves: listSaves(kv), aiBusy: false,
        notice: why ?? kept, mode: 'local', online: null, inviteLink: null, onlineList: listOnline(kv),
      });
      deps.clearRoomFromUrl?.();
      sweep();
      deps.updater?.homeReached();
    };

    const { acceptOnline, closeSession, sweep, isOnline, ...members } = createOnlineSide({
      deps, get, set, leave: why => leave(why ?? null),
      local: { nextSeq: () => ++seq, resetTurnLog: resetLogs, bumpAiRun: () => { aiRun += 1; } },
    });

    // Whether the viewer may act now: their turn, and online also the session's word that it is.
    const canAct = (state: MatchState, viewer: PlayerId): boolean =>
      viewer === state.current && (get().mode === 'local' || get().online?.myTurn === true);

    return {
      screen: 'home', record: null, state: null, viewer: null, selection: NONE, last: null, digest: [],
      notice: null, saves: listSaves(kv), update: { offlineReady: false, updateReady: false }, aiBusy: false,

      statLines: [], names: [], healing: [],
      openSetup: () => set({ screen: 'setup', names: recentNames(kv) }),
      openStats: () => { pruneLines(kv, deps.now()); set({ screen: 'stats', statLines: readLines(kv, deps.now()) }); },
      forgetPlayer: name => { forgetStats(kv, name); set({ statLines: readLines(kv, deps.now()), names: recentNames(kv) }); },

      startMatch: setup => {
        if (!setupValid(setup)) return;
        const names = seatNames(setup.seats);
        rememberTyped(names.filter((_, i) => setup.seats[i]!.kind === 'human'));
        const teams = setup.seats.map(s => s.team);
        const settings: MatchSettings = {
          seed: deps.newSeed(), factions: setup.seats.map(s => s.faction),
          // Absent when every seat is its own team (every two seat match), so such a match is the same as ever.
          ...(new Set(teams).size === teams.length ? {} : { teams }),
          ...advancedPart(setup.advanced),
        };
        const state = createMatch(settings);
        const person = names[0]!;
        const seats = setup.seats.map((s, i): string | Seat => (s.kind === 'human' ? names[i]! : {
          name: names[i]!, kind: 'ai', level: s.kind, salt: deps.newSeed() >>> 0,
          adapt: { dial: s.kind === 'adaptive' ? readDial(kv, person) : LEVEL_DIAL[s.kind], trend: 0 },
        }));
        const base = newRecord(deps.newId(), settings, seats, deps.now());
        const fresh: MatchRecord = { ...base, snapshot: { count: 0, hash: hashState(state), state } };
        const saved = writeSave(kv, fresh, state);
        openMatch(fresh, state, { notice: !saved.saved ? 'saveFailed' : saved.droppedUnfinished ? 'saveDropped' : null });
      },

      resume: id => {
        const body = readSave(kv, id);
        const res = body === null ? null : restore(body);
        if (res === null || (!res.ok && res.reason === 'corrupt')) { set({ screen: 'home', notice: 'saveUnreadable' }); return; }
        if (!res.ok) { set({ screen: 'home', notice: 'saveOldVersion' }); return; }
        openMatch(res.record, res.state, { notice: res.repaired ? 'saveRepaired' : null });
      },

      removeSave: id => { deleteSave(kv, id); set({ saves: listSaves(kv) }); },

      ready: () => {
        const { screen, state } = get();
        const record = get().record;
        if (screen !== 'pass' || state === null || record === null || get().aiBusy || aiSeatAt(record, state.current) !== null) return;
        set({ screen: 'match', viewer: state.current, selection: NONE });
      },

      tap: hit => {
        const { screen, state, viewer, selection, aiBusy, mode } = get();
        if (screen !== 'match' || state === null || viewer === null || aiBusy) return;
        const acts = canAct(state, viewer);
        // Online, the waiting player may still look: the selection moves, with nothing offered, so no action comes of it.
        if (!acts && mode === 'local') return;
        const out = tapLogic(selection, hit, playerView(state, viewer), acts ? offered(state, viewer) : indexActions([]));
        if (out.action !== null && acts) accept(out.action);
        else set({ selection: out.selection });
      },

      run: action => accept(action),

      nextUnit: () => {
        const { screen, state, viewer, selection, aiBusy } = get();
        if (screen !== 'match' || state === null || viewer === null || !canAct(state, viewer) || aiBusy) return;
        const next = nextUnitOf(selection, offered(state, viewer), playerView(state, viewer), get().healing);
        if (next !== null) set({ selection: next });
      },

      // The mark goes on first, so it is there when the hunker lands (online, once the server takes it); a hunker
      // that is refused leaves a mark on a unit that is not hunkered, which the next prune drops.
      hunkerUntilHealed: unit => {
        const { screen, state, viewer, record, healing, aiBusy } = get();
        if (screen !== 'match' || state === null || record === null || viewer === null || viewer !== state.current || aiBusy) return;
        const u = state.units.find(x => x.id === unit);
        if (u === undefined || u.owner !== viewer || u.hp >= maxHpOf(u)) return;
        const marks = healing.includes(unit) ? healing : [...healing, unit];
        writeHealing(kv, matchKey(record), marks);
        set({ healing: marks });
        accept({ type: 'hunker', unit });
      },

      arm: armed => {
        const { screen, state, viewer, selection, aiBusy } = get();
        if (screen !== 'match' || state === null || viewer === null || selection.kind !== 'unit' || aiBusy) return;
        if (get().mode === 'online' && !canAct(state, viewer)) return;
        const unit = state.units.find(u => u.id === selection.id);
        if (unit === undefined || unit.owner !== viewer) return;
        set({ selection: { kind: 'unit', id: selection.id, armed, askLure: null } });
      },

      select: sel => { if (get().screen === 'match' && !get().aiBusy) set({ selection: sel }); },

      goHome: () => {
        const { record, state, mode } = get();
        // Online the match stays in the database and on Home; only a local save is this phone's to delete.
        if (mode === 'local' && record !== null && state !== null && overForPeople(record, state)) deleteSave(kv, record.id);
        leave();
      },

      recover: () => leave(),

      setUpdate: update => set({ update }),
      // `confirmed === true`, never just truthy: a button that passes its click event must not confirm.
      applyUpdate: confirmed => {
        if (get().screen !== 'home' || !get().update.updateReady) return;
        if (confirmed !== true && listOnline(kv).some(e => !e.over)) { set({ notice: 'updateDuringOnline' }); return; }
        void deps.updater?.apply();
      },

      ...members,
      openOnline: () => { members.openOnline(); set({ names: recentNames(kv) }); },
      openJoin: () => { members.openJoin(); set({ names: recentNames(kv) }); },
      openRoom: code => { set({ names: recentNames(kv) }); members.openRoom(code); },
      createRoom: input => { rememberTyped([input.name]); return members.createRoom(input); },
      joinAs: name => { rememberTyped([name]); return members.joinAs(name); },

      dismissNotice: () => set({ notice: null }),
      dismissDigest: () => set({ digest: [] }),
    };
  });

  // Every finished match is recorded in the player stats once: here, whatever brought it to an end or reopened it.
  // Online only once the server holds the end, as Home's list does, and only for this phone's seat.
  const seen = new Set<string>();
  const recordIfOver = (s: AppState): void => {
    const { record, state } = s;
    if (record === null || state === null || !overForPeople(record, state)) return;
    // Online only once the session itself says the match is over and the server holds it: not while a final write
    // is on its way, not while a lost race is being rebuilt, and never from the cached copy Home opens first.
    const o = s.online;
    if (s.mode === 'online' && (o === null || o.phase !== 'over' || o.sending || o.verifying || o.room?.meta.phase !== 'over' || s.viewer === null)) return;
    const key = matchKey(record);
    if (seen.has(key)) return;
    try {
      if (isCounted(kv, key)) { seen.add(key); return; }
      // A local match ends when its last action was saved; online, now is when the server's word arrived.
      const at = s.mode === 'local' ? record.updatedAt : deps.now();
      const lines = linesFor(record, s.mode, s.viewer, at);
      if (lines === null) return;          // the actions do not reach the end the state shows: wait for them
      seen.add(key);
      recordLines(kv, key, lines, deps.now());
    } catch { seen.add(key); /* the stats are lost for this match, never the match */ }
  };
  store.subscribe(recordIfOver);

  // Hunker until healed: the marks are read when a match opens and pruned on every new state, so a unit that healed
  // (or moved, unhunkered or fell) loses its mark at once, before a later hit could make it look hurt again.
  let healingFor: { key: string; state: MatchState | null } | null = null;
  const pruneHealing = (s: AppState): void => {
    const { record, state } = s;
    if (record === null) { healingFor = null; if (s.healing.length > 0) store.setState({ healing: [] }); return; }
    const key = matchKey(record);
    const opened = healingFor === null || healingFor.key !== key;
    if (!opened && healingFor!.state === state) return;
    healingFor = { key, state };
    const from = opened ? readHealing(kv, key) : s.healing;
    const kept = state === null ? from : stillHealing(state, from);
    if (kept.length !== from.length) writeHealing(kv, key, kept);
    if (opened || kept.length !== s.healing.length) store.setState({ healing: kept });
  };
  store.subscribe(pruneHealing);

  // A room named in the address, or one remembered before an update's reload, opens at once. The address keeps the
  // room while the player is in it (a reload comes back to it) and loses it when they leave (a reload then goes Home).
  const code = deps.roomFromUrl?.() ?? takePendingRoom(kv);
  if (code !== null) store.getState().openRoom(code);
  return store;
}

// Real storage, clock and randomness; each is touched only when called, and Node falls back to keeping nothing.
export function browserDeps(): Deps {
  const none: KeyValue = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const kv: KeyValue = {
    getItem: k => (typeof localStorage === 'undefined' ? none.getItem(k) : localStorage.getItem(k)),
    setItem: (k, v) => { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); },
    removeItem: k => { if (typeof localStorage !== 'undefined') localStorage.removeItem(k); },
  };
  return {
    kv,
    now: () => Date.now(),
    newSeed: () => {
      if (typeof location !== 'undefined') {
        const raw = new URLSearchParams(location.search).get('seed');
        const n = raw === null || raw.trim() === '' ? NaN : Number(raw);
        if (Number.isInteger(n)) return n >>> 0;
      }
      return Math.floor(Math.random() * 2 ** 32);
    },
    newId: () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`),
    ai: createAiClient(),
    sleep: ms => new Promise(resolve => { setTimeout(resolve, ms); }),
    openNet: () => import('../net/firebaseNet').then(m => m.firebaseNet()),
    online: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
    roomFromUrl: () => (typeof location === 'undefined' ? null : codeFromSearch(location.search)),
    roomToUrl: code => setRoomInUrl(code),
    clearRoomFromUrl: () => setRoomInUrl(null),
    inviteBase: () => `${location.origin}${import.meta.env.BASE_URL}`,
    build: BUILD,
    setTimer: realTimer,
    netReady, onVisible: onPageVisible,
  };
}
