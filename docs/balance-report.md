# Balance report

What bots say about the balance of the rules in this version, measured from 2026-12-25 on. The gates and the
reasons for them are in [SPEC §9.4](../SPEC.md#94-what-must-be-true-before-release). Failures are listed like
everything else.

**What this cannot show:** whether people find the game fair or fun. Bots play by fixed rules, and people
will find plans that they do not.

## Bátorove Kosihy

Measured on 2026-12-26 with the numbers that were fitted in Budapest; nothing was fitted here.
`PLACE=batorove-kosihy node tools/balance/gates.ts fair 432 410000000`: 432 matches of four.

| Gate | Wanted | Measured | |
|---|---|---|---|
| **B-1** Missions | each 22–28% | extraction 34.7, heist 17.7, data 32.3, haul 21.9, relocation 19.8, lifeline 23.6 (± 5.0) | **fail** |
| **B-2** Starts | each 22–28% | 25.0, 22.2, 25.5, 27.3 (± 4.1) | pass |
| **B-8** Leader at 10:00 | 40–60% | 45.8% (± 4.7) | pass |
| **B-9** Length | median 20–24 min, 80% within 15–30, under 10% by the clock | 21.7 min, 68.1%, 16.0% | **fail** |
| **B-10** Ended by elimination | under 20% | 1.4% | pass |

Extraction and data theft are too easy here and heist and relocation too hard. `effort` has one value per mission for
both places, so repairing this without upsetting Budapest needs a value per place. Styles, units and links were not measured here.

Matches in Budapest are unchanged: six matches played before and after the second map was added ended in identical worlds.

## Transport and selection check, 2026-12-26

`npm run balance` (180 matches): median 21.4 minutes; 87% mission wins, 13% decided by
the clock, none by elimination. The ride checks in `test/transport.test.ts` cover manual van
and truck orders. Bots call vans but do not use the new truck pickup order.

`node tools/balance/gates.ts all 108 126000000` exercised every gate on a smaller sample:
108 four-player games and 108 games per duel pairing or restriction. Mission shares have
roughly ±10 percentage points of uncertainty. Treat these results as a check for large changes.

- **Outside target:** B-1 (22.2–30.6%, Lifeline highest), B-11 (mission shares at each pace),
  B-2 (17.6–33.3% by seat), B-3 (three styles in equilibrium), B-4 (50% wins without
  Breachers, 54.6% without Lieutenants), B-9 (79.6% within 15–30 minutes, median 20.5;
  9.3% by the clock).
- **Within target:** remaining B-4 restrictions, B-5, B-6, B-7, B-8 (42.6%), B-10 (0%),
  B-12 (43.5%), B-13 (50%).

## Earlier results

Commit `89acc0f`. 1,440 matches of four, and 700 duels for each restriction, on seeds that no fitting had seen. SPEC
asks for 2,700 matches of four; with 1,440 the missions are known to ± 2.7 points instead of ± 2. Duels are matches
of two, each deal played both ways round. ± is the 95% interval.

| Gate | Wanted | Measured | |
|---|---|---|---|
| **B-1** Missions | each 22–28% | extraction 25.6, heist 23.5, data 25.1, haul 24.8, relocation 27.8, lifeline 23.2 (± 2.7) | pass |
| **B-2** Starts | each 22–28% | 27.6, 23.6, 24.2, 24.5 (± 2.2) | pass |
| **B-3** Styles | 4 or more in the equilibrium, none above 55% against it | only the raider; none above 50% against it | **fail** |
| **B-4** Without breachers | 30–47% | 49.1 (± 3.7) | **fail** |
| **B-4** Without armoured cars | 30–47% | 48.6 (± 3.7) | **fail** |
| **B-4** Without agents | 30–47% | 46.4 (± 3.7) | pass |
| **B-4** Without lieutenants | 30–47% | 48.3 (± 3.7) | **fail** |
| **B-5** Without building or cutting | 30–47% | 45.0 (± 3.7) | pass |
| **B-6** Price of an even fight | 1.2–2 | rifles over breachers 1.27, breachers over armour 1.65, armour over rifles 1.64 | pass |
| **B-7** Without looking at rivals | at most 40% | 31.6 (± 3.4) | pass |
| **B-8** Leader at 10:00 | 40–60% | 35.6 (± 2.5) | **fail** |
| **B-9** Length | median 20–24 min, 80% within 15–30, under 10% by the clock | 21.4 min, 81.7%, 9.9% | pass, narrowly |
| **B-10** Ended by elimination | under 20% | 0.3% | pass |
| **B-11** The same at each bot speed | as B-1 to B-4 | B-1 fails at all three speeds, see below; B-2 to B-4 were not split by speed | **fail** |
| **B-12** 40 orders a minute against 15 | at most 60% | 50.9 (± 3.7) | pass |
| **B-13** Without spying | 30–50% | 48.6 (± 3.7) | pass |

The three failures of B-4 and the passes of B-4, B-5 and B-13 lie within the error of the limit, so a repeat could turn
some of them round. What is certain is that breachers, armoured cars and lieutenants are worth little to bots.

### Missions by speed of the player

| Orders a minute | extraction | heist | data | haul | relocation | lifeline |
|---|---|---|---|---|---|---|
| 8 (± 4.6) | 32.4 | 27.7 | 20.2 | 21.1 | 26.2 | 22.3 |
| 15 (± 4.8) | 22.3 | 24.2 | 23.4 | 26.6 | 29.8 | 23.7 |
| 40 (± 4.8) | 21.5 | 18.3 | 32.1 | 26.9 | 27.6 | 23.7 |

Slow players win extraction too often. Fast ones win data too often and heist too rarely. One number per mission
cannot repair that.

### Styles against each other

How often the style on the left wins, 120 duels a pair (± 9):

| | rusher | raider | builder | economist | infiltrator | turtle |
|---|---|---|---|---|---|---|
| rusher | – | 45.8 | 50.8 | 55.8 | 46.7 | 52.5 |
| raider | 54.2 | – | 59.2 | 54.2 | 58.3 | 58.3 |
| builder | 49.2 | 40.8 | – | 51.7 | 50.0 | 52.5 |
| economist | 44.2 | 45.8 | 48.3 | – | 45.8 | 55.8 |
| infiltrator | 53.3 | 41.7 | 50.0 | 54.2 | – | 45.0 |
| turtle | 47.5 | 41.7 | 47.5 | 44.2 | 55.0 | – |

The raider, who goes for rivals' buildings and vans, beats every other style: 56.8% (± 4.0) over all its duels. So there is a best
style for bots, though its lead is small and no pair is further apart than 59 to 41. A single pair says little at this
number of duels; the raider's total does.

### Why the leader so often loses

The gate takes whoever has the most mission progress at 10:00. In 480 further matches that player won 33.0%:

| Leading with | relocation | heist | haul | extraction | data | lifeline |
|---|---|---|---|---|---|---|
| Goes on to win | 55% | 57% | 36% | 31% | 26% | 21% |
| Cases | 58 | 21 | 83 | 121 | 114 | 82 |

Progress is not counted alike in all missions. When players are compared with others on the same mission instead,
the leader wins 38.3% (± 4.4). That explains a part, not all of it: with data and lifeline an early lead is worth
nothing, as chance alone gives 25%.

### Following the advice

`tools/balance/advice.ts 6`: somebody who only follows the advice, against one slow bot, won the match for learning 8 times
of 8, and of 6 matches each extraction 4, heist 6, data 3, haul 4, relocation 5 and lifeline 5.

## How the missions were fitted

`tools/balance/fit.ts` changes one number per mission, `effort`, which scales how much work it is. It
plays matches with values a little off the best guess and fits one model of who wins to all of them. With 8 rounds of
180 matches no value moved by more than 4% in the last round.

| | extraction | heist | data | haul | relocation | lifeline |
|---|---|---|---|---|---|---|
| Before | 2.63 | 1.28 | 2.74 | 0.96 | 1.70 | 0.65 |
| Now | 2.60 | 1.59 | 2.64 | 1.03 | 1.65 | 0.69 |

## Why bots gain so little from breachers

On the rules before this version, bots did as well without breachers as with them, and that has not changed much:
the gate still fails. What was found on the way, all of it measured before the missions were fitted:

| Finding | Evidence | What was done |
|---|---|---|
| Bots misjudged fights. They compared teams without looking at who beats whom, so breachers went after rifles and lost | the code | They now count what each side is good against |
| Breachers were not good at storming, although the game said so: rifles indoors hit them 1.9 times as hard, which used up what they gain from ignoring walls | the numbers in `balance.ts` | In the same building rifles have no edge over them (R-19) |
| Bots never cut tracks or express roads, which only breachers can do | 0 orders of this kind in the code | They do now, about once a match |
| Soldiers left the barracks one at a time and died that way: three in four breachers fell alone, about 200 seconds after they were made | 96 duels and 72 matches of four, followed soldier by soldier | They wait there until there are three. Bots that do won 52.6% (± 2.8) of 1,260 duels against bots that do not. Even so, about 70% of breachers still fell alone |
| Breachers come late: the first after 8 minutes, and one player in five never makes any. By then the buildings nearby are taken | the same matches | Nothing |

**Strength is not the problem.** With breachers about 2.2 times as strong, players without them still won 46.0%
(± 4.9). Without both breachers and armoured cars it was 46.3% (± 5.6), without rifles 36.7% (± 5.0), and without any
soldiers 13.0% (± 3.8). So soldiers decide matches, but for bots rifles do nearly all of it: they come from
the headquarters, cost no metal and are there from the first minute.

Making rifles and guards pick their targets at random, so that they no longer single out breachers, was tried
as well. It did not help (51.0 ± 4.8) and was dropped.

## How to repeat this

```bash
node tools/balance/fit.ts 8 180 320000000
node tools/balance/gates.ts fair 1440 330000000
node tools/balance/gates.ts styles 120 340000000
node tools/balance/gates.ts limits 700 360000000
node tools/balance/gates.ts fights
```

The third number is the first seed. Use seeds that no fitting or rule change has seen: everything up to
410,001,000 counts as used.
