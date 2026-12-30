# Units and fun: what bots say about the delivery race

2026-12-30. The question: which changes would balance the units better and make matches of two, three and four players more
fun? **Nothing in the rules was changed for this.** It is a list of findings and proposals. Section 7 sums up the earlier
steps that led to the delivery race.

The study was stopped before its last run. What that leaves open is in [section 6](#6-what-is-not-known).

## 1. In short

1. **Armoured cars are far too strong.** The balance report said that they add nothing. That was wrong about the unit: bots
   hardly ever get one. A player who gets two of them three minutes into the match wins 91% with two players, 90% with three and 78% with four. Going
   straight for a garage wins 66–78% of duels, and about 47% of matches of four, where 25% would be fair.
2. **Rifles, breachers, vans and trucks are worth about the same** for their price. Trucks can stay as they are.
3. **Extra crews are worth nothing.**
4. **Three contracts a round instead of two** make matches of three and four better: more changes of the lead, probably
   fewer players without a point, about a minute longer. With two players, two a round is right.
5. **One point for second place** helps whoever is last: with four players 4% end without a point instead of 13%.
6. **Nothing that was tried makes single contracts really close.** The second player has 35 to 45% of what was needed, and at best 40 to 51%.

| Proposal | Where | Confidence |
|---|---|---|
| Armoured car: health 260 → 200, damage 18 → 14, speed 22 → 16 | three numbers in `balance.ts` | good: fair in all three sizes, on fresh deals |
| Three contracts a round with three and four players, still 8 points to win | the dealer, and the texts about the number of contracts | good for the direction |
| One point for second place, for contracts worth 2 or more and only with half of the goods brought | `contracts.ts`, bots, contract card | fair: tested in a slightly different form |
| Soldiers on foot 9 → 12 m/s | two numbers | weak: a minute shorter, otherwise hardly any difference. Try it with people |

**The first step I would take is the armoured car:** it is the clearest problem, the cheapest to repair, and a person will find that plan sooner than a bot.

## 2. How it was measured

Bots play whole matches in Budapest with the real rules, the same orders and the same limited sight as people. *Mirrored* means that everybody
in a match plays the same style. ± is the 95% interval. About 20,000 matches were played.

| Tool | What it does |
|---|---|
| `report.ts` | whole matches; now also when the winner is in front for good, the margin, who is left without a point, what was built |
| `gifts.ts` (new) | one of several equal bots finds units for about 400 goods at its headquarters at 3:00. How much more often it wins is what the unit is worth *once you have it* |
| `duel.ts` | one bot does one thing differently. New: *keen* bots go for one unit even at the cost of a contract, which includes *the way to the unit*; and matches of three and four |
| `compare.ts` (new) | several versions of the rules on the same deals |

Gifts and keen bots belong together. A unit can be strong in the hand and still not worth going for, or the other way round.

## 3. Matches as they are

300 mirrored matches each.

| | 2 players | 3 players | 4 players |
|---|---|---|---|
| Median length (min) | 14.8 | 15.1 | 16.6 |
| Ended by points, not by the clock | 89% | 88% | 83% |
| Who was ahead at half time won | 65% | 53% | 49% |
| Changes of the lead | 2.3 | 3.0 | 3.2 |
| In front for good after … of the match | 80% | 88% | 87% |
| Won by (points) | 4.3 | 3.2 | 2.7 |
| Won by one point or less | 4% | 26% | 37% |
| Players without a point | 1% | 6% | 14% |
| Contracts that two worked for | 68% | 77% | 82% |
| What the second had of a contract | 35% | 41% | 45% |
| Half minutes in which nothing happened | 5% | 2% | 2% |
| Wins by seat | 51, 49% | 35, 31, 35% | 27, 22, 25, 27% |

- **Matches of three and four are more open than those of two.** The winner is in front for good only near the end.
- **Their weak side is whoever comes last.**
- There is no empty time and no better seat in Budapest. In the village one seat won 59% (± 10) in an earlier sample; that was not looked at again.
- Styles are even: in 300 matches of three with mixed styles they win 31 to 38%, in 300 of four 24 to 29%.
- **No style uses all units.** A player makes 7–9 vans, 6–7 rifles, 1–1.5 breachers, 0.5–0.8 trucks and 0.1 armoured cars. Four in ten build
  a garage, but fuel and metal are put aside for contracts and the car is never bought.

## 4. Units

### What a unit is worth once you have it

Points above a fair share of wins, for about 400 goods at 3:00, 180 matches each (± 4 to 7):

| Gift | 2 players | 3 players | 4 players |
|---|---|---|---|
| nothing (check) | −3 | 0 | −1 |
| 400 goods | 18 | 19 | 13 |
| 4 rifles | 23 | 27 | 22 |
| 5 breachers | 26 | 24 | 24 |
| 7 vans | 27 | 33 | 30 |
| 3 trucks | 28 | 25 | 19 |
| 4 crews (320 goods) | 1 | −1 | −1 |
| **2 armoured cars** | **41** | **57** | **53** |

Units are worth more than the goods they cost because they are there at once. Crews are worth nothing on top of the two that everybody starts with.

### What it is worth to go for a unit

Share of wins of the one keen bot, 180 matches each (± 7). Fair would be 50, 33 and 25%.

| Goes for | 2 players | 3 players | 4 players |
|---|---|---|---|
| **armoured cars** | **66%** | **45%** | **48%** |
| rifles | 60% | 47% | 29% |
| breachers | 56% | 41% | 33% |
| trucks | 54% | 40% | 27% |

A second sample of 120 gave 78, 58 and 47% for armoured cars. That rifles and breachers are above a fair share too says something about the bots:
the usual ones save too much for contracts and too little goes into soldiers early on. A better opponent would spend more in the first minutes.

### Why the car is so strong

72 matches of two, followed second by second after the gift:

| Gift | Time at a contract | Rivals' vans destroyed | Own vans lost | Won |
|---|---|---|---|---|
| none | – | 4.3 | 4.6 | 47% |
| 4 rifles | 15% | 8.0 | 3.9 | 78% |
| 5 breachers | 13% | 9.3 | 3.9 | 76% |
| 1 armoured car | 51% | 8.2 | 2.7 | 83% |
| 2 armoured cars | 48% | 11.7 | 2.3 | 94% |

Vans have to come to a contract, and a car is the first there and the last to leave. Soldiers on foot spend about three quarters of their time on the
way or fighting in the street. One car, for 210 goods, does at least as much as four squads of rifles for 400.

- **It is not only what bots do with it.** Cars cannot take buildings, so bots leave them at contracts. Rifles and breachers that were told
  to do nothing but guard (120 matches) won 73 to 83%, still less than the 93% with cars, because they walk.
- **No single number is to blame** (120 matches each, points above a fair share):

| Two cars, but … | 2 players | 4 players |
|---|---|---|
| as they are | 45 | 56 |
| health 180 instead of 260 | 42 | 55 |
| damage 12 instead of 18 | 43 | 46 |
| speed 12 instead of 22 | 38 | 47 |
| 0.4 of the damage to vans and trucks | 40 | 42 |
| no edge over rifles | 43 | 48 |
| breachers 4 times as good against it instead of 2.4 | 45 | 60 |
| shooting range at a building 90 m instead of 130 m | 42 | 53 |
| health 200, damage 14, speed 16 | 43 | 43 |
| the same, range 90 m and 0.6 of the damage to vans | 33 | 32 |
| health 160, damage 11, speed 14, range 90 m | 34 | 27 |

I expected the range to be the reason: the rules say that cars cannot go indoors, but at a building they shoot as far as people inside. It makes no difference.
More of the counter unit does not help either, as breachers walk too.

### What repairs it

Share of wins when going for cars, 180 matches each on deals that nothing was tried on before (± 7):

| | 2 players | 3 players | 4 players | Cars made |
|---|---|---|---|---|
| fair | 50% | 33% | 25% | |
| as it is (first and second sample) | 66, 78% | 45, 58% | 48, 47% | 2.4 |
| **health 200, damage 14, speed 16** | **53%** | **40%** | **28%** | **2.5** |
| the same and 0.6 of the damage to vans and trucks | 50% | 34% | 26% | 2.4 |
| price 320 instead of 210 (110 money, 100 fuel, 110 metal) | 43% | 37% | 25% | 1.1 |

All three work. I would take the first: three numbers, no new exception to learn, and cars stay a part of the match. The
second is the most even. The higher price keeps the car special, but then most players never see one. By the
gift test the first version is still strong with two players, so look at it again after some matches with people.

### Trucks, breachers and crews

- **Trucks** are worth their price. The balance report has them as a failure, because a player without them wins as often. That only means
  that vans do the same job. They need no change in strength; if they are to matter, they need a job of their own.
- **Breachers** equal rifles. They need no change.
- **Crews:** two are enough for anybody. The price does not matter much, as nobody needs a third one. The limit of four could go down without anybody noticing.

## 5. The match

150 mirrored matches for each version and number of players, compared on the same deals. As a rough guide, differences
below 10 points in the percentages of matches and below 0.4 changes of the lead can be chance.

### Number and size of contracts

| Players | Rules | Minutes | By points | Ahead at half time won | In front for good after | Changes of the lead | Won by one or less | Players without a point |
|---|---|---|---|---|---|---|---|---|
| 2 | as it is | 14.6 | 91% | 66% | 71% | 2.0 | 7% | 3% |
| 2 | three a round, 10 to win | 18.0 | 69% | 64% | 77% | 2.3 | 13% | 0% |
| 2 | one at a time | 15.8 | 85% | 64% | 82% | 2.1 | 3% | 2% |
| 2 | amounts × 0.6 | 11.8 | 99% | 65% | 73% | 1.7 | 0% | 1% |
| 2 | amounts × 1.4 | 18.4 | 67% | 65% | 85% | 2.1 | 16% | 3% |
| 3 | as it is | 15.7 | 86% | 51% | 90% | 2.8 | 29% | 5% |
| 3 | **three a round, 8 to win** | 16.7 | 84% | 48% | 91% | **3.5** | 16% | **2%** |
| 3 | three a round, 10 to win | 19.4 | 57% | 55% | 86% | 3.8 | 27% | 2% |
| 4 | as it is | 16.6 | 85% | 45% | 87% | 2.9 | 49% | 13% |
| 4 | **three a round, 8 to win** | 17.3 | 82% | 44% | **95%** | **3.8** | 19% | **10%** |
| 4 | three a round, 10 to win | 19.4 | 59% | 47% | 91% | 4.0 | 29% | 7% |
| 4 | four a round, 8 to win | 18.6 | 67% | 46% | 93% | 3.8 | 30% | 8% |
| 4 | 6 to win | 13.9 | 95% | 44% | 96% | 2.7 | 25% | 19% |

- **Three a round with three and four players** is the best trade: about 0.7 to 0.9 more changes of the lead, fewer without a point, and the clock
  still decides only one match in six. The price: fewer matches end within one point.
- **Ten to win** or **four a round** make the clock decide a third to two thirds of the matches.
- **Smaller amounts** make matches short and the races less close: the second had 25% of a contract instead of 35% with two players. Larger ones do
  the opposite (37%), but the match gets four minutes longer and a third are ended by the clock.
- With two players no version was better in everything.

### Other rules

| Players | Rules | Minutes | Ahead at half time won | Changes of the lead | Won by (points) | Players without a point | The second had |
|---|---|---|---|---|---|---|---|
| 2 | as it is | 14.5 | 66% | 2.0 | 4.5 | 2% | 34% |
| 2 | **second place gets a point** | 13.4 | **56%** | 1.9 | **3.4** | 0% | **40%** |
| 2 | soldiers on foot 12 m/s | 13.6 | 58% | 2.3 | 4.5 | 1% | 34% |
| 3 | as it is | 15.8 | 56% | 2.8 | 3.3 | 7% | 42% |
| 3 | **second place gets a point** | 14.4 | 54% | 2.8 | 3.3 | **1%** | **48%** |
| 3 | soldiers on foot 12 m/s | 14.6 | 55% | 2.6 | 3.5 | 6% | 39% |
| 3 | second place and three a round | 14.2 | 52% | 2.7 | 3.1 | 2% | 44% |
| 4 | as it is | 16.2 | 53% | 2.9 | 2.8 | 13% | 45% |
| 4 | **second place gets a point** | 16.1 | 52% | 3.1 | 2.8 | **4%** | **51%** |
| 4 | soldiers on foot 12 m/s | 15.2 | 49% | 2.7 | 2.7 | 13% | 43% |
| 4 | second place and three a round | 16.1 | **41%** | 3.2 | 2.8 | 5% | 48% |

- **A point for second place** (for at least half of the goods) moved the closeness of single contracts most, by 6 points,
  and it does most for the last player. It gives a reason to go on with a contract that looks lost.
  As tested, it was also paid in the first round, where winning brings one point as well. That must not be: second place would be worth as
  much as first. So the proposal is to pay it only for contracts worth 2 or more. **That form was not measured.**
- **Second place and three a round together** gain little over either alone with three players. With four, the match stays the most open of all: the one ahead at half time wins
  only 41%. Perhaps that is already too open.
- **An army of 8 instead of 12, or depots at half price, change nothing.** Players rarely fill the 12.

### Tried earlier, without a gain

Four vans per depot instead of six, later contracts worth 3 and 4, fewer vans on contracts, and half the stock in buildings
([balance report](balance-report.md#fair-deals)).

## 6. What is not known

- **The proposals were not played together.** The run with the weaker car, three a round and second place in one, 240 matches each on fresh deals,
  was stopped before it had a result. Do it first:
  `MIRROR=1 node tools/balance/compare.ts variants.json 240`. Second place needs its rule written first.
- **Many comparisons were made,** and some differences will be luck. Trust what shows up in all three sizes, or in more than one sample:
  the strength of the car, more contracts for three and four, second place for the last player.
- **Bots are not people.** They give up on lost contracts and save for them more than is good. People may bluff, gang up on the leader, or
  fight for spite. With three and four players that can outweigh everything here, and a point for second place may invite deals.
- **Fun was not measured.** What was measured is whether a match stays open, turns, and leaves nobody without hope.
- **Only Budapest.** Nothing here was tried in the village.
- Whether close single races are something players miss at all. The match as a whole is close with three and four.

To ask people after a match: when did you know who would win; was there a contract that you gave up on; did you ever build a garage,
and what happened then; would you play again?

## 7. How the game got here

A summary of the earlier steps on 2026-12-29. The prototypes of the first step were never part of this repository.

**A shared goal: get the Head to an extraction point.** 48 matches of two for each version (± 14 points):

| Version | Median length (min) | First contact (min) | Longest lull | Ended by extraction, by a dead Head |
|---|---|---|---|---|
| Secret missions, as it was then | 20.9 | 5.4 | 30% | 60% by mission, 23% |
| One shared exit | 4.3 | 2.3 | 91% | 60%, 40% |
| Shared exit and three signal sites to hold | 14.6 | 2.3 | 28% | 42%, 58% |
| Separate exits on one's own side, and signals | 14.3 | 2.5 | 35% | 60%, 40% |
| Separate exits behind the rival, and signals | 14.5 | 2.5 | 27% | 25%, 75% |

An exit alone is a dash. With signal sites it works, but it is a game about soldiers. The owner wanted logistics in the central role.

**A proxy for fun.** The choice was how long a match stays in doubt while the better player still usually wins, measured by freezing matches and playing on from there.
That is what `fun.ts` does.

**The delivery race.** Its rules are in [SPEC §3](../SPEC.md#3-winning), with the games and research behind them. The main results, from the
[balance report](balance-report.md):

- Logistics beats force: few vans and many soldiers win 27%. Without roads 31%, without depots 38%, without guards 40%.
- The start used to decide too much. Whoever had food and other goods nearby won, whatever the plan. The dealer now evens out the ways, and the luck of a deal
  fell from ± 26 to ± 14 points.
- After that, matches of two were decided after about 50 to 60% of their length, and a third of them were won from a chance of under 30% (48 matches).

## 8. How to repeat this

```bash
MIRROR=1 SEED=60000 node tools/balance/report.ts 300 4
node tools/balance/gifts.ts 180 3
SEED=80000 PLAYERS=4 node tools/balance/duel.ts 180 keen-armour keen-rifles
SEED=83000 TWEAK='{"units":{"armour":{"hp":200,"dps":14,"speed":16}}}' node tools/balance/duel.ts 180 keen-armour
SEED=70000 node tools/balance/compare.ts variants.json 150 2 3 4
```

`variants.json` holds versions of the rules by name, `{ "as it is": {}, "army 8": { "command": 8 } }`. A name that ends in `@3` is played with three
players only. The range of cars and second place needed small changes to the rules, which are not in the repository.
