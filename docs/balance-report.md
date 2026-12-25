# Balance report

What bots say about the balance of the rules in this version, measured from 2026-12-25 on. The gates and the
reasons for them are in [SPEC §9.4](../SPEC.md#94-what-must-be-true-before-release). Failures are listed like
everything else.

**What this cannot show:** whether people find the game fair or fun. Bots play by fixed rules, and people
will find plans that they do not.

## Results

**Draft: the gates have not been run on this version yet.** The missions are being refitted first.

## How the missions were fitted

`tools/balance/fit.ts` changes one number per mission, `effort`, which scales how much work it is. It
plays matches with values a little off the best guess and fits one model of who wins to all of them.

## Why bots gain so little from breachers

On the rules before this version, bots did as well without breachers as with them. The causes, as far as
they could be found:

| Finding | Evidence | What was done |
|---|---|---|
| Bots misjudged fights. They compared teams without looking at who beats whom, so breachers went after rifles and lost | the code | They now count what each side is good against |
| Breachers were not good at storming, although the game said so: rifles indoors hit them 1.9 times as hard, which used up what they gain from ignoring walls | the numbers in `balance.ts` | In the same building rifles have no edge over them (R-19) |
| Bots never cut tracks or express roads, which only breachers can do | 0 orders of this kind in the code | They do now, about once a match |
| Soldiers left the barracks one at a time and died that way: three in four breachers fell alone, about 200 seconds after they were made | 96 duels and 72 matches of four, followed soldier by soldier | They wait there until there are three. Bots that do won 52.6% (± 2.8) against bots that do not |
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
node tools/balance/gates.ts fair 1800 330000000
node tools/balance/gates.ts styles 120 340000000
node tools/balance/gates.ts limits 700 360000000
node tools/balance/gates.ts fights
```

The third number is the first seed. Use seeds that no fitting or rule change has seen: everything up to
400,000,000 counts as used.
