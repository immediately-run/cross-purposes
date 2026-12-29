# Cross Purposes — a logistics strategy game on real city maps

**Status:** built; this describes the game as it is · **Updated:** 2026-12-29

Two to four players run rival haulage organisations in the same real city. Public buildings ask for goods, everybody
may bring them, and whoever has brought everything first gets the points. All of them need the same bridges, streets,
fuel and buildings. There are two maps, built from OpenStreetMap: central Budapest, and the village of Bátorove Kosihy
([§2.4](#24-bátorove-kosihy)).

How to read this: **R-n** marks a rule. The numbers behind the rules are in
[`src/data/balance.ts`](src/data/balance.ts), which decides if the two ever differ. How they were
reached is in [docs/balance-report.md](docs/balance-report.md). The owner's answers are in
[§14](#14-the-owners-answers). Numbers of rules that were dropped are not used again.

---

## 1. What the game is

You see the city from above at an angle, with real streets and real building outlines, coloured by
who controls them. You start with a headquarters, your **Head**, five vans, two crews, three squads of rifles and some
stock. The city posts **contracts**, for example *160 metal for the museum in Kis Stáció utca, 1 point*. You take over
buildings that give goods, send vans to the contracts, build faster roads, guard your own runs and stop those of others.

**The design bet:** conflict should come from *sharing a network*, not from being told to fight. Three rules carry it:

- **R-1** Everybody delivers to the *same* places, which lie about equally far from everybody ([§3.3](#33-the-dealer)). So the
  roads of all players meet there.
- **R-2** Streets have capacity. Your convoy slows theirs, whether or not either of you meant it.
- **R-3** Only delivered goods bring points. Soldiers bring none: they protect vans and stop them. Destroying a rival's army is
  never a way to win by itself.

| | |
|---|---|
| Players | 2–4. Bots fill empty seats, so it can be played alone |
| Length | 10–20 minutes: median about 15, hard stop at 20 |
| Platform | immediately.run app, designed for a **smartphone held upright**. Also works sideways, on tablets and on computers |
| Network | WebRTC, one player hosts, invite by link (the Maze raid pattern) |

### 1.1 Not in version 1

Ranked play, accounts, chat beyond pings, saved games, replays, more than four
players, playable factions with different units.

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

### 2.1 Budapest

A rectangle of **4.96 × 3.54 km**, 47.484–47.516 N, 19.020–19.086 E. I extracted it and measured it:

| Measured from OpenStreetMap | |
|---|---|
| Buildings | 10,217 (median footprint 462 m²; 52% have a storey count) |
| Drivable street | 388 km, 3,621 junctions after merging |
| Danube crossings | 4 road bridges (Margit, Széchenyi, Erzsébet, Szabadság) and 2 metro tunnels (M2, M4) |
| Rail terminals | Nyugati, Keleti, Déli |
| Packed building outlines | 476 KB, 163 KB compressed |

![Central Budapest](docs/budapest-area.png)

What the measurements mean for the design:

- **The river is the main feature.** With all four bridges cut, Buda and Pest are disconnected on
  the street network.
- **One bridge is a nuisance, not a lock.** Losing the Chain Bridge adds 284 m to Déli → Nyugati
  and 814 m to Déli → Parliament. So blowing a bridge is allowed, and crossing *capacity* is what
  players fight over.
- **Distances set the speeds.** Typical trips between the main districts are 2–5 km. On foot that is
  minutes; by van or metro it is not. So everybody starts with vans, and contracts lie within a few minutes' drive. Vehicles keep believable speeds; the metro is the one
  thing that behaves like a teleporter.
- **Two players need less room.** The dealer keeps the nearest rivals within about 2.3 km of each
  other, so that armies this small still meet.
- **Pest is richer than Buda** (301 money sites against 60, 83 metal sites against 33). Starts are
  equalised by what is within reach, not by distance on the map.

### 2.2 From OpenStreetMap to game map

An offline script (`tools/map/`) reads a city extract and writes compact JSON that is committed to
the repository. The game never calls an OpenStreetMap server while running. A city is a bounding
box plus an entry in `tools/map/cities.py`, so another place needs no engine change. What things are called
there (metro or bus, river or stream) is in `src/data/places.ts`.

| Layer | From | Used for |
|---|---|---|
| Buildings | outlines, storeys, use | rendering, line of sight, sites |
| Streets | `highway=*` | movement graph with class, width and capacity |
| Metro, rail | `railway=*`, stations | the stations that people can ride between |
| Hills | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), every 40 m | looks only: no rule reads them |
| Water, parks | areas | obstacles, open ground |
| Landmarks | public names only | labels, contract places |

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

Single buildings are too small to tap, so the game is played on **sites**, 172 of them in Budapest: real buildings
picked by the script, spread evenly, each with a large marker. A tap selects the nearest one.

- **R-35** Only sites can be taken. A site brings its **block** with it: the ordinary buildings around
  it take the owner's colour too. Control is then readable at a glance, as whole coloured blocks.

| Site | Comes from | Gives | Tagged candidates |
|---|---|---|---|
| Bank, hotel | tags | money | 361 |
| Market, grocer | tags | food | 468 |
| Fuel station, garage | tags | fuel | 54 |
| Hardware, repair, works | tags | metal | 116 |
| Telecom, post, press | tags | hears who moves nearby | 48 |
| Police, fire | tags | cheap barracks | 18 |
| Museum, gallery | tags | posts contracts | 159 |
| Government | tags | posts contracts | 144 |
| Station | tags | metro | the 3 terminals, metro stops |

Fuel is the scarcest by geography. That is a feature: it is the resource to fight over.

### 2.4 Bátorove Kosihy

A village of 3,500 people in the south of Slovakia: **3.40 × 3.15 km**, 47.8195–47.8480 N, 18.3930–18.4385 E, with
1,627 buildings and 68 sites. The host chooses the place in the lobby. The first match for learning is always in Budapest.

- **The stream takes the place of the river.** The Vojnický potok divides the village, with 37 sites on one side and 31
  on the other, and exactly three streets cross it. It is drawn wider than it is.
- **The bus takes the place of the metro**, with the village's seven stops as stations. The rules are the same, so
  it runs even when the bridges are cut.
- **Streets are long and have few crossings.** The script puts a place to stop on them about every 120 m, so that sites have doors
  and teams can stand between crossings. Field tracks count as lanes.
- **Most sites are stand-ins.** OpenStreetMap says of few buildings here what they are. The fuel station, the
  post office, the fire station, the municipal office and two shops play themselves. Ordinary buildings with a
  large footprint play the banks, museums and the rest; nothing says that they are such a thing in reality.
- **R-4 needs help here**, because the map data does not mark every school and kindergarten. Their house numbers are listed in
  `tools/map/cities.py`. Those of the health centre, the pharmacy and the day centre were not to be found and are missing.
- The balance was fitted in Budapest and only measured here ([report](docs/balance-report.md#bátorove-kosihy)).

---

## 3. Winning

### 3.1 Contracts

- **R-7** A contract names a public building (a museum or a public office), one kind of goods, an amount and its points. The first player
  to have brought the whole amount gets the points, and the contract is closed. Shares of a contract bring nothing.
- **R-8** Public buildings belong to everybody. Nobody can take, convert or close one.
- **R-9** 8 points win at once. After 20:00, or when no contract is left, whoever has most points wins. A tie goes to whoever
  brought more to contracts, and a tie in that as well is shared.
- **R-10** When a contract is decided, everybody else gets back into their stores what they had brought to it. Vans on their way turn
  round with their load.
- **R-11** Contracts come in four rounds of two. They are posted a minute before they take goods, so that there is time to plan:

| Round | Posted | Takes goods from | Amount each | Points each |
|---|---|---|---|---|
| 1 | 0:00 | 1:00 | 160 | 1 |
| 2 | 2:30 | 3:30 | 200 | 2 |
| 3 | 5:00 | 6:00 | 240 | 2 |
| 4 | 8:00 | 9:00 | 320 | 3 |

- **R-12** Everybody sees how much each player has brought to each contract, always. When somebody reaches 70%, everybody is warned.
  Contracts of later rounds are known to nobody, not even to bots.

**Supplying.** One tap on *Supply* starts a run ([R-47](#4-economy)). The game picks the depot, the vans and the way. The player decides
*which* contracts to go for, which goods to collect for them, and where to put soldiers.

### 3.2 Why it is like this

| Choice | Reason | From |
|---|---|---|
| Two contracts at a time, eight in all, eight points to win | Nobody can have everything: going for one leaves the other to the rival. A lost one is not the end | The lanes of [Battle Line](https://www.miniaturemarket.com/reviewcorner/battle-line-review) |
| Later contracts are worth more | The best drama has fewer but bigger turns towards the end | [Ely, Frankel and Kamenica](https://marginalrevolution.com/marginalrevolution/2015/02/an-economic-model-of-the-mystery-novel-and-are-sports-suspense-optimal.html) |
| All or nothing, and the race is shown | Two bars that run side by side are exciting to watch, and tell everybody where an ambush pays | The victory points of [Company of Heroes](https://www.gamedeveloper.com/design/on-company-of-heroes) |
| Losers get their goods back | In simulation this gave more changes of the lead, and fewer losers without a point | [balance report](docs/balance-report.md) |
| No help for whoever is behind | Strong catch-up rules reward playing badly on purpose | [Positional balance](https://www.gamesprecipice.com/positional-balance/) |
| Amounts grow while the network grows | Roads and depots built early pay later | [Mini Motorways](https://www.gameshub.com/news/features/the-making-of-mini-motorways-and-the-futility-of-urban-development-4748/) |
| Vans drive by themselves, ambushes are up to the player | Raiding supply is the drama of a logistics game, driving every load is its chore | [Foxhole](https://kotaku.com/foxhole-players-are-striking-over-increased-stress-and-1848370043) |

The versions before 2026-12-29 had six kinds of secret missions, one for each player. The owner found them confusing in practice.

### 3.3 The dealer

1. **Homes.** Of 24 draws of starting buildings the dealer takes the one whose starts are at least 1,100 m apart, no more than
   2,300 m from the nearest rival, about equally good to start from, and with enough public buildings that lie equally
   far from everybody. How good a start is depends on the ways to the first goods, above all to food, which every soldier costs.
2. **Contracts.** 40 sets of eight public buildings are drawn, at least 350 m from each other where the map allows it. The dealer takes
   the set that makes the match most even: whoever has the harder start lives a little nearer to the contracts. How much
   a second of way is worth was fitted with bots ([report](docs/balance-report.md#fair-deals)).
3. **Goods** are food, fuel or metal, never the same twice in a row. Money is needed for everything anyway.

### 3.4 How a match goes

| Time | What happens |
|---|---|
| 0–1 | Take the first buildings around home, choose a contract |
| 1–6 | The small contracts. More vans, a depot or a faster road |
| 6–12 | The bigger ones. Runs are guarded and raided |
| 12–20 | Somebody reaches 8 points, or the clock decides |

---

## 4. Economy

Four resources, as in the brief. Each has one job, so a shortage tells you what to do.

| Resource | Pays for | Short of it? |
|---|---|---|
| Money | converting buildings, a share of everything | take banks |
| Food | soldiers, crews; contracts | take markets |
| Fuel | vehicles; contracts | fight for fuel stations |
| Metal | roads, bridges, tunnels, track; vehicles; conversions; contracts | take metal works |

- **R-13** Resources are physical until delivered. A van loads at a site and drives to a depot of
  yours. Only then can you spend it. Destroy the van and you take part of the load.
- **R-14** Delivered stock is one shared pool, usable anywhere. Tracking stock per depot was
  rejected: it adds bookkeeping, and R-13 already makes supply lines matter.
- **R-15** A site holds a finite stock and refills slowly. There is no safe corner to sit in forever.
- **R-36** Gathering needs no orders: a resource site you take starts sending its goods to your
  nearest depot, and free vans serve it. Tap the site to send them elsewhere. Each depot and the
  headquarters allow six vans or trucks.
- **R-47** A contract is supplied out of the stores: vans load at the depot nearest to it and bring the goods there. At most half
  of a player's vans do this at a time, so that the stores are not left to run dry. A van or truck told to work for one contract
  only does so on top of that.
- **R-48** A van carries 40, a truck 120. Trucks are slower and stay on real roads: no tunnels and no tracks.
- **R-40** Vans and crews are units like any other: they are on the map and in the bar at the bottom, can be selected and
  take orders. Unlike teams they also find work by themselves, and go back to that when an order is
  done. A van can be sent to a place, told to work for one building or contract only, or told to carry a team.
- **R-41** A team on foot can call a van. It waits at the next corner and rides at the van's speed.
  The player can pick the van and give the destination in either order. The team stays aboard until
  the last stop, a stop order, a fight it stops for, or a request to walk. Nobody shoots from a van,
  and the van takes the damage first. Sending the loaded van moves the passengers too.
- **R-39** The headquarters brings in a trickle of everything, so nobody is ever stuck.

---

## 5. Units

One "unit" is a squad or a vehicle, and units move in teams (§5.3). Prices started from the formula
in [§9.2](#92-pricing-units).

| Class | Unit | Made in | Role |
|---|---|---|---|
| Builder | **Crew** | headquarters, workshop | Works through your list of building jobs by itself. Up to four |
| Soldier | **Rifles** | headquarters, barracks | General infantry, holds buildings |
| Soldier | **Breachers** | barracks | Strong against vehicles; walls do not protect against them; take a rival's building in half the time; the only ones who can cut bridges and links |
| Soldier | **Armoured car** | garage | Fast and strong against infantry; cannot go indoors. Costs 2 command |
| Leader | **Head** | – | Strengthens teams nearby and speeds up its building. A lost Head is replaced after 90 seconds |
| Gatherer | **Van** | headquarters, depot, garage | Fetches goods and supplies contracts by itself, carries teams |
| Gatherer | **Truck** | depot | Three times a van's load, slower, roads only |

**The counter triangle:** Rifles beat Breachers, Breachers beat Armoured cars, Armoured cars beat
Rifles. Counters are meant to be *soft*: the losing side comes out even by paying somewhat more (B-6).

### 5.1 Command

- **R-16** Within 260 m of the Head a team fights 30% harder and takes buildings 60% faster. A star on the team shows it, and a
  selected Head shows its reach.
- **R-17** What is made or converted in the building the Head is in is done 1.6 times as fast.
- **R-49** Nobody is ever out. A lost Head comes back at the headquarters after 90 seconds, and a headquarters cannot be taken.
- An army is at most 12 command points. That is few enough to follow on a phone, and too few to guard everything.
  Vans are limited by depots instead.

So the Head faces a real choice: at home it speeds up production, on the road it wins fights.

### 5.2 Combat

- **R-18** Range is 90 m, or 130 m from inside a building. Fire needs line of sight, and buildings
  block it. Most fighting therefore happens along streets, at corners and across the river. At most
  four members of a team can fire at once.
- **R-19** Units inside a building take half damage, except from Breachers. Clearing it otherwise takes
  superior numbers. In the same building Rifles lose their edge over Breachers: that edge is one of range.
- Teams shoot, pick their targets and heal on their own. No unit has an activated ability that needs fast clicking: the
  game should reward plans, not hand speed.

### 5.3 Teams

- **R-37** Every soldier and the Head belongs to one of at most six teams of at most six, shown as
  large buttons at the bottom of the screen. A new unit joins a team of the same trade that waits in its
  building, or forms a new one.
  With six teams in use, a unit that cannot join a team waits inside until there is room.
- Teams can be split. One told to join another walks over and joins by itself.
- A team moves together at the pace of its slowest member.
- A team has one of two **stances**: *Engage*, or *Quiet*, which only shoots back.
- A team can have a chain of up to four orders, drawn as a line on the map: dashed along the streets it will
  take, solid from station to station where it will ride (R-44). The panel names the two stations.

---

## 6. Buildings and the network

### 6.1 Taking and converting buildings

- **R-20** A team of people inside a neutral site for 10 s takes it. A rival's building must be emptied, then held for 20 s. What it had been converted into is lost.
- **R-21** Nothing new is built on empty ground. A Crew **converts** a building you control:

| Converted into | Makes | Half price and time in |
|---|---|---|
| Depot | Vans, trucks; goods are delivered here, and runs start here | hotels, stations, telecom |
| Barracks | Rifles, Breachers | police |
| Garage | Armoured car, Van | fuel stations |
| Workshop | Crews; all building work goes 1.5 times as fast | metal works |

- **R-22** A controlled site and its block take the owner's colour and a roof pattern of
  their own, and its marker has the owner's shape, so colour is never the only signal. The four colours
  stay apart with every kind of colour blindness.

### 6.2 Links

The network is a graph. Builders change the graph, and that is their whole game. To build, pick the
link type and tap both ends; the game finds the path and shows cost and time before you
confirm.

| Link | Effect | Notes |
|---|---|---|
| Express road | 2.6 times vehicle speed, double capacity | Upgrade of a street. Everyone can use it |
| Tunnel | A hidden way between any two places up to 750 m apart, also under the river | People and vans only. Rivals see it only from close by |
| Track | A very fast way along the streets between two of your sites | People and vans only, only the owner's |
| Pontoon bridge | A new river crossing | Slow and weak. Everyone can use it |
| Roadblock | Closes a street to everybody else | Breachers clear it |

**Sabotage and diversion**

- **R-23** Breachers can cut a bridge or link. A Crew can repair a bridge.
- **R-44** People on foot ride from any station of the metro or bus to any other in 15 seconds, unless a rival holds one
  of the two. Teams use it by themselves when it is quicker. Vehicles cannot.

**R-25** Each street carries a limited number of vehicles by class. Above that, speed falls in
proportion. The bridges and the streets around a contract are where this is felt.

---

## 7. Seeing and hiding

- **R-26** You see what your teams, vans and buildings see: teams 170 m and buildings 120 m
  along open lines, everything within 60 m otherwise. A telecom site also hears everybody who moves within
  450 m, walls or not. Buildings you have seen keep their last known colour, dimmed.
- **R-27** The host sends each player only what that player can see. Hidden units, others' stores and contracts that
  are not posted yet never reach another player's browser.
- Once the match is over, everybody sees everything.
- Everybody knows from the start where the others' headquarters are, and always how each contract stands (R-12).
- Goods on the road are visible to whoever sees the van: this is what scouting is for.

---

## 8. Screen and controls

### 8.1 View

An isometric-style view with real depth: ground, houses, people and vehicles are one 3D scene.

- The camera looks down steeply enough to see into the streets. The ground rises and falls as in the real city, a little
  exaggerated, with height lines on the open hills.
- People and vehicles stand *in* the streets: a house in front hides them, and they hide what is behind.
  Whoever is hidden shows through the house, fainter than the rest, because losing one's own team
  behind a roof is no fun.
- **A unit on foot is a band, not one person:** a dozen for rifles, nine breachers behind their shields, the
  Head among bodyguards. The band gets smaller as the
  unit loses health. With more units in a team each shows fewer people, so that a team fits its street.
- Everybody walks on their own feet, as far as their steps carry them: in column along the street they came by,
  loosely around a roof, and aiming or on one knee in a fight.
- **Nobody walks or drives through houses.** Streets are drawn wider than they are where units would not fit, as on a
  printed map: at least 11.5 m from the middle to the houses, whose fronts are set back. The rules still use
  the real houses. Whoever waits stands in line along a real street; one team fits on a roof, others wait outside
  and come out of the door a few at a time.
- Vehicles follow the street with both axles and swing round when they turn back. A loaded van carries its boxes
  on the roof.
- **No two units are drawn at the same place**, though the rules allow it. Vehicles never move into each other: they
  drive on the right, queue up, go round whoever is parked, back up for each other, and leave the crossing free when
  they park. People step out of their way. A vehicle may be drawn a little behind its real place for that. If it cannot
  get on for 3 seconds, it shrinks away and turns up at the nearest free place.
- People and vehicles are in the owner's colour and larger than life, more so from further away: a person
  is about 10 pixels high in the district view. From the city view teams become markers.
- Free zoom, and one button that switches between the whole city and where you were. **City** is the
  planning view, **district** is normal play.
- A tag below a team shows its number of units, health and star. Tapping the tag or any of its people selects it. Site markers stand on poles over their roofs.
- North stays up. Turning the camera was dropped: it costs a gesture and people lose their bearings.
- Look: the immediately.run palette. Near-black ground, quiet grey buildings, bright player colours,
  strong enough contrast for daylight.
- Raw WebGL2, no engine. The city is drawn in tiles so that only what is on screen costs anything.

### 8.2 Layout, phone upright

Upright comes first because that is how an invite link opens, and apps cannot lock the orientation
or go full screen. On short landscape screens the bar moves to the right. On computers it sits at bottom centre.

```
┌──────────────────────────┐
│ money food fuel metal  ▒ │  ▒ kept clear for the platform's own button
│ points │ fuel 1★ │ metal…│  contracts with their races; tap for more
│                          │
│           map            │
│                          │
│ [mini]          [alerts] │  tap the small map for the city view
├──────────────────────────┤
│ portrait, stats, status  │  the tag in words, including leader bonuses
│ actions for the selection│  labelled buttons, including Ride or Load
│ [T1] [Van 1] … [Build]   │  swipe for more, tap twice to find a unit
└──────────────────────────┘
```

- **R-42** One **Build** button leads to everything that can be made, under three headings: units, buildings, roads
  and bridges. The game picks the building that makes a unit, and the best building to convert. When
  something is missing, the card says what, and tapping it leads there.
- **R-38** Touch targets are at least 44 pixels. Everything used often is in the lower half.
  Nothing sits on the side edges, where phones detect the back gesture.
- **R-50** The race is always on the screen: the points of all players, and for each open contract its goods, its worth and a bar for each
  player. Gold marks a contract that we supply. On the map the same bars stand on the building.
- Panels slide over the map without moving it.

### 8.3 Touch

| To do this | Do this |
|---|---|
| Look around | drag; pinch or the zoom button; tap the small map |
| Select a team, van or crew | tap its button, or tap it on the map |
| Supply a contract | tap it at the top or on the map, then *Supply* |
| Give a team a lift | select it and tap *Ride*, then a van; or select the vehicle and tap *Load*, then the team |
| Get out | *Exit* to continue on foot, or select the vehicle and tap *Unload* |
| Send it | tap a place, a building or a rival |
| Chain orders | hold on the place instead of tapping |
| Send a site's goods elsewhere | tap the site, choose *Route*, tap a depot |
| Build a link | choose it, tap both ends, confirm |
| Manage a site | tap it with no team selected: a sheet slides up with what it can become or make |
| Take back a mis-tap | Undo, for a few seconds after an order |
| Ping other players | hold with nothing selected |

Important events vibrate where the phone allows it, and always show and sound as well.

On a computer the same screen works with a mouse, plus shortcuts: 1–6 for teams, wheel to zoom,
right-click to send, space for the whole city, Escape to let go.

### 8.4 Learning it

A guided first match with smaller contracts against one slow bot explains one thing at a time, at the moment it matters.

- **R-43** In every match a line of advice says what to do next, from what the player can see.
  **Show me** moves the map there and points at it; **Do it for me** gives the order. It can be hidden, and
  brought back from the list of contracts. A test plays the guided match by the advice alone and must win it.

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
| [*Solving the three-player problem*](https://www.skeletoncodemachine.com/p/three-player-problem) | With three or more players: turtling, bashing the leader, kingmaking | R-9 and R-15, and nothing that takes from the leader: Schreiber warns that strong catch-up rules feel like punishment for playing well |

### 9.2 Pricing units

With quality *q* = health × damage per second, and strength *q · nᵃ*, equal value for money means
**cost ∝ q^(1/a)**. With *a* = 1.5 and Rifles as the reference (100 × 10 → 100), an Armoured car
(260 × 18) comes to 280. Speed, range, carrying and stealth can't be priced this way, so their prices
come from simulation.

### 9.3 The simulator

The rules are a pure TypeScript module with no browser code: same seed and same orders, same match.
The simulator runs *that same module* without graphics, so what is balanced is what is played.

**Bots** use the same orders and the same limited sight as people. Six styles: *Courier* (many vans), *Raider*
(hits supply lines), *Builder*, *Economist*, *Trucker*, *Turtle*. Three levels: 3, 13 and 30 orders a minute.

### 9.4 What must be true

Nobody can measure fun without players. What can be measured is whether a match has what games that people like have in common:
a result that stays open, turns, and a plan that matters more than speed or firepower.

| Test | How | Pass |
|---|---|---|
| **B-1** The race decides | all matches | at least 75% end by points, not by the clock |
| **B-2** Starts are fair | mirrored matches: the same style on every seat | with two, every seat 45–55% |
| **B-3** No best style | duels of all styles | none above 60% over all its duels |
| **B-4** Parts matter | the same bot with and without one thing | without it 30–47% |
| **B-6** Counters are soft | fights of 1–6 against 1–6 on real street corners | the loser of the pair needs 1.2 to 2 times the money to come out even |
| **B-7** Scouting matters | a bot that ignores what it sees | wins at most 40% |
| **B-8** Leads matter but don't decide | who is ahead at half time in points | goes on to win 55–70% with two players |
| **B-9** Length | all matches | median 12–17 min |
| **B-10** Logistics beats force | few vans and many soldiers against a balanced player | wins at most 40% |
| **B-12** Thumb speed isn't decisive | the same bot at 30 against 13 orders a minute | the faster one wins at most 60% |
| **B-14** It stays open | matches frozen again and again and played on from there | the later winner is only sure (90%) after half of the match |
| **B-16** Single deals are fair | the same deal played many times with different plans | the chance of either side is 50% ± 15 at most |
| **B-15** Nobody is left behind | all matches of two | at most 10% end with a player without points |

### 9.5 Tuning

1. Play whole matches (`tools/balance/report.ts`), and follow single ones minute by minute (`trace.ts`).
2. Freeze them and play on from there, to see when they are decided (`fun.ts`).
3. Take one thing away from one of two equal bots, to see what it is worth (`duel.ts`).
4. Play the same deals many times, to see whether the start decides them (`deals.ts`).
5. Write the result to `docs/balance-report.md`, failures included.

### 9.6 What simulation can't show

Jaffe states the main limit plainly: AI play does not predict human play. The tests show that *my
bots* find no dominant plan. People may still find one, and no simulation says whether the game is
fun. That takes people playing it.

What to watch when people play: whether they look at the race of the other contract while they supply one, whether they ever
change their mind about a contract, whether they put soldiers on roads and not only into buildings, and whether they ask for another match.

---

## 10. Network

Taken from Maze raid, whose code I read: a 16-character room code in the link, the handshake sealed
with a key made from that code and sent through public relays, then direct WebRTC with a reliable
and a fast channel.

**One host runs the match; the others send orders and receive what they can see.** The classic RTS
alternative, lockstep, has every browser simulate everything. It was rejected because every player's
browser would then hold everybody's stores and hidden units, one rounding difference ends the match, and rejoining
is hard.

| | |
|---|---|
| Simulation | 10 steps a second on the host; drawn smoothly at 60 with 150 ms interpolation |
| To each guest | what has changed in their view, as JSON on the reliable channel; positions on the fast one |
| From guests | orders, checked by the host for ownership, cost and sight |

**When a phone goes away.** A locked phone, or one that switches to a call, stops running the page. No
trick keeps it going. The design therefore expects it:

- **R-28** If a guest goes away, their teams finish their orders and then hold. After 20 s a bot plays
  carefully for them: it defends and supplies, but starts no attacks and spends no more than it earns.
  They take over again the moment they return. Phones often reload a page they had put to sleep; then
  the invite link leads back to the match, which offers its free seats by name (*Go on as Anna*).
  Anybody with the link could take one, which is fine among people who trust each other.
- **R-29** If the host goes away, the match freezes for everyone for up to 15 s. If the host is back by
  then, it continues.
- **R-30** Otherwise the longest-connected guest takes over as host, from a copy at most 10 s old. The
  others find the new host at a new address made from the same room code.
  The old host returns as a guest. The copy contains everything, so a determined cheat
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
src/sim/       rules, no browser: world, orders, movement, combat, economy, contracts, dealer
src/bots/      the six styles, using the same orders as players
src/net/       from Maze raid: room, signalling, link; new: sessions, handover, what each guest is told
src/render/    WebGL2 scene, camera, markers, touch
src/ui/        React: HUD, sheets, contracts, results; src/screens/ holds the full screens
src/data/      balance.ts, places.ts, a map and a hills file for each place, texts
tools/map/     OpenStreetMap → map file, terrain → hills
tools/balance/ simulator, reports, duels
```

All balance numbers live in `src/data/balance.ts`, which the game, the bots and the simulator share.

---

## 13. How it is checked

| | |
|---|---|
| Rules, secrecy, handover, protocol | `npm test`: whole matches must repeat exactly, also from a copy |
| Balance | `tools/balance/report.ts`, `fun.ts` and `duel.ts`, results in `docs/balance-report.md` |
| Screens and touch | a phone-sized browser |
| Speed, sound, vibration, real networks | only on real phones, by people |

---

## 14. The owner's answers

On 2026-12-25 the owner was given eight questions with defaults, and asked to list only what should
change. The answer was: "It should be optimized for playing on smartphones."

| | Question | Settled as |
|---|---|---|
| **Q1** | Name and repository | default: *Cross Purposes*, public repo `immediately-run/cross-purposes` |
| **Q2** | How a match ends | default, now R-9: at 8 points or after 20 minutes |
| **Q3** | Phones | **changed by the owner: designed for smartphones** |
| **Q4** | Secrecy of missions | gone with the missions: contracts are public |
| **Q5** | Head dies early | changed with the contracts: it is replaced after 90 seconds |
| **Q6** | Host drops out | default: continue from a guest's copy |
| **Q7** | Tone | default: stylised, bloodless, fictional organisations |
| **Q8** | Freedom while building | **changed by the owner:** "You are given total control over the design - consult with me if you are technically stuck or want to clarify the goal." Publishing by pushing to `main` of the new repo as before |

On 2026-12-29 the owner found different goals for everybody confusing in practice, asked for logistics in the central role without "a focus on
obliterating enemy troops", and chose "a delivery race to shared places".

---

## 15. Decisions and rejected alternatives

| Decided | Rejected | Because |
|---|---|---|
| Phone first, upright | desktop first with a phone mode | The owner's call. StarCraft-style controls (box select, hotkeys, right-click) don't survive on a phone |
| Teams, routes and stances | direct control of each unit | A thumb gives few orders, and a unit is too small to tap |
| At most 12 command points | 60 in the first draft, then 24 | Too many units to follow on a small screen |
| Units move on the street graph | free movement on a grid | The game is about networks, and it is far cheaper to simulate |
| The same contracts for everybody | a secret mission each; taking the Head to an extraction point | Everybody can see the race, and goods decide it instead of soldiers |
| Same units for everyone | distinct factions | What differs is the plan |
| No agents, lieutenants, safe houses, guards or carried objects | keeping them | They served the missions. Fewer things to learn |
| Contracts generated per match | hand-written scenarios | Replay value |
| Crews and vans work by themselves | ordering each one | Orders are scarce on a phone, and these would eat them all |
| Taking a rival's building destroys what it was converted into | capturing it working | Otherwise one lost barracks arms the attacker, and leads snowball |
| Host sends each guest a filtered view | lockstep | See §10 |
