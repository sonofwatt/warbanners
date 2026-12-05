// A quick look at six player AI matches: who wins, rounds, refusals and time per AI turn.
import { runMatch } from '../src/ai/sim';
import type { FactionId } from '../src/engine';
const F: FactionId[] = ['spartans', 'mongols', 'woodland', 'spartans', 'mongols', 'woodland'];
for (const [n, teams] of [[6, [0, 1, 1, 1, 1, 1]], [6, undefined], [4, [0, 1, 0, 1]], [5, undefined]] as const) {
  const t0 = performance.now();
  const r = runMatch({ seed: 11, factions: F.slice(0, n) as never, seats: F.slice(0, n).map(() => ({ level: 'normal' as const })) as never, maxRounds: Number(process.env.R ?? 20), ...(teams ? { teams: [...teams] } : {}) });
  const ms = performance.now() - t0;
  const turns = r.rounds * n;
  console.log(`${n} seats teams=${teams ?? 'ffa'}: winner ${r.winner} winners ${r.winners ?? '-'} rounds ${r.rounds} stalled ${r.stalled} refusals ${r.refusals}/${r.nonMoveRefusals} ${Math.round(ms)} ms, ${Math.round(ms / turns)} ms per turn`);
}
