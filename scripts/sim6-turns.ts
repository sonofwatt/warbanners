// Per-turn AI think time in a five seat free-for-all (seed 11): where a big match's AI time goes.
import { FIRST_THINK_MS, REPLAN_MS, runAiTurn } from '../src/ai/driver';
import { LEVEL_DIAL } from '../src/ai/types';
import { createMatch } from '../src/engine';
import type { FactionId } from '../src/engine';
const F: FactionId[] = ['spartans', 'mongols', 'woodland', 'spartans', 'mongols'];
let s = createMatch({ seed: 11, factions: F });
const rows: { round: number; me: number; ms: number; units: number; all: number; replans: number }[] = [];
let turn = 0;
while (s.winner === null && turn < 5 * Number(process.env.R ?? 30)) {
  const me = s.current;
  const t = performance.now();
  const log = runAiTurn(s, { player: me, dial: LEVEL_DIAL.normal, salt: 22 + me }, process.env.APP === '1' ? { now: () => performance.now(), firstMs: FIRST_THINK_MS, replanMs: REPLAN_MS } : undefined);
  rows.push({ round: Math.floor(turn / 5) + 1, me, ms: Math.round(performance.now() - t), units: s.units.filter((u) => u.owner === me).length, all: s.units.length, replans: log.replans });
  s = log.state; turn++;
}
for (let r = 1; r <= rows[rows.length - 1]!.round; r += 3) {
  const rr = rows.filter((x) => x.round === r);
  console.log(`round ${r}: ms ${rr.map((x) => x.ms).join(',')} units ${rr.map((x) => x.units).join(',')} all ${rr[0]!.all} replans ${rr.map((x) => x.replans).join(',')}`);
}
const top = [...rows].sort((a, b) => b.ms - a.ms).slice(0, 5);
console.log('slowest', JSON.stringify(top));
