# Cross Purposes — a logistics strategy game on real city maps

**Status:** final, revised for smartphones as the owner asked · **Updated:** 2026-12-25

Two to four players run rival organisations in the same real city. Each has a different secret
mission, and all of them need the same bridges, streets, fuel and buildings. The first map is
central Budapest, built from OpenStreetMap.

How to read this: **R-n** marks a rule the implementation is tested against. Numbers marked *(start
value)* are where balancing begins, and the simulator is expected to change them. Everything else is
a decision, with the reason beside it. The owner's answers are in [§14](#14-the-owners-answers).

---

## 1. What the game is

You see Budapest from above at an angle, with real streets and real building outlines, coloured by
who controls them. You start with a headquarters, your **Head** (the king), a few crews and some
stock. A sealed mission tells you what you alone must do, for example *move the prisoner held near
Astoria to Déli station*. You take over buildings, run supplies through streets that everyone else
uses, dig, bridge and sabotage, and try to finish before anyone works out what you are doing.

**The design bet:** conflict should come from *sharing a network*, not from being told to fight.
Three rules carry it:

- **R-1** Every pair of players has at least one contested asset: a crossing, a resource cluster or a
  building that both missions need. The mission dealer guarantees this ([§3.3](#33-the-dealer)).
- **R-2** Streets have capacity. Your convoy slows theirs, whether or not either of you meant it.
- **R-3** Your mission is secret until its last stage. Then everyone is told *where*, never *what*.

| | |
|---|---|
| Players | 2–4. Bots fill empty seats, so it can be played alone |
| Length | 15–30 minutes: target median 22, hard stop at 30 |
| Platform | immediately.run app, designed for a **smartphone held upright**. Also works sideways, on tablets and on computers |
| Network | WebRTC, one player hosts, invite by link (the Maze raid pattern) |

### 1.1 Not in version 1

Other cities, ranked play, accounts, chat beyond pings and set phrases, saved games,
more than four players, playable factions with different units.

### 1.2 What playing on a phone decides

The phone is the design target, not a smaller version of a desktop game. Four rules follow:

- **R-31** Everything can be done with one thumb: tap, drag, hold. Pinching works but is
  never the only way. Nothing needs a hover, a right-click, a keyboard or a second hand.
- **R-32** You command **teams and routes**, not single units. A player never has more than six teams.
- **R-33** The game can be won at 15 orders a minute. Plans win, not finger speed (tested by B-12).
- **R-34** A phone call must not ruin a match. Any player, the host included, can vanish for a
  while and come back ([§10](#10-network)).

---

## 2. The map

### 2.1 The area

A rectangle of **4.96 × 3.54 km**, 47.484–47.516 N, 19.020–19.086 E. I extracted it and measured it:

| Measured from OpenStreetMap | |
|---|---|
| Buildings | 10,217 (median footprint 462 m²; 52% have a storey count) |
| Drivable street | 388 km, 3,621 junctions after merging |
| Danube crossings | 4 road bridges (Margit, Széchenyi, Erzsébet, Szabadság) and 2 metro tunnels (M2, M4) |
| Rail terminals | Nyugati, Keleti, Déli |
| Packed building outlines | 476 KB, 163 KB compressed |

![The first map](docs/budapest-area.png)

What the measurements mean for the design:

- **The river is the main feature.** With all four bridges cut, Buda and Pest are disconnected on
  the street network.
- **One bridge is a nuisance, not a lock.** Losing the Chain Bridge adds 284 m to Déli → Nyugati
  and 814 m to Déli → Parliament. So blowing a bridge is allowed, and crossing *capacity* is what
  players fight over.
- **Distances set the speeds.** Typical trips between the main districts are 2–5 km. On foot that is
  minutes; by truck or metro it is not. Transport is therefore worth paying for.
- **Two players need less room.** Two-player matches use a 3 km wide part of the map that always
  includes the river *(start value)*, so armies this small still meet.
- **Pest is richer than Buda** (301 money sites against 60, 83 metal sites against 33). Starts are
  equalised by what is within reach, not by distance on the map.

### 2.2 From OpenStreetMap to game map

An offline script (`tools/map/`) reads a city extract and writes compact JSON that is committed to
the repository. The game never calls an OpenStreetMap server while running. A city is a bounding
box plus a small rules file, so a second city needs no engine change.

| Layer | From | Used for |
|---|---|---|
| Buildings | outlines, storeys, use | rendering, line of sight, sites |
| Streets | `highway=*` | movement graph with class, width and capacity |
| Metro, rail | `railway=*`, stations | movement graph once a player controls the stations |
| Water, parks | areas | obstacles, open ground |
| Landmarks | public names only | labels, mission places |

**R-4** Schools, kindergartens, hospitals, places of worship, social facilities and embassies (441
buildings here) are drawn but are never playable, targetable or damaged. This is a real city where
people live. Private company and resident names are dropped by the script.

**R-5** Landmarks can be captured and disabled but never destroyed. The skyline survives every match.

**R-6** "© OpenStreetMap contributors", linked to openstreetmap.org/copyright, is visible in a corner
of the map at all times. The map files are offered under the ODbL with their own licence file.
Code, unit stats and art are separate and keep the repository's licence.

### 2.3 Sites: buildings that matter

On a phone 390 pixels wide, a fingertip covers about 44 pixels. Measured against this map:

| Zoom | Width shown | A typical building | Sites are apart by |
|---|---|---|---|
| City | 3.5 km | 2 px | 38 px |
| District (normal play) | 700 m | 12 px | 191 px |
| Street | 220 m | 38 px | 607 px |

Single buildings are too small to tap, so the game is played on about 150 **sites**: real buildings
picked by the script, spread evenly, each with a large marker. A tap selects the nearest one.

- **R-35** Only sites can be taken. A site brings its **block** with it: the ordinary buildings around
  it take the owner's colour too. Control is then readable at a glance, as whole coloured blocks.

| Site | Comes from | Gives | Tagged candidates |
|---|---|---|---|
| Bank, hotel | tags | money | 361 |
| Market, grocer | tags | food | 468 |
| Fuel station, garage | tags | fuel | 54 |
| Hardware, repair, works | tags | metal | 116 |
| Telecom, post, press | tags | command range, scouting | 48 |
| Police, fire | tags | cheap barracks | 18 |
| Museum, gallery | tags | mission targets | 159 |
| Government | tags | mission targets, guarded | 144 |
| Station | tags | metro and rail access | the 3 terminals, metro stops |

Fuel is the scarcest by geography. That is a feature: it is the resource to fight over.

---

## 3. Winning

### 3.1 Rules

- **R-7** The first player to complete their mission wins, and the match ends.
- **R-8** A player whose Head is killed is out. Their buildings turn neutral. If one player is
  left, that player wins.
- **R-9** At 30:00 the player with the highest mission progress wins. Ties go to the higher value
  delivered to depots, then to the player who reached that progress first.
- **R-10** Players who complete in the same tick share the win.

The brief's sentence "multiple players may …" was cut off; R-7 and R-10 are the proposed reading, which the owner left unchanged
([Q2](#14-the-owners-answers)).

### 3.2 Missions

Every mission has three stages. **Prepare** is quiet. **Act** creates evidence that others can
find. **Finish** triggers the public alarm of R-3.

| Mission | Prepare | Act | Finish (alarm) |
|---|---|---|---|
| **Extraction** | Find which of 3 buildings holds the person | Get an Agent or a squad in | Escort them to an exit: a terminal, dock or map edge |
| **Heist** | Scout a guarded museum; get a truck | Break in, load the object (slow, one truck) | Deliver it to your headquarters |
| **Data theft** | Control a telecom site | Agents inside 2 of 3 government buildings, 60 s each | Hold the telecom site 90 s while it transmits |
| **Haul** | Build up stock | Deliver 60% of a set tonnage to a named depot | Deliver the rest |
| **Relocation** | Take a safe house across the river | Prepare it: 3 supply loads | Move your Head there and hold 60 s |
| **Lifeline** | Take both end sites | Build a road, tunnel or track link between them | Run 5 full loads across it |

These cover the brief's list: key people, resources, infiltration, theft of data and objects, and
moving the king. Lifeline is an addition, because otherwise nobody is *required* to build.

- **R-11** A carried person, object or load is dropped, not destroyed, when its carrier dies. Anyone
  can pick it up, and the owner sees where it is. A rival can delay you but not make your mission
  impossible.
- **R-12** Losing a stage costs that stage's progress, never an earlier stage's.

### 3.3 The dealer

Missions are generated from the map at the start, not written by hand. The dealer draws start
positions, missions and target buildings, and rejects the draw until all of these hold:

1. **Par time.** Each mission's estimated solo completion time is within ±8% of the others.
   Distance, tonnage and guards are the levers. The estimate is fitted to simulated games.
2. **Overlap.** Every pair of players' expected routes shares at least one contested asset (R-1).
3. **Reach.** Resources within 700 m of each start differ by at most 10%, per resource.
4. **Variety.** At most two players share a mission type. When two do, it may be the *same* person
   or object.

### 3.4 Keeping it to 15–30 minutes

| Time | What happens |
|---|---|
| 0–4 | Set up. Neutral guards make early raids on headquarters unprofitable |
| 4–14 | Expand, prepare. Sites near each start run low, which pushes everyone outward |
| 14–22 | Missions reach their last stage, alarms start |
| 22 | **Curfew**: every player's current target area is public, and guards leave |
| 30 | R-9 decides |

---

## 4. Economy

Four resources, as in the brief. Each has one job, so a shortage tells you what to do.

| Resource | Pays for | Short of it? |
|---|---|---|
| Money | taking over and converting buildings, a share of everything | take banks |
| Food | people units | take markets |
| Fuel | vehicles, metro and rail trips | fight for garages |
| Metal | building roads, bridges, tunnels, track; vehicles | take workshops |

- **R-13** Resources are physical until delivered. A Van or Truck loads at a site and drives to one
  of your depots. Only then can you spend it. Destroy or capture the vehicle and you take the load.
- **R-14** Delivered stock is one shared pool, usable anywhere. Tracking stock per depot was
  rejected: it adds bookkeeping, and R-13 already makes supply lines matter.
- **R-15** A site holds a finite stock and refills slowly, to about 25% of its starting rate *(start
  value)*. There is no safe corner to sit in forever.
- **R-36** Gathering is one gesture: drag a site's handle to a depot to make a **route**, and free
  vehicles serve it until you cancel it. Each depot runs up to 4 vehicles *(start value)*. You design routes;
  you don't direct trips.

**Starting stock** *(start value)*: 400 money, 200 food, 150 fuel, 250 metal.

---

## 5. Units

One "unit" is a squad or a vehicle, and units move in teams (§5.3). Costs are in resource points and start from the formula in
[§9.2](#92-pricing-units). All values are *start values*.

| Class | Unit | Cost | Health | Damage/s | Speed m/s | Command | Role |
|---|---|---|---|---|---|---|---|
| Builder | **Crew** | 80 | 80 | – | 9 | 1 | Converts buildings, builds and sabotages links |
| Soldier | **Rifles** | 100 | 100 | 10 | 9 | 1 | General infantry, holds buildings |
| Soldier | **Breachers** | 100 | 80 | 9 | 9 | 1 | ×3 against vehicles, ×4 against buildings and bridges |
| Soldier | **Armoured car** | 280 | 260 | 18 | 24 | 3 | Fast; ×1.4 against infantry; cannot enter buildings |
| Soldier | **Agent** | 150 | 60 | 4 | 10 | 1 | Unseen beyond 60 m; enters guarded buildings; reveals sites |
| Leader | **Lieutenant** | 180 | 120 | 4 | 10 | 0 | Extends the command network, +4 command |
| Leader | **Head** | – | 300 | 8 | 7 | 0 | The king. Network root. Can ride in vehicles |
| Gatherer | **Van** | 70 | 90 | – | 22 | 0 | Carries 20, or one squad |
| Gatherer | **Truck** | 150 | 160 | – | 17 | 0 | Carries 60, or two squads, or a mission object |

**The counter triangle:** Rifles beat Breachers (×1.5 damage), Breachers beat Armoured cars, Armoured
cars beat Rifles. At equal cost the start values give strength ratios of about 2.1, 2.2 and 1.4
under the 1.5-power law of §9.1. Counters are meant to be *soft*: a clear edge, not an automatic win.

### 5.1 Command

- **R-16** The Head, Lieutenants and telecom sites project command range (500, 350 and 600 m *(start
  value)*). A unit is **connected** if a chain of overlapping ranges links it to the Head.
- **R-17** Disconnected units still obey, but orders arrive 4 seconds late and you don't see what
  they see. Fully uncontrollable units were rejected as frustrating rather than tactical.
- Command points cap army size: 12 from the Head, 4 per Lieutenant, maximum 24 *(start values)*.
  Vans and Trucks are limited by depots instead. That is few enough to follow on a phone.

So killing Lieutenants is a real strategy, and the Head faces a real choice between safe and useful.

### 5.2 Combat

- **R-18** Range is 90 m, or 130 m from inside a building. Fire needs line of sight, and buildings
  block it. Most fighting therefore happens along streets, at corners and across the river.
- **R-19** Units inside a building take half damage. Clearing it needs Breachers or superior numbers.
- Units fight back, take cover in buildings they hold and retreat when told to, on their own. No unit has an activated ability that needs fast clicking: the
  game should reward plans, not hand speed.

### 5.3 Teams

- **R-37** Every unit belongs to one of at most six teams, shown as large buttons at the bottom of the
  screen. New units join the team of the building's rally point. Teams can be merged and split.
- A team moves together at the pace of its slowest member. If vehicles with room are in the team, its
  squads ride by themselves.
- A team has a **stance** instead of small orders: *Avoid* (go around fights), *Hold*, *Fight*.
- A team can have a chain of up to four orders, drawn as a line on the map.

---

## 6. Buildings and the network

### 6.1 Taking and converting buildings

- **R-20** A soldier squad or Agent inside a neutral site for 10 s takes it. Guarded buildings
  must be cleared first. An enemy building must be emptied, then held for 20 s.
- **R-21** Nothing new is built on empty ground. A Crew **converts** a building you control:

| Converted into | Makes | Cheaper (half price, half time) in |
|---|---|---|
| Depot | delivery point | post, stations, markets |
| Barracks | Rifles, Breachers | police, fire |
| Garage | Van, Truck, Armoured car | fuel stations, garages, repair shops |
| Safe house | Agent, Lieutenant; hides the Head | hotels |
| Workshop | Crew; faster construction | hardware, works |

- **R-22** A controlled site and its block take the owner's colour, plus a distinct
  pattern, so colour is never the only signal.

### 6.2 Links

The network is a graph. Builders change the graph, and that is their whole game. To build, pick the
link type and drag between two points; the game finds the path and shows cost and time before you
confirm.

| Link | Effect | Cost per 100 m | Notes |
|---|---|---|---|
| Express road | ×1.8 vehicle speed, double capacity | 25 metal | Upgrade of an existing street. Everyone can use it |
| Tunnel | New hidden link, including under the river | 60 metal | Squads and Vans only. Seen by Agents and by Crews nearby |
| Track | Automatic train, 120 per trip | 45 metal | Follows streets, joins stations. Only its owner uses it |
| Pontoon bridge | New river crossing | 70 metal | 317–378 m of river. Weak |
| Roadblock | Closes a street to others | 40 metal each | Breachers clear it |

**Sabotage and diversion**

- **R-23** Breachers can cut a bridge or link. A Crew repairs it for half the cost.
- **R-24** A Crew can **tap** a rival's track or a tunnel for 30 s. From then on a quarter of what
  passes goes to the tapper, until the owner's Crew finds and removes the tap. The owner sees that
  deliveries are short, not where.
- Metro lines work as fast links between stations you control. Two run under the river.

**R-25** Each street carries a limited number of vehicles by class. Above that, speed falls in
proportion. The four bridges are where this will be felt.

---

## 7. Seeing and hiding

- **R-26** You see what your connected units and buildings see: 150 m along open lines, 60 m
  otherwise. Buildings you have seen keep their last known colour, dimmed.
- **R-27** The host sends each player only what that player can see. Missions and hidden units never
  reach another player's browser.
- Evidence: broken doors, tapped tracks and cleared guards stay visible for 3 minutes to anyone who
  comes past.

---

## 8. Screen and controls

### 8.1 View

An isometric-style view, with one departure from the classic angle, because of what I measured. At the
classic 35° with true heights, **38% of street positions are hidden behind buildings**. At a 50°
camera with heights scaled to 0.35 it is **4%**, and at 0.5 it is 10%.

- Camera 50° above the horizon. Building heights scaled to 0.4. Units behind a building show as a
  coloured silhouette.
- Three zoom stops with free zoom between them. **City** is the planning view: links, routes, load and
  team icons. **District** is normal play. **Street** is for a closer look and is never required.
- Units never draw smaller than 28 pixels. Zoomed out, a team becomes one icon with a count.
- North stays up. Turning the camera was dropped: it costs a gesture and people lose their bearings.
- Look: the immediately.run palette. Near-black ground, quiet grey buildings, bright player colours,
  strong enough contrast for daylight.
- Raw WebGL2, no engine. The whole city is about 200,000 triangles, drawn in tiles so that only what
  is on screen costs anything. If a phone runs slow or warm, detail and frame rate step down
  before the game does.

### 8.2 Layout, phone upright

Upright comes first because that is how an invite link opens, and apps cannot lock the orientation
or go full screen. Held sideways, the bottom bar moves to the right-hand side.

```
┌──────────────────────────┐
│ money food fuel metal  ▒ │  ▒ kept clear for the platform's own button
│ Mission: next step       │  tap to open the mission card
│                          │
│           map            │
│                          │
│ [mini]          [alerts] │  tap the small map for the city view
├──────────────────────────┤
│ actions for the selection│  at most 5 buttons
│ [T1] [T2] [T3] [T4] [+]  │  teams: tap to select, tap again to go there
└──────────────────────────┘
```

- **R-38** Touch targets are at least 44 pixels. Everything used often is in the lower half.
  Nothing sits on the side edges, where phones detect the back gesture.

### 8.3 Touch

| To do this | Do this |
|---|---|
| Look around | drag; pinch, or double-tap and slide, to zoom |
| Select a team | tap its button, or tap it on the map |
| Send it | tap the place. A site, enemy or load offers the fitting actions as buttons |
| Chain orders | hold on the place instead of tapping |
| Make a supply route | tap a site, then drag its route handle to a depot (a plain drag always moves the map) |
| Build a link | choose it, drag from start to end, confirm |
| Manage a site | tap it: a sheet slides up with what it can become or make |
| Undo a mis-tap | an Undo button for 3 seconds after each order |
| Ping other players | hold on empty ground with nothing selected |

A cancelled order costs nothing. Expensive or final actions (cutting a bridge, moving the Head) ask
once. Important events vibrate where the phone allows it, and always show and sound as well.

On a computer the same screen works with a mouse, plus shortcuts: 1–6 for teams, wheel to zoom,
right-click to send, Escape to cancel.

### 8.4 Learning it

A 4-minute guided start against a passive bot, plus one-line hints the first time something matters.
The mission card always shows the next concrete step.

---

## 9. Balance

### 9.1 What the theory says, and what I take from it

| Source | Idea | Used here |
|---|---|---|
| [Lanchester's laws](https://en.wikipedia.org/wiki/Lanchester%27s_laws) | Strength of a force is quality × numbersᵃ: a = 1 in a queue, 2 in the open; 1.5 is a common middle | Prices (§9.2). Streets limit how many can fire, which lowers *a* and weakens snowballing. We measure *a* on the real map |
| [Jaffe, *Understanding Game Balance with Quantitative Methods*](https://digital.lib.washington.edu/researchworks/handle/1773/22797) (2013) | **Restricted play**: a thing's importance is the win rate of a player who may not use it, against one who may | The main unit and strategy tests (§9.4) |
| [Schreiber, *Game Balance Concepts*](https://gamebalanceconcepts.wordpress.com/) | Cost curves for things that are simply better; payoff matrices for things that beat each other | Prices, and the counter triangle |
| [Metagame autobalancing](https://arxiv.org/abs/2006.04419) (2020) | Say what the strategy match-ups should look like, then let an optimiser search for numbers that give it | The tuning loop (§9.5) |
| [*Re-evaluating Evaluation*](https://arxiv.org/abs/1806.02643) (2018) | Rate strategies by their share in the equilibrium of the match-up table, so weak or duplicate bots don't distort the result | Judging strategy diversity |
| [*Solving the three-player problem*](https://www.skeletoncodemachine.com/p/three-player-problem) | With three or more players: turtling, bashing the leader, kingmaking | R-3, R-15, and a curfew that hits everyone alike: Schreiber warns that strong catch-up rules feel like punishment for playing well |

### 9.2 Pricing units

With quality *q* = health × damage per second, and strength *q · nᵃ*, equal value for money means
**cost ∝ q^(1/a)**. With *a* = 1.5 and Rifles as the reference (100 × 10 → 100), an Armoured car
(260 × 18) comes to 280. Speed, range, carrying and stealth can't be priced this way, so their prices
come from simulation.

### 9.3 The simulator

The rules are a pure TypeScript module with no browser code: same seed and same orders, same match.
The simulator runs *that same module* without graphics, so what is balanced is what is played.

A probe on this map (480 moving units, target search, 20 game-minutes) took 0.7 s on one core. The
full rules with bots will cost several times more. At an assumed 4 s per game on 4 cores, about
3,600 games an hour.

**Bots** use the same orders (teams, routes, links) and the same limited sight as people. Six styles: *Rusher*, *Raider*
(hits supply lines), *Builder*, *Economist*, *Infiltrator*, *Turtle*. Each plays at three speeds that match
thumbs, not keyboards: 8, 15 and 40 orders a minute.

### 9.4 What must be true before release

| Test | How | Pass |
|---|---|---|
| **B-1** Missions are fair | 4-player games, random deals | every mission wins 25% ± 3 points |
| **B-2** Starts are fair | same games | every start 25% ± 3 points |
| **B-3** No best strategy | 6 × 6 table of styles, and its equilibrium | at least 4 styles in the equilibrium; none above 55% against it |
| **B-4** Every unit matters | restricted play: one side may not build unit X | the restricted side wins 30–47% (50% would mean X is useless, near 0% that it is compulsory) |
| **B-5** Every link type matters | restricted play, over the missions where it applies | same band |
| **B-6** Counters are soft | equal-cost fights on 200 real street corners | the counter wins 65–85% |
| **B-7** Scouting matters | restricted play: a bot that ignores what it sees | wins at most 40% |
| **B-8** Leads matter but don't decide | leader at 10:00, by mission progress and stock | goes on to win 40–60% (4 players, chance is 25%) |
| **B-9** Length | all games | median 20–24 min, 80% within 15–30, under 10% decided by R-9 |
| **B-10** Killing the king isn't the main plan | share of 4-player games ended by elimination | under 20% |
| **B-11** Holds across skill | B-1 to B-4 at each bot speed | same verdicts |
| **B-12** Thumb speed isn't decisive | the same bot at 40 against 15 orders a minute | the faster one wins at most 60% |

**Sample size.** To know a 25% win rate to ±2 points with 95% confidence takes 1,800 appearances. For
six missions that is 2,700 four-player games, about 45 minutes at the speed above. The gates use
seeds the tuning never saw.

### 9.5 Tuning

1. Set prices by formula and check fights alone (B-6).
2. Fit mission par times, then the economy (B-9).
3. Search about 25 numbers automatically. The score is the squared distance between the match-up
   table we get and the one we want, plus penalties for missed gates. Candidates are compared on
   identical seeds, which removes much of the noise.
4. Confirm on fresh seeds. Write the result to `docs/balance-report.md`, failures included.

For scale: the autobalancing paper used 50 games per match-up and 260 rounds of search, about 96
hours per experiment, because its bots plan by simulating ahead. Ours follow scripted styles, which
is far cheaper but makes them easier to outsmart. That trade is why §9.6 exists.

### 9.6 What simulation can't show

Jaffe states the main limit plainly: AI play does not predict human play. The tests show that *my
bots* find no dominant plan. People may still find one, and no simulation says whether the game is
fun. So the match summary offers a **replay file** (seed and orders, a few KB) to download, and
human games can go through the same analysis. Nothing is uploaded.

---

## 10. Network

Taken from Maze raid, whose code I read: a 16-character room code in the link, the handshake sealed
with a key made from that code and sent through public relays, then direct WebRTC with a reliable
and a fast channel.

**One host runs the match; the others send orders and receive what they can see.** The classic RTS
alternative, lockstep, has every browser simulate everything. It was rejected because every player's
browser would then hold every secret mission, one rounding difference ends the match, and rejoining
is hard.

| | |
|---|---|
| Simulation | 10 steps a second on the host; drawn smoothly at 60 with 150 ms interpolation |
| To each guest | changes only, in binary; about 7 KB/s with 80 units in view, so about 10 MB of mobile data a match |
| Host upload | about 0.2 Mbit/s with three guests, about 30 MB a match |
| From guests | orders, checked by the host for ownership, cost and sight |

**When a phone goes away.** A locked phone, or one that switches to a call, stops running the page. No
trick keeps it going. The design therefore expects it:

- **R-28** If a guest goes away, their teams finish their orders and then hold. After 20 s a bot plays
  carefully for them: it defends and supplies, but starts no attacks and spends no more than it earns.
  They take over again the moment they return.
- **R-29** If the host goes away, the match freezes for everyone for up to 15 s. If the host is back by
  then, it continues.
- **R-30** Otherwise the longest-connected guest takes over as host, from a copy at most 10 s old. The
  connections to that stand-in are opened at the start of the match, so the switch takes seconds.
  The old host returns as a guest. The copy contains everyone's secrets, so a determined cheat
  could read it. The owner was told and left this default in place.
- Played alone against bots, the match simply pauses.

**Known limits.** The host's phone knows everything, so this is a game for people who trust the host.
There is also no relay server for game traffic, and on phones that matters more than anything else
here: **some mobile networks don't allow direct connections, so some pairs of players on mobile data
won't be able to join each other.** Sharing one Wi-Fi network usually solves it, and the lobby will say
so. A real fix needs a paid relay service, which is left out unless the owner wants it.

---

## 11. Platform constraints

| Constraint | Consequence |
|---|---|
| Runs from GitHub source in the browser, no build step | Map data ships as JSON; no worker files, only small inline ones |
| Must be in the `immediately-run` organisation | Elsewhere a stranger's visit blocks WebSockets, so nobody could join |
| No browser storage; signed-out players are normal | Settings live in memory, and are saved only when signed in |
| No full screen or orientation lock; platform button sits top right | Upright layout first; that corner stays clear |
| First load is over mobile data | Map files under 500 KB compressed; no engine, fonts limited to two |

---

## 12. Code layout

```
src/sim/       rules, no browser: world, orders, movement, combat, economy, missions, dealer
src/bots/      the six styles, using the same orders as players
src/net/       from Maze raid: room, signalling, link; new: binary protocol, sight filter
src/render/    WebGL2 scene, camera, picking
src/input/     touch gestures, plus mouse and keys
src/ui/        React: menu, lobby, HUD, sheets, mission card, results
src/data/      units, links, missions, budapest/*.json
tools/map/     OpenStreetMap → map files
tools/balance/ simulator, tests B-1 to B-12, tuner, report
```

All balance numbers live in `src/data/`, so the tuner and the game read the same file.

---

## 13. Build order

Each step ends with something that can be checked.

| Step | Done when |
|---|---|
| 1. Map and view | Budapest renders and responds to touch on an emulated phone; **the owner checks speed on a real one** (goal: 60 frames a second on a recent phone, 30 on an older mid-range one) |
| 2. Rules | A full match runs without graphics; the same seed gives the same result |
| 3. Playable alone | One person can win and lose against bots in the browser |
| 4. Missions and dealer | All six missions; 1,000 deals satisfy §3.3 |
| 5. Multiplayer | Four browsers finish a match, with a guest dropping out and rejoining, and the host dropping out for good |
| 6. Balance | B-1 to B-12 pass, or the report says which don't and why |
| 7. Finish | Guided start, sound, colour-blind check, runs on immediately.run |

---

## 14. The owner's answers

On 2026-12-25 the owner was given eight questions with defaults, and asked to list only what should
change. The answer was: "It should be optimized for playing on smartphones."

| | Question | Settled as |
|---|---|---|
| **Q1** | Name and repository | default: *Cross Purposes*, public repo `immediately-run/cross-purposes` |
| **Q2** | How a match ends | default: at the first completion; same-moment finishes share the win |
| **Q3** | Phones | **changed by the owner: designed for smartphones** |
| **Q4** | Secrecy of missions | default: secret until the last stage, then the place is public |
| **Q5** | Head dies early | default: out, may watch the whole map |
| **Q6** | Host drops out | default: continue from a guest's copy |
| **Q7** | Tone | default: stylised, bloodless, fictional organisations |
| **Q8** | Freedom while building | default: everything inside this spec, including publishing by pushing to `main` of the new repo |

---

## 15. Decisions and rejected alternatives

| Decided | Rejected | Because |
|---|---|---|
| Phone first, upright | desktop first with a phone mode | The owner's call. StarCraft-style controls (box select, hotkeys, right-click) don't survive on a phone |
| Teams, routes and stances | direct control of each unit | A thumb gives few orders, and a unit is too small to tap |
| At most 24 command points | 60, as in the first draft | Too many units to follow on a small screen |
| Units move on the street graph | free movement on a grid | The game is about networks, and it is far cheaper to simulate |
| Same units for everyone; asymmetry comes from missions | distinct factions | One source of asymmetry at a time can be balanced |
| An Agent unit, not in the brief | infiltration by ordinary soldiers | Three missions need stealth, and it needs its own counter |
| Mission targets generated per match | hand-written scenarios | Replay value, and it lets par times be equalised |
| Neutral guards only at guarded sites | a police force that hunts players | A fifth actor would be hard to balance |
