// A player made of rules. It sees what a person in its place would see and gives the same orders,
// a few a minute. The styles differ in what they care about, not in what they are allowed.
import { BALANCE, TEAM_LIMIT, TEAM_SIZE, type Balance } from '../data/balance.ts';
import { distance, lookout, type City, type SiteDef } from '../sim/city.ts';
import { onFoot } from '../sim/sim.ts';
import { NEUTRAL, type Command, type Facility, type Goods, type Resource, type TeamUnit, type UnitKind } from '../sim/types.ts';
import type { OwnTeam, TeamView, View } from '../sim/view.ts';

export type Style = 'rusher' | 'raider' | 'builder' | 'economist' | 'infiltrator' | 'turtle';
export const STYLES: Style[] = ['rusher', 'raider', 'builder', 'economist', 'infiltrator', 'turtle'];

interface Taste {
  /** How soon to go for the mission: seconds of preparation it likes to have. */
  prepare: number;
  /** Goods sites it wants before it is satisfied. */
  sites: number;
  /** Pull towards rivals' goods and vans, towards their mission, and towards their Head. */
  raid: number;
  spoil: number;
  hunt: number;
  /** Fighting strength it keeps at home. */
  guard: number;
  build: number;
  /** Command points it wants before attacking anybody. */
  army: number;
  mix: Partial<Record<TeamUnit, number>>;
}

const TASTES: Record<Style, Taste> = {
  rusher: { prepare: 60, sites: 6, raid: 0.5, spoil: 0.9, hunt: 0.5, guard: 0.3, build: 0.2, army: 6, mix: { rifles: 4, breachers: 2, armour: 2 } },
  raider: { prepare: 200, sites: 7, raid: 1.2, spoil: 0.8, hunt: 0.3, guard: 0.4, build: 0.1, army: 5, mix: { rifles: 2, breachers: 1, armour: 4 } },
  builder: { prepare: 220, sites: 9, raid: 0.2, spoil: 0.7, hunt: 0.1, guard: 0.6, build: 1.2, army: 9, mix: { rifles: 3, breachers: 3, armour: 1 } },
  economist: { prepare: 300, sites: 12, raid: 0.2, spoil: 0.7, hunt: 0.2, guard: 0.6, build: 0.5, army: 9, mix: { rifles: 3, breachers: 2, armour: 3 } },
  infiltrator: { prepare: 150, sites: 7, raid: 0.4, spoil: 0.8, hunt: 0.2, guard: 0.5, build: 0.2, army: 8, mix: { rifles: 3, breachers: 1, armour: 1, agent: 3 } },
  turtle: { prepare: 320, sites: 8, raid: 0, spoil: 0.6, hunt: 0, guard: 1.3, build: 0.5, army: 12, mix: { rifles: 4, breachers: 3, armour: 1 } },
};

/** What a bot may not do; the restricted-play tests use this. */
export interface Ban {
  units?: UnitKind[];
  links?: boolean;
  vans?: boolean;
  /** Never listens in on anybody. */
  spying?: boolean;
  /** Ignores rivals it sees and alarms it hears. */
  blind?: boolean;
}

export interface Bot {
  style: Style;
  /** Orders a minute. */
  pace: number;
  ban: Ban;
  next: number;
  /** When each team was last given something to do, and by when it should have got there. */
  told: Record<number, number>;
  due: Record<number, number>;
  /** Guards it knows of or reckons with: strength by site. */
  guards: Record<number, number>;
  /** What each rival team it has met consists of. */
  met: Record<number, UnitKind[]>;
  /** When it gave which order: what the game refuses must not be asked for again and again. */
  asked: Record<string, number>;
  /** Roads it has asked for, by the site they lead to. */
  roads: number[];
  /** Careful play on behalf of a person who is away. */
  caretaker: boolean;
}

export const createBot = (style: Style, pace: number, ban: Ban = {}, caretaker = false): Bot => ({
  style, pace, ban, next: 10, told: {}, due: {}, guards: {}, met: {}, asked: {}, roads: [], caretaker,
});

const has = (goods: Goods, cost: Goods): boolean =>
  goods.money >= cost.money && goods.food >= cost.food && goods.fuel >= cost.fuel && goods.metal >= cost.metal;

interface Option {
  score: number;
  command: Command;
  team?: number;
}

/** The bot's next order, or null while it has none to give. `roll` is a random number in [0, 1). */
export function decide(bot: Bot, view: View, city: City, roll: () => number, bal: Balance = BALANCE): Command | null {
  if (view.tick < bot.next || view.over || view.players[view.me].out) return null;
  bot.next = view.tick + (600 / bot.pace) * (0.7 + 0.6 * roll());
  const mind = new Mind(bot, view, city, bal);
  const options = mind.think();
  let best: Option | null = null;
  for (const o of options) {
    if (view.tick - (bot.asked[JSON.stringify(o.command)] ?? -1e6) < (o.command.t === 'make' ? 80 : 300)) continue;
    // People do not always pick the very best either.
    o.score *= 0.85 + 0.3 * roll();
    if (o.score > 0 && (!best || o.score > best.score)) best = o;
  }
  if (!best) return null;
  bot.asked[JSON.stringify(best.command)] = view.tick;
  if (best.command.t === 'link' && best.command.kind === 'express') bot.roads.push(best.command.b);
  if (best.team !== undefined) {
    bot.told[best.team] = view.tick;
    bot.due[best.team] = view.tick + mind.journey(best.team, best.command) * 10;
  }
  return best.command;
}

/** Soldiers that set out together. */
const SQUAD = 3;

/** How much stronger than the guards a team must be to beat them behind their walls. */
const FORCE = 1.5;

const strength = (bal: Balance, t: TeamView): number =>
  t.kinds.reduce((sum, k, i) => sum + (bal.units[k].dps >= 8 ? ((bal.units[k].dps * bal.units[k].hp) / 1000) * (t.health[i] / 100) : 0), 0) ** 0.8;

/** How strong one team is against another in the open: what each side is good against counts. */
const against = (bal: Balance, a: TeamView, b: TeamView): number =>
  a.kinds.reduce((sum, k, i) => {
    const { dps, hp } = bal.units[k];
    if (dps < 8) return sum;
    const edge = b.kinds.reduce((n, o) => n + (bal.versus[k]?.[o] ?? 1), 0) / b.kinds.length;
    return sum + ((dps * hp) / 1000) * (a.health[i] / 100) * edge;
  }, 0) ** 0.8;

/** Whether vans already go by a track or tunnel of our own. */
const trackAlong = (v: View, a: number, b: number): boolean =>
  v.links.some((l) => l.owner === v.me && l.kind !== 'express' && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));

/** The same against people behind walls, which do not stop breachers. */
const siege = (bal: Balance, t: TeamView): number =>
  t.kinds.reduce((sum, k, i) => sum + (bal.units[k].dps >= 8 ? ((bal.units[k].dps * bal.units[k].hp) / 1000) * (t.health[i] / 100) * (k === 'breachers' ? 1 / bal.combat.cover : 1) : 0), 0) ** 0.8;

class Mind {
  private readonly bot: Bot;
  private readonly v: View;
  private readonly city: City;
  private readonly bal: Balance;
  private readonly taste: Taste;
  private readonly options: Option[] = [];
  private readonly mine: Array<TeamView & { own: OwnTeam }>;
  private readonly foes: TeamView[];
  private readonly owned: SiteDef[];
  private readonly home: { x: number; y: number };
  private readonly time: number;
  /** The team that waits at home until it is strong enough for what the mission asks. */
  private host = -1;
  /** Goods put aside for what the mission cannot do without. */
  private reserve: Goods = { money: 0, food: 0, fuel: 0, metal: 0 };

  constructor(bot: Bot, view: View, city: City, bal: Balance) {
    this.bot = bot;
    this.v = view;
    this.city = city;
    this.bal = bal;
    this.taste = TASTES[bot.style];
    this.mine = view.teams.flatMap((t) => {
      const own = view.own.find((o) => o.id === t.id);
      return own ? [{ ...t, own }] : [];
    });
    this.foes = view.teams.filter((t) => t.owner !== view.me && t.owner !== NEUTRAL);
    this.owned = city.sites.filter((s) => view.sites[s.id].owner === view.me);
    const hq = this.owned.find((s) => view.sites[s.id].facility === 'hq') ?? this.owned.find((s) => view.sites[s.id].facility) ?? this.owned[0];
    this.home = hq ? city.nodes[hq.node] : (this.mine[0] ?? { x: 0, y: 0 });
    this.time = view.tick / 10;
    if (!bot.ban.blind) for (const t of this.foes) bot.met[t.id] = t.kinds;
  }

  think(): Option[] {
    this.save();
    this.muster();
    this.economy();
    this.produce();
    this.convert();
    this.mission();
    this.works();
    if (!this.bot.caretaker && !this.bot.ban.blind) this.contest();
    this.defend();
    this.safeHead();
    this.rides();
    return this.options;
  }

  /** Seconds an order should take, streets and a little work at the end included. */
  journey(team: number, c: Command): number {
    const t = this.mine.find((o) => o.id === team);
    if (!t) return 0;
    const into = c.t === 'merge' ? this.mine.find((o) => o.id === c.into) : null;
    const node = c.t === 'go' ? (c.site >= 0 ? this.city.sites[c.site].node : c.node) : c.t === 'cut' ? (this.city.bridgeNodes[c.bridge - 1]?.[0] ?? this.v.links.find((l) => l.edge === c.edge)?.a) : -1;
    const to = into ?? this.city.nodes[node];
    return to ? this.walk(t, to) + 25 : 40;
  }

  /** Seconds from where a team is to somewhere else, by street or by metro. */
  private walk(t: TeamView, to: { x: number; y: number }): number {
    const speed = Math.min(...t.kinds.map((k) => this.bal.units[k].speed));
    const streets = (distance(t.x, t.y, to.x, to.y) * 1.45) / speed;
    if (t.cargo > 0 || !t.kinds.every((k) => onFoot(k))) return streets;
    const open = this.city.sites.filter((s) => s.kind === 'station' && (this.v.sites[s.id].owner === NEUTRAL || this.v.sites[s.id].owner === this.v.me));
    const gap = (p: { x: number; y: number }) => Math.min(...open.map((s) => distance(s.x, s.y, p.x, p.y)));
    return Math.min(streets, ((gap(t) + gap(to)) * 1.45) / speed + this.bal.metroSeconds);
  }

  /** A van for whoever has a long walk ahead. */
  private rides(): void {
    const { v } = this;
    if (v.vans[0] < 3 || this.bot.ban.vans) return;
    const taken = v.staff.filter((w) => w.lift >= 0).length;
    for (const t of this.mine) {
      const o = t.own.orders[0];
      if (o?.t !== 'go' || t.ride > 0 || t.fighting || !t.kinds.every((k) => onFoot(k)) || (taken > 0 && t.cargo === 0)) continue;
      const seconds = this.walk(t, this.city.nodes[o.node]);
      if (t.cargo > 0 ? seconds > 20 : seconds > 80 && v.vans[0] > 3) this.want(t.cargo > 0 ? 7 : seconds / 60, { t: 'lift', team: t.id });
    }
  }

  /** Strength already at or on its way to a site. */
  private sent(site: number, not?: TeamView): number {
    return this.mine.reduce((n, t) => {
      const o = t.own.orders[0];
      return t !== not && (o ? o.t === 'go' && o.site === site : t.inside === site) ? n + Math.max(0.1, strength(this.bal, t)) : n;
    }, 0);
  }

  private muster(): void {
    const { v } = this;
    if (this.time < 100 || this.power() === 0) return;
    const teams = this.mine.filter((t) => this.fighters(t) && this.takes(t) && t.kinds.length < TEAM_SIZE);
    const strong = this.mine.some((t) => this.fighters(t) && siege(this.bal, t) >= this.power());
    if (strong || teams.length === 0) return;
    const home = this.owned.find((s) => v.sites[s.id].facility === 'barracks')?.id ?? this.hq();
    if (home < 0) return;
    const at = this.at(home);
    const pull = (t: TeamView) => strength(this.bal, t) - distance(t.x, t.y, at.x, at.y) / 2500 + (t.inside === home ? 1 : 0);
    const host = teams.sort((a, b) => pull(b) - pull(a))[0];
    this.host = host.id;
    if (host.inside !== home && this.idle(host)) this.go(2.6, host, home);
    // Call in as many of the others as it takes, nearest first.
    let kinds = host.kinds.length;
    let power = siege(this.bal, host);
    for (const t of teams.slice(1).sort((a, b) => distance(a.x, a.y, at.x, at.y) - distance(b.x, b.y, at.x, at.y))) {
      if (power >= this.power() || kinds + t.kinds.length > TEAM_SIZE) continue;
      kinds += t.kinds.length;
      power += siege(this.bal, t);
      if (t.inside === home && host.inside === home) this.want(3, { t: 'merge', team: t.id, into: host.id }, t.id);
      else if (t.inside !== home && this.idle(t)) this.go(2.4, t, home);
    }
  }

  private save(): void {
    const unit = this.missionUnit();
    const { mission } = this.v;
    const put = (cost: Goods, by = 1) => {
      for (const r of Object.keys(cost) as Resource[]) this.reserve[r] += cost[r] * by;
    };
    if (unit) {
      put(this.bal.units[unit].cost);
      const maker = unit === 'truck' ? 'garage' : 'safehouse';
      if (!this.owned.some((s) => this.v.sites[s.id].facility === maker) && !this.v.jobs.some((j) => j.facility === maker)) put(this.bal.convert[maker].cost);
    }
    if (mission.kind === 'lifeline' && mission.stage === 1) this.reserve.metal += 350;
    if ((mission.kind === 'haul' || mission.kind === 'relocation') && mission.stage < 2 && !this.bot.ban.links && this.bot.roads.length === 0 && this.time > 120) this.reserve.metal += 100;
    if (mission.kind === 'haul' || mission.kind === 'relocation' || mission.kind === 'lifeline') this.reserve[mission.res] += this.bal.economy.vanLoad * (mission.stage > 0 ? 4 : 1);
  }

  private spare(cost: Goods, by = 1): boolean {
    const { goods } = this.v;
    return (Object.keys(cost) as Resource[]).every((r) => cost[r] === 0 || goods[r] - this.reserve[r] >= cost[r] * by);
  }

  private want(score: number, command: Command, team?: number): void {
    if (score > 0) this.options.push({ score, command, team });
  }

  private at(site: number): { x: number; y: number } {
    return this.city.nodes[this.city.sites[site].node];
  }

  /** Whether a team can be sent somewhere without undoing an order it was just given; `patience` seconds are enough when it is urgent. */
  private idle(t: TeamView & { own: OwnTeam }, patience = 1e6): boolean {
    if (t.own.orders.length === 0) return true;
    const o = t.own.orders[0];
    if (o.t === 'go' && o.site >= 0 && t.inside === o.site) {
      const s = this.v.sites[o.site];
      // Never walk off in the middle of a job.
      if (t.own.work > 0 || (s.taker === this.v.me && s.taking > 0)) return false;
      return s.owner === this.v.me || this.v.tick > (this.bot.due[t.id] ?? 0) + 150;
    }
    return this.v.tick > (this.bot.due[t.id] ?? 0) || (this.v.tick - (this.bot.told[t.id] ?? -1e6)) / 10 > patience;
  }

  private hasHead = (t: TeamView): boolean => t.kinds.includes('head');
  /** Whether it can take a building: trucks and armour cannot. */
  private takes = (t: TeamView): boolean => t.cargo === 0 && !this.hasHead(t) && t.kinds.some((k) => k !== 'truck' && k !== 'armour') && !(this.v.mission.kind === 'heist' && t.kinds.includes('truck'));
  private agents = (t: TeamView): boolean => t.kinds.every((k) => k === 'agent');
  private fighters = (t: TeamView): boolean => !this.hasHead(t) && t.kinds.some((k) => this.bal.units[k].dps >= 8);

  /** Soldiers fresh from the barracks wait there for each other: one at a time they only get killed. */
  private gathers = (t: TeamView): boolean =>
    t.inside >= 0 && this.v.sites[t.inside].owner === this.v.me && this.v.sites[t.inside].facility === 'barracks' &&
    this.fighters(t) && t.kinds.length < SQUAD && this.v.command[0] < this.v.command[1];

  private danger(x: number, y: number, within: number): number {
    if (this.bot.ban.blind) return 0;
    let sum = 0;
    for (const f of this.foes) if (distance(f.x, f.y, x, y) < within) sum += strength(this.bal, f);
    return sum;
  }

  /** What it saw last, or what a building of the kind usually has. */
  private guards(site: number): number {
    if (this.v.sites[site].seen) {
      this.bot.guards[site] = this.v.teams.reduce((n, t) => n + (t.owner === NEUTRAL && t.inside === site ? strength(this.bal, t) : 0), 0);
    }
    // They go home at the curfew.
    if (this.time > this.bal.clock.curfew) return 0;
    const { kind } = this.city.sites[site];
    const { mission } = this.v;
    if (this.bot.guards[site] === undefined && mission.kind === 'heist' && site === mission.sites[0]) return this.bal.missions.guards.heist! ** 0.8;
    return this.bot.guards[site] ?? (kind === 'police' || kind === 'gov' || kind === 'museum' ? 1 : 0);
  }

  private go(score: number, t: TeamView & { own: OwnTeam }, site: number): void {
    const o = t.own.orders[0];
    if (o?.t === 'go' && o.site === site) return;
    this.want(score, { t: 'go', team: t.id, node: -1, site }, t.id);
  }

  // ---- goods

  private economy(): void {
    const { v, bal, city } = this;
    const goods = (Object.keys(v.goods) as Resource[]);
    const count = (r: Resource) => this.owned.filter((s) => s.kind === r && !v.sites[s.id].facility).length;
    const enough = this.owned.filter((s) => goods.includes(s.kind as Resource)).length / this.taste.sites;
    // Spread out while there is nobody to fight.
    const first = this.mine.find((t) => this.fighters(t) && t.kinds.length > 1);
    if (this.time < 60 && first && this.mine.length < 5) this.want(3, { t: 'split', team: first.id, members: [0] });
    for (const t of this.mine) {
      if (t.id === this.host || this.gathers(t) || !this.takes(t) || !this.idle(t) || (this.agents(t) && this.missionNeedsAgents())) continue;
      for (const s of city.sites) {
        const known = v.sites[s.id];
        if (known.owner !== NEUTRAL || !goods.includes(s.kind as Resource)) continue;
        const at = this.at(s.id);
        const fromHome = distance(at.x, at.y, this.home.x, this.home.y);
        if (fromHome > 1700 || this.mine.some((o) => o !== t && o.own.orders[0]?.t === 'go' && (o.own.orders[0] as { site: number }).site === s.id)) continue;
        const way = distance(t.x, t.y, at.x, at.y);
        const short = 1 + 1.2 / (1 + count(s.kind as Resource)) + (v.goods[s.kind as Resource] < 100 ? 0.8 : 0) + (s.kind === v.mission.res && v.mission.need > 1 && count(s.kind as Resource) < 3 ? 0.6 : 0);
        this.go((short * 1.5 * (1.2 - Math.min(1, enough) * 0.75)) / (1 + way / 500 + fromHome / 900) - this.danger(at.x, at.y, 250) * 0.1, t, s.id);
      }
    }
    // A goods site without a route is wasted; the game makes one when it is taken, a lost depot may drop it.
    const depots = this.owned.filter((s) => v.sites[s.id].facility === 'hq' || v.sites[s.id].facility === 'depot');
    for (const s of this.owned) {
      if (!goods.includes(s.kind as Resource) || v.sites[s.id].facility || v.routes.some((r) => r.from === s.id) || depots.length === 0) continue;
      const to = [...depots].sort((a, b) => distance(a.x, a.y, s.x, s.y) - distance(b.x, b.y, s.x, s.y))[0];
      this.want(1.6, { t: 'route', from: s.id, to: to.id });
    }
    const routes = v.routes.length;
    if (v.vans[0] < Math.min(v.vans[1], routes * 1.5 + 1)) this.make('van', 1.5 - v.vans[0] * 0.07, bal.units.van.cost, v.vans[0] < 6);
    if (v.crews[0] < 1 + (this.taste.build > 0.4 ? 1 : 0)) this.make('crew', 1.2, bal.units.crew.cost);
    if (v.vans[0] >= v.vans[1] && routes > v.vans[1] && depots.length < 3) this.toFacility('depot', 0.9);
  }

  /** The team at a site that a new soldier would join, if any. */
  private room = (site: number): boolean => this.mine.some((t) => t.inside === site && t.kinds.length < TEAM_SIZE && t.kinds.every((k) => k !== 'agent' && k !== 'truck' && k !== 'head'));

  private make(unit: UnitKind, score: number, cost: Goods, vital = false): void {
    if (this.bot.ban.units?.includes(unit) || !(vital ? has(this.v.goods, cost) : this.spare(cost))) return;
    const pool = unit === 'van' || unit === 'crew';
    // Keep one of the six teams free while the mission still needs specialists.
    const free = this.mine.length < TEAM_LIMIT - (vital || !this.missionUnit() ? 0 : 1);
    let best = -1;
    let least = Infinity;
    for (const s of this.owned) {
      const { facility, queue } = this.v.sites[s.id];
      if (!facility || !this.bal.makes[facility].includes(unit) || queue.length >= 2 || (!pool && !free && (vital || !this.room(s.id)))) continue;
      const wait = queue.reduce((n, q) => n + q.left, 0);
      if (wait < least) {
        least = wait;
        best = s.id;
      }
    }
    if (best >= 0) this.want(score / (1 + least / 40), { t: 'make', site: best, unit });
  }

  // ---- army

  /** Our usual mix, turned towards what beats the rivals we have met. */
  private mix(): Array<[TeamUnit, number]> {
    const met = Object.values(this.bot.met).flat();
    const mix = Object.entries(this.taste.mix) as Array<[TeamUnit, number]>;
    // Guards sit behind walls.
    const walls = this.v.mission.stage < 2 && this.power() > 0;
    return mix.map(([unit, share]) => {
      const edge = met.reduce((n, k) => n + ((this.bal.versus[unit]?.[k] ?? 1) - 1), 0) / Math.max(1, met.length);
      return [unit, share * Math.max(0.3, 1 + 2 * edge) * (walls && unit === 'breachers' ? 2 : 1)];
    });
  }

  private produce(): void {
    const { v, bal } = this;
    const [used, limit] = v.command;
    const have: Partial<Record<TeamUnit, number>> = {};
    for (const t of this.mine) for (const k of t.kinds) have[k] = (have[k] ?? 0) + 1;
    const mix = this.mix();
    const total = mix.reduce((n, [, share]) => n + share, 0);
    const wanted = v.sites.some((s) => s.owner === v.me && s.queue.some((q) => q.unit === 'agent' || q.unit === 'truck'));
    const rich = Math.min(v.goods.money, v.goods.food + 60) / 260;
    for (const [unit, share] of mix) {
      if (used + bal.units[unit].command > limit) continue;
      const lack = share / total - (have[unit] ?? 0) / Math.max(4, used);
      this.make(unit, 0.75 + lack + Math.min(0.8, rich * 0.3) + (used < 4 ? 0.4 : 0), bal.units[unit].cost);
    }
    if (used > limit - 3 && limit < Math.min(bal.command.max, this.taste.army * 1.6)) this.make('lieutenant', 1.5, bal.units.lieutenant.cost);
    const needs = this.missionUnit();
    if (needs && !wanted && used + bal.units[needs].command <= limit) this.make(needs, 2.6, bal.units[needs].cost, true);
    // Small teams of the same trade are stronger as one.
    const strongest = Math.max(0, ...this.mine.filter(this.fighters).map((t) => siege(bal, t)));
    const weak = this.time > 100 && strongest < this.power();
    const crowded = this.mine.length >= TEAM_LIMIT - 1;
    // Goods and command to spare, but no team left for a new soldier.
    const stuck = crowded && used < limit - 1;
    // Then a small one comes home and is filled up there.
    const makers = this.owned.filter((s) => v.sites[s.id].facility === 'barracks');
    if (stuck && this.host < 0 && makers.length > 0 && !makers.some((s) => this.room(s.id))) {
      for (const t of this.mine) {
        if (!this.fighters(t) || !this.takes(t) || t.kinds.length > 3 || !this.idle(t)) continue;
        for (const s of makers) {
          const at = this.at(s.id);
          this.go(2.4 / (1 + distance(t.x, t.y, at.x, at.y) / 1200), t, s.id);
        }
      }
    }
    if (weak || crowded) {
      for (const a of this.mine) {
        for (const b of this.mine) {
          if (a === b || (this.host >= 0 ? a.id !== this.host : a.id >= b.id) || !this.fighters(a) || !this.fighters(b) || a.kinds.length + b.kinds.length > 6 || !this.idle(b)) continue;
          // Nobody runs after a team that is walking away.
          if (a.own.orders.length > 0 && a.inside < 0) continue;
          if (a.kinds.includes('armour') !== b.kinds.includes('armour')) continue;
          this.want((needs !== null && crowded ? 3 : weak || stuck ? 2.4 : 1.1) / (1 + distance(a.x, a.y, b.x, b.y) / 700), { t: 'merge', team: b.id, into: a.id }, b.id);
        }
      }
    }
  }

  /** The strength of the team our mission calls for right now. */
  private power(): number {
    const { mission, sites } = this.v;
    if (mission.stage === 2) return 3;
    const guard = Math.max(0, ...mission.sites.map((s) => (sites[s].owner === this.v.me || mission.done.includes(s) ? 0 : this.guards(s))));
    return guard * FORCE;
  }

  private missionNeedsAgents(): boolean {
    const { mission } = this.v;
    return (mission.kind === 'data' && mission.done.length < 2) || (mission.kind === 'extraction' && mission.stage < 2);
  }

  private missionUnit(): TeamUnit | null {
    const { mission } = this.v;
    const count = (k: TeamUnit) => this.mine.reduce((n, t) => n + t.kinds.filter((x) => x === k).length, 0);
    const banned = (k: TeamUnit) => this.bot.ban.units?.includes(k);
    if (mission.kind === 'heist' && count('truck') === 0) return 'truck';
    if (mission.kind === 'data' && mission.done.length < 2 && count('agent') < 2) return 'agent';
    if (mission.kind === 'extraction' && mission.stage < 2 && count('agent') < 2 && !banned('agent') && this.bot.style !== 'rusher') return 'agent';
    return null;
  }

  // ---- buildings

  private convert(): void {
    const { v } = this;
    const have = (f: Facility) => this.owned.filter((s) => v.sites[s.id].facility === f).length + v.jobs.filter((j) => j.facility === f).length;
    const needs = this.missionUnit();
    if (needs === 'agent' && have('safehouse') === 0) this.toFacility('safehouse', 2.6, true);
    if (needs === 'truck' && have('garage') === 0) this.toFacility('garage', 2.6, true);
    if (this.time < 45) return;
    const { mix } = this.taste;
    if (have('barracks') === 0) this.toFacility('barracks', 1.5);
    if (have('garage') === 0 && (mix.armour ?? 0) >= 2) this.toFacility('garage', 1.2);
    if (have('safehouse') === 0 && ((mix.agent ?? 0) > 0 || v.command[0] > v.command[1] - 4)) this.toFacility('safehouse', 1.1);
    if (have('barracks') === 1 && v.goods.money > 500) this.toFacility('barracks', 0.8);
    if (have('workshop') === 0 && this.taste.build > 1) this.toFacility('workshop', 0.9);
  }

  /** Turn one of our buildings into something: the cheapest that is not needed for goods. */
  private toFacility(facility: Exclude<Facility, 'hq'>, score: number, vital = false): void {
    const { v, bal } = this;
    const { cost, cheapIn } = bal.convert[facility];
    if (v.jobs.some((j) => j.facility === facility) || v.crews[0] === 0) return;
    let best = -1;
    let top = -Infinity;
    for (const s of this.owned) {
      const known = v.sites[s.id];
      if (known.facility || v.jobs.some((j) => j.site === s.id) || v.mission.sites.includes(s.id)) continue;
      const cheap = cheapIn.includes(s.kind);
      const goods = s.kind in v.goods;
      const value = (cheap ? 1.2 : 0) - (goods ? 1 : 0) - distance(s.x, s.y, this.home.x, this.home.y) / 1500;
      if (value > top) {
        top = value;
        best = s.id;
      }
    }
    const price = best >= 0 && cheapIn.includes(this.city.sites[best].kind) ? 0.5 : 1;
    if (best >= 0 && (vital ? v.goods.money >= cost.money * price && v.goods.food >= cost.food * price && v.goods.metal >= cost.metal * price : this.spare(cost, price))) {
      this.want(score, { t: 'convert', site: best, facility });
      return;
    }
    if (best >= 0 && top > -0.9) return;
    // Nothing suitable yet: go and take something.
    for (const t of this.mine) {
      if (!this.takes(t) || !this.idle(t)) continue;
      for (const s of this.city.sites) {
        if (v.sites[s.id].owner !== NEUTRAL || (!cheapIn.includes(s.kind) && s.kind in v.goods) || this.guards(s.id) > siege(bal, t) * 0.7) continue;
        const at = this.at(s.id);
        const d = distance(t.x, t.y, at.x, at.y) + distance(this.home.x, this.home.y, at.x, at.y);
        this.go((score * (cheapIn.includes(s.kind) ? 1.1 : 0.85)) / (1 + d / 1200), t, s.id);
      }
    }
  }

  // ---- the mission

  private mission(): void {
    const { v, bal, city } = this;
    const m = v.mission;
    const ready = Math.min(1, 0.35 + this.time / this.taste.prepare);
    const urge = (1.7 + (m.stage === 2 ? 1.4 : m.stage === 1 ? 0.4 : 0)) * ready + Math.max(0, this.time - 700) / 500;
    const own = (s: number) => v.sites[s].owner === v.me;
    const near = (t: TeamView, s: number) => 1 / (1 + distance(t.x, t.y, this.at(s).x, this.at(s).y) / 1500);
    const send = (site: number, score: number, fit: (t: TeamView) => boolean, power = 0) => {
      for (const t of this.mine) {
        if (!fit(t) || (this.bot.ban.blind ? false : siege(bal, t) < power)) continue;
        if (!this.idle(t, m.stage === 2 ? 60 : undefined)) continue;
        this.go(score * near(t, site) * (0.8 + Math.min(0.4, strength(bal, t) * 0.05)), t, site);
      }
    };
    const carrier = this.mine.find((t) => t.cargo > 0);
    if (carrier && (m.kind === 'extraction' || m.kind === 'heist')) {
      const goal = m.kind === 'extraction' ? m.sites[3] : m.sites[1];
      if (carrier.inside !== goal) this.go(6, carrier, goal);
      // Others clear the way.
      send(goal, urge * 0.8, (t) => this.fighters(t) && t.id !== carrier.id);
      return;
    }
    if (m.dropped >= 0) {
      const at = city.nodes[m.dropped];
      for (const t of this.mine) {
        if (this.hasHead(t) || (m.kind === 'heist' && !t.kinds.includes('truck'))) continue;
        const o = t.own.orders[0];
        if (o?.t === 'go' && o.node === m.dropped) continue;
        this.want(4 / (1 + distance(t.x, t.y, at.x, at.y) / 1000), { t: 'go', team: t.id, node: m.dropped, site: -1 }, t.id);
      }
      return;
    }
    /** Take and keep a site; send somebody back if it is threatened. */
    const hold = (site: number, score: number) => {
      if (!own(site) && this.sent(site) <= this.guards(site) * FORCE) send(site, score, (t) => this.takes(t) && (this.fighters(t) || v.sites[site].owner === NEUTRAL), this.guards(site) * 0.9);
    };
    switch (m.kind) {
      case 'extraction':
        for (const s of m.sites.slice(0, 3)) {
          if (m.done.includes(s) || this.mine.some((t) => t.inside === s || (t.own.orders[0]?.t === 'go' && t.own.orders[0].site === s))) continue;
          send(s, urge * 1.2, this.agents);
          send(s, urge * 0.85, (t) => this.fighters(t), this.guards(s) * 1.1 + 1);
        }
        return;
      case 'heist': {
        const [from] = m.sites;
        const truck = this.mine.find((t) => t.kinds.includes('truck'));
        const clear = v.sites[from].owner === v.me || this.guards(from) === 0;
        if (!clear) send(from, urge, (t) => this.fighters(t), this.guards(from) * FORCE);
        else if (truck && this.idle(truck, 30)) this.go(urge * 2, truck, from);
        if (clear) send(from, urge * 0.5, (t) => this.fighters(t) && t !== truck);
        return;
      }
      case 'data':
        hold(m.sites[3], urge * (m.stage === 2 ? 2 : 1));
        if (m.stage === 2 && own(m.sites[3])) send(m.sites[3], urge * 0.9, (t) => this.fighters(t));
        for (const s of m.sites.slice(0, 3)) {
          if (m.done.length >= 2 || m.done.includes(s) || this.mine.some((t) => this.agents(t) && (t.inside === s || (t.own.orders[0]?.t === 'go' && t.own.orders[0].site === s)))) continue;
          send(s, urge * 1.5, this.agents);
        }
        // One pair of agents can be in two places if it splits up.
        for (const t of this.mine) {
          if (this.agents(t) && t.kinds.length > 1 && m.done.length === 0 && this.mine.length < TEAM_LIMIT && this.idle(t)) {
            this.want(urge, { t: 'split', team: t.id, members: [0] });
          }
        }
        return;
      case 'haul':
      case 'relocation': {
        const [goal] = m.sites;
        hold(goal, urge * 2);
        if (m.kind === 'relocation' && m.stage === 2) {
          const head = this.mine.find(this.hasHead);
          if (head) this.go(5, head, goal);
          send(goal, urge * 0.6, (t) => this.fighters(t));
          return;
        }
        this.haul(this.hq(), goal, urge);
        return;
      }
      case 'lifeline': {
        const [a, b] = m.sites;
        hold(a, urge * 1.8);
        hold(b, urge * 1.8);
        const metal = (bal.links.track.metal * distance(this.at(a).x, this.at(a).y, this.at(b).x, this.at(b).y) * 1.4) / 100;
        if (m.stage === 1 && own(a) && own(b) && v.goods.metal >= metal && !v.jobs.some((j) => j.link === 'track' || j.link === 'tunnel')) {
          this.want(3, { t: 'link', kind: 'track', a: city.sites[a].node, b: city.sites[b].node });
        }
        if (m.stage === 2) {
          this.haul(a, b, urge);
          const up = v.links.some((l) => l.kind === 'track' && l.owner === v.me && l.a === city.sites[a].node && l.b === city.sites[b].node);
          if (!up && v.goods.metal >= metal && !v.jobs.some((j) => j.link === 'track')) this.want(3, { t: 'link', kind: 'track', a: city.sites[a].node, b: city.sites[b].node });
        }
      }
    }
  }

  private hq(): number {
    return this.owned.find((s) => this.v.sites[s.id].facility === 'hq')?.id ?? this.owned.find((s) => this.v.sites[s.id].facility === 'depot')?.id ?? -1;
  }

  private haul(from: number, to: number, urge: number): void {
    const { v } = this;
    if (from < 0 || v.sites[to].owner !== v.me || v.routes.some((r) => r.kind === 'haul' && r.to === to)) return;
    this.want(urge * 2, { t: 'route', from, to });
  }

  // ---- bridges, tunnels and blocks

  private works(): void {
    const { v, city, bal, taste } = this;
    const m = v.mission;
    const bankOf = (site: number) => city.bank[city.sites[site].node];
    const base = this.hq();
    if (base < 0) return;
    const goals = m.sites.filter((s) => !m.done.includes(s));
    const crossing = v.routes.filter((r) => bankOf(r.from) !== bankOf(r.to));
    const across = crossing.length > 0 || goals.some((s) => bankOf(s) !== bankOf(base));
    const down = v.bridges.flatMap((hp, i) => (hp <= 0 ? [i + 1] : []));
    const free = v.crews[0] > v.jobs.length;
    if (across && down.length > 0 && free && v.goods.metal >= bal.bridge.repairMetal && !v.jobs.some((j) => j.kind === 'repair')) {
      this.want(down.length === v.bridges.length ? 2.4 : 0.5 * taste.build, { t: 'repair', bridge: down[0] });
    }
    if (this.bot.ban.links || !free) return;
    // Fast roads: first for the supply run our mission lives on, then for whatever is far away.
    if (!v.jobs.some((j) => j.kind === 'link')) {
      for (const r of v.routes) {
        const b = city.sites[r.kind === 'haul' ? r.to : r.from].node;
        const a = city.sites[r.kind === 'haul' ? r.from : r.to].node;
        const d = length(city, r) * 1.35;
        if (d < 350 || d > bal.links.express.max || this.bot.roads.includes(b) || trackAlong(v, a, b)) continue;
        const metal = (bal.links.express.metal * d) / 100;
        if (r.kind === 'haul' ? v.goods.metal < metal + 40 : v.goods[r.res] > 200 || d < 700 || v.crews[0] < v.jobs.length + 2 || !this.spare({ money: 0, food: 0, fuel: 0, metal: metal + 80 })) continue;
        this.want(r.kind === 'haul' ? 1.8 : (0.6 + 0.5 * taste.build) * Math.min(1.4, d / 1000), { t: 'link', kind: 'express', a, b });
      }
    }
    // A private way under the river for the longest detour we have.
    if (taste.build > 0.4 && !v.jobs.some((j) => j.kind === 'link')) {
      for (const r of crossing) {
        const d = length(city, r);
        if (d > bal.links.tunnel.max || !this.spare({ money: 0, food: 0, fuel: 0, metal: (bal.links.tunnel.metal * d) / 100 + 60 })) continue;
        const [a, b] = [city.sites[r.from].node, city.sites[r.to].node];
        if (!v.links.some((l) => l.kind === 'tunnel' && l.a === a && l.b === b)) this.want(1.1 * taste.build, { t: 'link', kind: 'tunnel', a, b });
      }
    }
    // Close the street in front of where everybody will come.
    if (m.stage === 2 && taste.build > 0.4 && this.spare({ money: 0, food: 0, fuel: 0, metal: bal.links.block.metal + 60 })) {
      const goal = m.kind === 'lifeline' || m.kind === 'heist' ? m.sites[1] : m.kind === 'data' || m.kind === 'extraction' ? m.sites[3] : m.sites[0];
      const a = city.sites[goal].node;
      const blocks = v.links.filter((l) => l.kind === 'block' && l.a === a).length + v.jobs.filter((j) => j.link === 'block').length;
      const rival = v.sites.findIndex((s) => s.owner >= 0 && s.owner !== v.me && s.facility === 'hq');
      if (blocks < 1 && rival >= 0) this.want(0.9 * taste.build, { t: 'link', kind: 'block', a, b: city.sites[rival].node });
    }
  }

  /** Cut a bridge that a rival in its last stage has to cross. */
  private cutOff(): void {
    const { v, city, taste } = this;
    if (this.bot.ban.links) return;
    for (const { player, site } of v.alarms) {
      if (player === v.me) continue;
      const base = v.sites.findIndex((s) => s.owner === player && s.facility === 'hq');
      const node = city.sites[site].node;
      if (base < 0 || city.bank[city.sites[base].node] === city.bank[node]) continue;
      for (const t of this.mine) {
        if (!t.kinds.includes('breachers') || t.cargo > 0 || !this.idle(t, 60) || t.own.orders[0]?.t === 'cut') continue;
        v.bridges.forEach((hp, i) => {
          if (hp <= 0) return;
          const at = city.nodes[city.bridgeNodes[i][0]];
          const d = distance(t.x, t.y, at.x, at.y);
          const near = distance(at.x, at.y, city.nodes[node].x, city.nodes[node].y);
          this.want((taste.spoil * 1.6) / (1 + d / 900 + near / 1800), { t: 'cut', team: t.id, bridge: i + 1, edge: -1 }, t.id);
        });
      }
    }
  }

  /** Take away the tracks and fast roads rivals have built, above all from whoever is about to win by them. */
  private cutLinks(): void {
    const { v, city, taste } = this;
    if (this.bot.ban.links) return;
    for (const l of v.links) {
      if (l.owner === v.me || (l.kind !== 'track' && l.kind !== 'express' && l.kind !== 'tunnel')) continue;
      const known = v.intel.find((i) => i.player === l.owner)?.kind;
      const lives = l.kind === 'track' ? known === 'lifeline' : known === 'haul' || known === 'relocation';
      const last = v.alarms.some((a) => a.player === l.owner);
      const worth = (l.kind === 'track' ? 1 : 0.4) * (last ? 2 : 1) * (lives ? 1.5 : 1) * taste.spoil;
      for (const t of this.mine) {
        if (!t.kinds.includes('breachers') || t.cargo > 0 || !this.idle(t, last ? 60 : undefined) || t.own.orders[0]?.t === 'cut') continue;
        const d = Math.min(...[l.a, l.b].map((n) => distance(t.x, t.y, city.nodes[n].x, city.nodes[n].y)));
        this.want(worth / (1 + d / 900), { t: 'cut', team: t.id, bridge: 0, edge: l.edge }, t.id);
      }
    }
  }

  // ---- rivals

  /** Where rivals are about to win, or will be: the public alarms, and what we found out ourselves. */
  private hot(): Array<{ player: number; site: number; weight: number }> {
    const { v } = this;
    const list = v.alarms.filter((a) => a.player !== v.me).map((a) => ({ ...a, weight: 1 }));
    if (this.bot.ban.spying || this.bot.ban.blind) return list;
    for (const i of v.intel) {
      if (i.sites.length === 0 || list.some((a) => a.player === i.player)) continue;
      // Their places near the end of the list are the ones they cannot do without.
      const site = i.kind === 'extraction' || i.kind === 'data' ? i.sites[i.sites.length - 1] : i.sites[0];
      list.push({ player: i.player, site, weight: i.level === 3 ? 0.2 + i.progress * 0.8 : 0.35 });
    }
    return list;
  }

  /** Send agents to listen near the Heads of rivals. */
  private spy(): void {
    const { v, city, taste } = this;
    if (this.bot.ban.spying || this.missionNeedsAgents()) return;
    for (const i of v.intel) {
      if (i.level === 3) continue;
      const base = v.sites.findIndex((s) => s.owner === i.player && s.facility === 'hq');
      const seen = v.teams.find((t) => t.owner === i.player && t.kinds.includes('head'));
      const at = seen ?? (base >= 0 ? this.at(base) : null);
      if (!at) continue;
      const post = lookout(city, at.x, at.y);
      for (const t of this.mine) {
        if (!this.agents(t)) continue;
        const o = t.own.orders[0];
        if (o?.t === 'go' && o.node === post) continue;
        // Whoever is listening already stays until it is done.
        if (this.mine.some((x) => this.agents(x) && distance(x.x, x.y, at.x, at.y) < this.bal.intel.agent.range) || !this.idle(t, 90)) continue;
        this.want((0.9 + taste.spoil) / (1 + distance(t.x, t.y, at.x, at.y) / 2500), { t: 'go', team: t.id, node: post, site: -1 }, t.id);
      }
    }
  }

  private contest(): void {
    const { v, bal, taste } = this;
    const army = this.mine.reduce((sum, t) => sum + (this.fighters(t) ? strength(bal, t) : 0), 0);
    const hot = this.hot();
    const bold = Math.min(1.3, army / taste.army) + (this.time > bal.clock.curfew ? 0.4 : 0);
    for (const t of this.mine) {
      if (!this.fighters(t) || t.cargo > 0) continue;
      const mine = strength(bal, t);
      const free = this.idle(t) && !this.gathers(t);
      if (this.idle(t, 45)) {
        // Somebody is about to win: be there.
        for (const { site, weight } of hot) {
          const at = this.at(site);
          const d = distance(t.x, t.y, at.x, at.y);
          if (t.inside !== site) this.go((taste.spoil * 2.2 * weight) / (1 + d / 1600) - this.danger(at.x, at.y, 200) / (mine * 6 + 1), t, site);
        }
      }
      if (free) {
        for (const s of this.city.sites) {
          const known = v.sites[s.id];
          if (known.owner === NEUTRAL || known.owner === v.me) continue;
          const at = this.at(s.id);
          const d = distance(t.x, t.y, at.x, at.y);
          if (!this.takes(t)) continue;
          const worth = known.facility === 'hq' ? taste.hunt * 1.6 : known.facility ? taste.raid * 1.1 : taste.raid;
          const storm = t.kinds.includes('breachers') ? 1.5 : 1;
          this.go((bold * worth * storm) / (1 + d / 900) - this.danger(at.x, at.y, 220) / (mine * 4 + 1), t, s.id);
        }
      }
      for (const f of this.foes) {
        const d = distance(t.x, t.y, f.x, f.y);
        if (d > 600 || this.v.own.find((o) => o.id === t.id)?.orders[0]?.t === 'chase') continue;
        const prize = f.cargo > 0 ? 3 : f.kinds.includes('head') ? 0.6 + taste.hunt : f.kinds.includes('truck') ? 1 : 0.5;
        if (against(bal, t, f) > against(bal, f, t) * 0.9 || f.cargo > 0) this.want((prize * bold) / (1 + d / 400), { t: 'chase', team: t.id, target: f.id }, t.id);
      }
      // Get out of a losing fight.
      const worst = t.health.reduce((a, b) => a + b, 0) / t.health.length;
      if (t.fighting && worst < 45 && this.danger(t.x, t.y, 150) > mine * 1.5) {
        const back = this.hq();
        if (back >= 0) this.go(1.8, t, back);
      }
    }
    // Quiet work: share in what rivals bring in.
    for (const t of this.mine) {
      if (!this.agents(t) || !this.idle(t) || this.missionNeedsAgents()) continue;
      for (const s of this.city.sites) {
        const known = v.sites[s.id];
        if (known.owner === NEUTRAL || known.owner === v.me || known.tapped) continue;
        const d = distance(t.x, t.y, this.at(s.id).x, this.at(s.id).y);
        this.go((known.facility === 'hq' || known.facility === 'depot' ? 1.2 : s.kind in v.goods ? 0.7 : 0) / (1 + d / 1200), t, s.id);
      }
    }
    this.spy();
    this.cutOff();
    this.cutLinks();
  }

  private defend(): void {
    const { v, bal, taste } = this;
    if (this.bot.ban.blind) return;
    for (const s of this.owned) {
      const at = this.at(s.id);
      const threat = this.danger(at.x, at.y, 180);
      const taken = v.sites[s.id].taker >= 0 && v.sites[s.id].taker !== v.me;
      if (threat === 0 && !taken) continue;
      const worth = v.sites[s.id].facility === 'hq' ? 2 : v.mission.sites.includes(s.id) ? 1.8 : v.sites[s.id].facility ? 1.1 : 0.6;
      for (const t of this.mine) {
        if (!this.fighters(t) || t.inside === s.id || t.cargo > 0) continue;
        const d = distance(t.x, t.y, at.x, at.y);
        if (strength(bal, t) > threat * 0.6) this.go((worth * (0.6 + taste.guard)) / (1 + d / 600), t, s.id);
      }
    }
    // Keep a team at home once there is something to lose.
    if (this.time > 240 && taste.guard > 0.9) {
      const back = this.hq();
      if (back >= 0 && this.sent(back) <= this.head()) {
        for (const t of this.mine) if (this.fighters(t) && this.idle(t)) this.go(taste.guard * 0.7, t, back);
      }
    }
  }

  /** What the Head itself counts for. */
  private head(): number {
    const t = this.mine.find(this.hasHead);
    return t ? strength(this.bal, t) : 0;
  }

  /** The Head stays indoors, and leaves when the walls come down. */
  private safeHead(): void {
    const head = this.mine.find(this.hasHead);
    if (!head || this.bot.ban.blind) return;
    const moving = this.v.mission.kind === 'relocation' && this.v.mission.stage === 2;
    const threat = this.danger(head.x, head.y, 160);
    if (threat < 3 || moving) return;
    let best = -1;
    let top = 0;
    for (const s of this.owned) {
      const at = this.at(s.id);
      const d = distance(head.x, head.y, at.x, at.y);
      const safe = 1 / (1 + this.danger(at.x, at.y, 300)) / (1 + d / 1500);
      if (d > 200 && safe > top) {
        top = safe;
        best = s.id;
      }
    }
    if (best >= 0) this.go(3, head, best);
  }
}

const length = (city: City, r: { from: number; to: number }): number =>
  distance(city.sites[r.from].x, city.sites[r.from].y, city.sites[r.to].x, city.sites[r.to].y);
