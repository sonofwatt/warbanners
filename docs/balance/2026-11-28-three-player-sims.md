# Three player balance sims, 0.10.1 (rules 12), 2026-11-28

All seats Normal AI, seeds 100 to 129 (2v1: 100 to 119), each with --swap, max 80 rounds, on simworker.

## 1v1v1 (180 matches: each faction order and its reverse, so every faction sits in every seat)

- Win share by seat, pooled: first 30.0%, second 34.5%, third 32.2%. Within noise (about 3.5 points either way). Seat
  order and start gold (10/12/13) are fair.
- Win share by faction, pooled: Spartans 50.6%, Mongols 25.6%, Woodland 20.6%.
- Stalls (80 rounds, adjudged): 12 of 180. Mean length about 49 rounds.
- The "middle seat won 0 of 10" in 0.10.0 was the Mongols, who always sat in the middle in that run.

## 2v1 (120 matches, the lone seat in each position)

- The pair won 118, the lone player 2. Mean length about 31 rounds.

## Two player check (60 matches per pairing)

- Spartans 60.8% against Mongols, 76.7% against Woodland; Woodland 59.2% against Mongols.
- So the Spartan lead is not a three player effect: it is the faction (or how the AI plays it) in rules 12.

## 2026-11-29: Spartan levers and rules 13

2 player, Normal against Normal, seeds 200 to 229 with seats swapped, 60 matches per pairing.
Spartans' win share (adjudged stalls count half):

| Version | vs Mongols | vs Woodland |
|---|---|---|
| rules 12 (Hoplite cost 3) | 75.0% | 66.7% |
| Hoplite cost 4 | 51.7% | 48.3% |
| Hoplite hp 12 | 54.2% | 60.8% |
| Hoplite def 4 | 60.0% | 55.0% |
| phalanx cap 1 | 68.3% | 65.0% |

David chose cost 4 (rules 13, 0.11.0). The 1v1v1 set rerun on rules 13 (the same 180 matches
as above, seed 100, 80 rounds, every faction in every seat):

| Faction | rules 12 | rules 13 |
|---|---|---|
| Spartans | 50.6% | 32.2% |
| Mongols | 25.6% | 27.5% |
| Woodland | 20.6% | 37.2% |

Stalls: 11 of 180 (was 12). Woodland now lead the 3 player set by a little; worth watching.

## 2026-12-04: rules 14 (a move into an unseen enemy finds it)

2 player, Normal against Normal, seeds 200 to 229 with seats swapped, 60 matches per pairing, 60
rounds, on simworker. Rules 13 rerun at 76c2f51 beside rules 14 at 08db957, the same settings.
Win share of the first named faction, the second's in brackets (adjudged stalls count half):

| Pairing | rules 13 | rules 14 |
|---|---|---|
| Spartans vs Mongols | 51.7% (43.3%) | 47.5% (50.0%) |
| Spartans vs Woodland | 45.8% (44.2%) | 50.0% (39.2%) |
| Mongols vs Woodland | 44.2% (55.0%) | 39.2% (58.3%) |

Every shift is within about one standard error of 60 matches (6 to 7 points), and they do not
lean one way: no faction clearly gains or loses. Moves refused for an unseen enemy fell from 89,
56 and 78 per 60 matches to none. Stalls: 10.0% to 5.0%, 20.0% to 21.7%, 1.7% to 5.0%.

## Rules 15 against rules 14 (2026-12-06)

Units see one tile farther over explored ground. 2 player, Normal against Normal, seeds 200 to 229 with seats swapped,
60 matches per pairing, run on the simworker from b1523e5 (rules 14) and the same tree with the rules 15 change.

| Pairing | Rules 14 | Rules 15 |
|---|---|---|
| Spartans v Mongols | 47.5 to 50.0 | 46.7 to 50.0 |
| Mongols v Woodland | 39.2 to 58.3 | 42.5 to 55.0 |
| Spartans v Woodland | 50.0 to 39.2 (21.7% stalled) | 41.7 to 48.3 (20.0% stalled) |

No pairing moved past what 60 matches can tell apart (about 6 points either way). Spartans v Woodland moved the most,
toward the Woodland, which leaves it closer to even. Match length is unchanged (median 33 to 43 rounds). Chain kills per
match rose a little (Spartans v Mongols 7.05 to 8.57), as riders see targets one tile farther on explored ground.

## Rules 16 against rules 15 (2026-12-09)

Normal against Normal, 60 matches each (seed 200, seats swapped), win share first faction to second. Rules 16 has
about a fifth fewer mountains.

| Pairing | Rules 15 | Rules 16 |
|---|---|---|
| Spartans v Mongols | 46.7 to 50.0 | 33.3 to 62.5 |
| Mongols v Woodland | 42.5 to 55.0 | 46.7 to 52.5 |
| Spartans v Woodland | 41.7 to 48.3 | 48.3 to 45.8 |

Spartans v Mongols looked moved, so it ran again on 120 more matches (seed 500): rules 15 40.0 to 54.2, rules 16
41.3 to 56.3. No change past the noise; the first gap was chance.

## Rules 17 against rules 16 (2026-12-09)

Normal against Normal, 120 matches each (seed 200, seats swapped). Rules 17: basic improvements cost 4, upgrades 6,
and the Spartan capital starts with room for 4 units.

| Pairing | Rules 16 | Rules 17 |
|---|---|---|
| Spartans v Mongols | 32.5 to 62.1 | 32.5 to 65.0 |
| Mongols v Woodland | 52.1 to 45.8 | 51.7 to 45.8 |
| Spartans v Woodland | 47.9 to 44.6 | 50.0 to 43.8 |

No pairing moved past the noise. Spartans v Mongols sits low on these seeds in both (seed 500 gave about 41 on
rules 15 and 16): worth watching.
