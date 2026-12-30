# Balance report

What bots say about the rules in this version, the delivery race, measured on 2026-12-29. The tests and the reasons for them
are in [SPEC §9.4](../SPEC.md#94-what-must-be-true). Failures are listed like everything else. The results of the
versions with secret missions are in the history of this file.

**What this cannot show:** whether people find the game fair or fun. Bots play by fixed rules, and people
will find plans that they do not. The limits in the tables were set for this version after its first measurements, so they
guard against getting worse more than they prove that the game is good.

± is the 95% interval.

## Whole matches

*Mirrored* means that everybody in a match plays the same style, so that only the start and what happens differ.

| | 2 players | 2, village | 3 players | 4 players |
|---|---|---|---|---|
| Matches, mirrored | 240 | 96 | 60 | 60 |
| Length: shortest tenth, median, longest tenth (min) | 11.7, 14.6, 20.0 | 9.3, 13.2, 17.5 | 12.0, 15.1, 20.0 | 13.5, 16.4, 20.0 |
| Ended by points, not by the clock | 89% | 95% | 85% | 80% |
| Who was ahead after a quarter, half, three quarters won | 53, 65, 76% | 58, 62, 79% | 38, 48, 59% | 34, 53, 67% |
| Changes of the lead | 2.3 | 1.6 | 3.0 | 3.0 |
| Points of the first and the last | 8.5 : 4.1 | 8.8 : 3.6 | 7.6 : 2.3 | 7.1 : 0.8 |
| The last has no points | 2% | 9% | 12% | 48% |
| Wins by seat | 48, 53% | 59, 41% (± 10) | 35, 40, 25% (± 12) | 22, 27, 28, 23% (± 11) |

With two players the winner had brought more to contracts in 92% of matches, had collected more goods by half time in 59%, and had the
stronger army then in 61%.

## The tests

| Test | Wanted | Measured | |
|---|---|---|---|
| **B-1** The race decides | at least 75% end by points | 89% with two, 80% with four | pass |
| **B-2** Starts are fair | two players, each seat 45–55% | 48 and 53% (± 6); village 59 and 41% (± 10) | pass; **unclear in the village** |
| **B-3** No best style | none above 60% | raider 58, trucker 55, turtle 54, courier 53, builder 43, economist 40% (± 11 each) | pass, narrowly |
| **B-4** Without depots | 30–47% | 38% (± 9) | pass |
| **B-4** Without roads, tunnels and tracks | 30–47% | 31% (± 8) | pass |
| **B-4** Without guards on the runs | 30–47% | 40% (± 9) | pass |
| **B-4** Without breachers | 30–47% | 44% (± 9) | pass |
| **B-4** Without trucks | 30–47% | 52% (± 9) | **fail** |
| **B-4** Without armoured cars | 30–47% | 49% (± 9) | **fail** |
| **B-6** Price of an even fight | 1.2–2 | rifles over breachers 1.27, breachers over armour 1.56, armour over rifles 1.64 | pass |
| **B-7** Without looking at rivals | at most 40% | 31% (± 8) | pass |
| **B-8** Leader at half time | 55–70% | 65% (± 6) | pass |
| **B-9** Length | median 12–17 min | 14.6 | pass |
| **B-10** Few vans, many soldiers | at most 40% | 27% (± 8) | pass |
| **B-12** 30 orders a minute against 13–15 | at most 60% | 55% (± 9); 5 orders a minute win 48% (± 9) | pass |
| **B-14** The winner is sure | after half of the match | 63% and 50% of the match, in two samples of 48 and 40 | pass, uncertain |
| **B-15** A loser without points | at most 10% | 2% with two players | pass |
| **B-16** Single deals | 50% ± 15 | 50% ± 14 | pass, narrowly |

**What fails or is weak:**

- **Armoured cars are not weak, but far too strong**: bots just never buy them. A [later study](unit-and-fun-study.md) found this, and that trucks are worth
  their price. What follows is how it looked at first.
- **Trucks and armoured cars add nothing for bots.** They build about half a truck and hardly any armoured car a match, so this says as much about the
  bots as about the units. People may find a use. If they do not, both can go.
- **Few contracts end in a photo finish.** When one is won, the second has 35% of what was needed on average, and at least 80% in
  only 5% of cases. Bots give up on a contract that looks lost and turn to another one. The lead in the match changes hands more often
  than that sounds, but the single race is less close than the bars on the screen promise.
- **With four players the last often has nothing** (48%). There are eight contracts for four players.
- The economist, who takes many buildings and has the biggest fleet, is the weakest style.

## Fair deals

The first measurement of B-14 for these rules was bad: half of the matches were decided after a third of their length. The reason
was the start. The same deal played many times, each time with other styles, gave the chance of the better side:

| Dealer | Chance of the first player over 90 deals, 8 times each | The better side wins (64% would be chance) |
|---|---|---|
| Equal number of resource buildings within 750 m | 50% ± 26 (one standard deviation) | 75% |
| Now: equal ways | 50% ± 14 | 68% |

320 other deals, played six times each, showed what makes a start good. The number of buildings within a radius said almost nothing. The way on foot to the first
food (correlation −0.47), the drive to the nearest eight buildings with goods (−0.46) and the way to the contracts
(−0.35) together explained 57% of the difference. `deal` in `balance.ts` holds what a second of each is worth, and
the dealer evens it out: it takes similar homes, and then the most even of 40 sets of contracts.

Even so, 2:30 into a match one side had 77% on average (62–65% would be chance). It leans to whoever has more buildings and a depot
by then, and at 6:00 to whoever has more vans. Goods bring vans and vans bring goods. A third of the matches were still won from a chance of under 30%, and
17% from under 15%.

What was tried against that, 48 matches each, frozen every 150 seconds and played on 8 times:

| | Decided after | Won from under 30% | Favourite at two thirds |
|---|---|---|---|
| As it is | 63% | 33% | 86% |
| Four vans per depot instead of six | 63% | 27% | 90% |
| Later contracts worth 3 and 4 | 57% | 31% | 89% |
| 30% of vans on contracts instead of 50% | 63% | 33% | 89% |
| Buildings with half the stock | 60% | 29% | 85% |

None is clearly better, so nothing was changed.

## Choices made by simulation

Before the dealer was changed, 96 mirrored matches each:

| Choice | Instead of | Because |
|---|---|---|
| Four rounds of two contracts, 1 + 2 + 2 + 3 points | two other ways to spread the points | the leader at half time won 61 to 63% in all three; this one is the simplest to explain |
| Losers get their goods back | they are lost | changes of the lead 2.0 → 2.6, losers without a point 8 → 2%, the leader at half time wins 73 → 62% |
| Larger loads, five vans at the start, contracts nearer to home | the first version | all matches ran into the clock, with 2.1 : 0.5 points |
| At most half of the vans on contracts | no limit | the stores ran dry and nothing was built any more |

## Following the advice

`node tools/balance/advice.ts 8`: somebody who only follows the advice won the match for learning 8 times of 8 (11.7 to 16.4 minutes), against the
easy bot 7 of 8 (six of these matches went to 20:00), and against the normal one 3 of 8.

## How to repeat this

```bash
MIRROR=1 SEED=900 node tools/balance/report.ts 240 2
MIRROR=1 SEED=900 PLACE=batorove-kosihy node tools/balance/report.ts 96 2
SEED=900 node tools/balance/report.ts 240 2
MIRROR=1 SEED=700 node tools/balance/fun.ts 48 8 150
node tools/balance/deals.ts 90 8
node tools/balance/duel.ts 120
node tools/balance/fight.ts
node tools/balance/advice.ts 8
```

Each takes a minute or two on four cores, the duels five.
