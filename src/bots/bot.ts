// A player made of rules. It sees what a person in its place would see and gives the same orders,
// a few a minute. The styles differ in what they care about, not in what they are allowed.
import { BALANCE, TEAM_LIMIT, TEAM_SIZE, type Balance } from '../data/balance.ts';
import { distance, isPublic, type City, type SiteDef } from '../sim/city.ts';
import { onFoot } from '../sim/sim.ts';
import { NEUTRAL, type Command, type Contract, type Facility, type Goods, type Resource, type TeamUnit, type UnitKind } from '../sim/types.ts';
import type { OwnTeam, TeamView, View } from '../sim/view.ts';

export type Style = 'courier' | 'raider' | 'builder' | 'economist' | 'trucker' | 'turtle';
export const STYLES: Style[] = ['courier', 'raider', 'builder', 'economist', 'trucker', 'turtle'];

export interface Taste {
  /** Goods sites it wants before it is satisfied. */
  sites: number;
  /** Vans and trucks it wants. */
  fleet: number;
  /** Pull towards rivals' buildings, towards guarding contracts and stopping rivals there, and towards their Head. */
  raid: number;
  guard: number;
  hunt: number;
  /** Fighting strength it keeps at home. */
  home: number;
  build: number;
  /** Command points it wants in use. */
  army: number;
  mix: Partial<Record<TeamUnit, number>>;
  /** Teams of so many soldiers only guard contracts and leave buildings to the others; none by itself. */
  sentry?: number;
  /** Units it wants even at the cost of a contract; the balance tools use this. */
  keen?: UnitKind[];
}

const TASTES: Record<Style, Taste> = {
  courier: { sites: 8, fleet: 16, raid: 0.2, guard: 0.7, hunt: 0, home: 0.3, build: 0.7, army: 4, mix: { rifles: 4, breachers: 1 } },
  raider: { sites: 7, fleet: 9, raid: 1.1, guard: 1.2, hunt: 0.4, home: 0.3, build: 0.2, army: 9, mix: { rifles: 2, breachers: 1, armour: 4 } },
  builder: { sites: 9, fleet: 12, raid: 0.2, guard: 0.8, hunt: 0.1, home: 0.5, build: 1.2, army: 6, mix: { rifles: 3, breachers: 3, armour: 1 } },
  economist: { sites: 13, fleet: 18, raid: 0.2, guard: 0.7, hunt: 0.1, home: 0.6, build: 0.5, army: 6, mix: { rifles: 3, breachers: 2, armour: 3 } },
  trucker: { sites: 10, fleet: 14, raid: 0.3, guard: 1, hunt: 0.1, home: 0.4, build: 0.6, army: 7, mix: { rifles: 4, breachers: 2, armour: 1 } },
  turtle: { sites: 8, fleet: 10, raid: 0, guard: 0.9, hunt: 0, home: 1.1, build: 0.5, army: 9, mix: { rifles: 4, breachers: 3, armour: 1 } },
};

/** What a bot may not do; the restricted-play tests use this. */
export interface Ban {
  units?: UnitKind[];
  links?: boolean;
  vans?: boolean;
  /** Ignores rivals it sees. */
  blind?: boolean;
  /** Never builds a depot. */
  forward?: boolean;
  /** Never sends soldiers to a contract. */
  guards?: boolean;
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
  /** The strongest rival it has met at each contract, by site: how strong and when. */
  threat: Record<number, [strength: number, tick: number]>;
  /** What each rival team it has met consists of. */
  met: Record<number, UnitKind[]>;
  /** When it gave which order: what the game refuses must not be asked for again and again. */
  asked: Record<string, number>;
  /** Roads it has asked for, by the site they lead to. */
  roads: number[];
  /** Careful play on behalf of a person who is away. */
  caretaker: boolean;
  /** What this one does differently from others of its style; the balance tools use this. */
  own: Partial<Taste>;
}

export const createBot = (style: Style, pace: number, ban: Ban = {}, caretaker = false, own: Partial<Taste> = {}): Bot => ({
  style, pace, ban, next: 10, told: {}, due: {}, threat: {}, met: {}, asked: {}, roads: [], caretaker, own,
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
  if (view.tick < bot.next || view.over) return null;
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

/** How much stronger than rivals a team must be to beat them behind their walls. */
const FORCE = 1.4;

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
  /** Contracts that can still be won, the most valuable first. */
  private readonly open: Contract[];
  /** Enough goods coming in to think of contracts. */
  private readonly fed: boolean;
  /** The team that waits at home until it is strong enough for what holds a contract. */
  private host = -1;
  /** Goods put aside for contracts. */
  private reserve: Goods = { money: 0, food: 0, fuel: 0, metal: 0 };

  constructor(bot: Bot, view: View, city: City, bal: Balance) {
    this.bot = bot;
    this.v = view;
    this.city = city;
    this.bal = bal;
    this.taste = { ...TASTES[bot.style], ...bot.own };
    this.mine = view.teams.flatMap((t) => {
      const own = view.own.find((o) => o.id === t.id);
      return own ? [{ ...t, own }] : [];
    });
    this.foes = view.teams.filter((t) => t.owner !== view.me && t.owner !== NEUTRAL);
    this.owned = city.sites.filter((s) => view.sites[s.id].owner === view.me);
    const hq = this.owned.find((s) => view.sites[s.id].facility === 'hq') ?? this.owned.find((s) => view.sites[s.id].facility) ?? this.owned[0];
    this.home = hq ? city.nodes[hq.node] : (this.mine[0] ?? { x: 0, y: 0 });
    this.time = view.tick / 10;
    this.fed = view.routes.filter((r) => r.kind === 'gather').length >= 4;
    this.open = view.contracts.filter((c) => c.closed < 0 && !this.lost(c)).sort((a, b) => b.worth - a.worth);
    if (bot.ban.blind) return;
    for (const t of this.foes) bot.met[t.id] = t.kinds;
    for (const c of this.open) {
      const at = this.at(c.site);
      const here = this.danger(at.x, at.y, 200);
      if (here > 0 || view.sites[c.site].seen) bot.threat[c.site] = [here, view.tick];
    }
  }

  think(): Option[] {
    this.save();
    this.muster();
    this.economy();
    this.produce();
    this.convert();
    this.supply();
    this.works();
    this.hold();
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
    if (!t.kinds.every((k) => onFoot(k))) return streets;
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
      if (o?.t !== 'go' || t.ride > 0 || t.fighting || !t.kinds.every((k) => onFoot(k)) || taken > 0) continue;
      const seconds = this.walk(t, this.city.nodes[o.node]);
      if (seconds > 80 && v.vans[0] > 3) this.want(seconds / 60, { t: 'lift', team: t.id });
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

  /** Somebody else is so close to it that our goods are better used elsewhere. */
  private lost(c: Contract): boolean {
    const mine = c.need - c.have[this.v.me];
    const most = Math.max(...c.have.filter((_, p) => p !== this.v.me));
    if (c.closes > 0) {
      // Half the fleet, one load every minute and a half.
      const left = Math.max(0, (c.closes - this.v.tick) / 10 - 30);
      const reach = c.have[this.v.me] + Math.max(1, this.v.vans[0] / 2) * this.bal.economy.load.van * (left / 90);
      if (this.v.tick >= c.opens && reach < most) return true;
    }
    return mine > 100 && c.need - most < mine * 0.35;
  }

  private save(): void {
    for (const c of this.open) this.reserve[c.res] = Math.max(this.reserve[c.res], Math.min(150, c.need - c.have[this.v.me]));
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
      if (this.guarding(t)) return false;
      return s.owner === this.v.me || this.v.tick > (this.bot.due[t.id] ?? 0) + 150;
    }
    return this.v.tick > (this.bot.due[t.id] ?? 0) || (this.v.tick - (this.bot.told[t.id] ?? -1e6)) / 10 > patience;
  }

  /** Stands at a contract that is still worth it. */
  private guarding = (t: TeamView): boolean => this.fighters(t) && this.open.some((c) => c.site === t.inside);
  private hasHead = (t: TeamView): boolean => t.kinds.includes('head');
  /** Whether it can take a building: armour cannot. */
  private takes = (t: TeamView): boolean => !this.hasHead(t) && t.kinds.some((k) => k !== 'armour') && !(this.fed && t.kinds.length >= (this.taste.sentry ?? 99));
  private fighters = (t: TeamView): boolean => !this.hasHead(t) && t.kinds.some((k) => this.bal.units[k].dps >= 8);

  /** Soldiers fresh from the barracks wait there for each other: one at a time they only get killed. */
  private gathers = (t: TeamView): boolean =>
    t.inside >= 0 && this.v.sites[t.inside].owner === this.v.me && this.v.sites[t.inside].facility === 'barracks' &&
    this.fighters(t) && t.kinds.length < SQUAD && this.v.command[0] < this.v.command[1] && this.power() > 0;

  private danger(x: number, y: number, within: number): number {
    if (this.bot.ban.blind) return 0;
    let sum = 0;
    for (const f of this.foes) if (distance(f.x, f.y, x, y) < within) sum += strength(this.bal, f);
    return sum;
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
      if (t.id === this.host || this.gathers(t) || !this.takes(t) || !this.idle(t)) continue;
      for (const s of city.sites) {
        const known = v.sites[s.id];
        if (known.owner !== NEUTRAL || !goods.includes(s.kind as Resource)) continue;
        const at = this.at(s.id);
        const fromHome = distance(at.x, at.y, this.home.x, this.home.y);
        if (fromHome > 1700 || this.mine.some((o) => o !== t && o.own.orders[0]?.t === 'go' && (o.own.orders[0] as { site: number }).site === s.id)) continue;
        const way = distance(t.x, t.y, at.x, at.y);
        const short = 1 + 1.2 / (1 + count(s.kind as Resource)) + (v.goods[s.kind as Resource] < 100 ? 0.8 : 0) + (this.open.some((c) => c.res === s.kind) && v.goods[s.kind as Resource] < 200 ? 1.2 : 0);
        this.go((short * 1.5 * (1.2 - Math.min(1, enough) * 0.75)) / (1 + way / 500 + fromHome / 900) - this.danger(at.x, at.y, 250) * 0.1, t, s.id);
      }
    }
    // A goods site without a route is wasted; the game makes one when it is taken, a lost depot may drop it.
    const depots = this.owned.filter((s) => v.sites[s.id].facility === 'hq' || v.sites[s.id].facility === 'depot');
    for (const s of this.owned) {
      if (!goods.includes(s.kind as Resource) || v.sites[s.id].facility || v.routes.some((r) => r.kind === 'gather' && r.from === s.id) || depots.length === 0) continue;
      const to = [...depots].sort((a, b) => distance(a.x, a.y, s.x, s.y) - distance(b.x, b.y, s.x, s.y))[0];
      this.want(1.6, { t: 'route', from: s.id, to: to.id });
    }
    const routes = v.routes.length;
    const fleet = Math.min(v.vans[1], routes * 1.5 + 1, this.taste.fleet);
    if (v.vans[0] < fleet) {
      this.make('van', 1.7 - v.vans[0] * 0.06, bal.units.van.cost, v.vans[0] < 9);
      const trucks = v.workers.filter((w) => w.owner === v.me && w.kind === 'truck').length;
      if (this.open.length > 0 && trucks < 3) this.make('truck', 1.9 - trucks * 0.3, bal.units.truck.cost);
    }
    if (v.crews[0] < 1 + (this.taste.build > 0.4 ? 1 : 0)) this.make('crew', 1.2, bal.units.crew.cost);
    if (v.vans[0] >= v.vans[1] - 1 && v.vans[1] < this.taste.fleet && !this.bot.ban.forward) this.toFacility('depot', 1.3);
  }

  /** The team at a site that a new soldier would join, if any. */
  private room = (site: number): boolean => this.mine.some((t) => t.inside === site && t.kinds.length < TEAM_SIZE && !this.hasHead(t));

  private make(unit: UnitKind, score: number, cost: Goods, vital = false): void {
    const keen = this.taste.keen?.includes(unit) ?? false;
    if (this.bot.ban.units?.includes(unit) || !(vital || keen ? has(this.v.goods, cost) : this.spare(cost))) return;
    const pool = unit === 'van' || unit === 'crew' || unit === 'truck';
    const free = this.mine.length < TEAM_LIMIT;
    let best = -1;
    let least = Infinity;
    for (const s of this.owned) {
      const { facility, queue } = this.v.sites[s.id];
      if (!facility || !this.bal.makes[facility].includes(unit) || queue.length >= 2 || (!pool && !free && !this.room(s.id))) continue;
      const wait = queue.reduce((n, q) => n + q.left, 0);
      if (wait < least) {
        least = wait;
        best = s.id;
      }
    }
    if (best >= 0) this.want((score + (keen ? 0.8 : 0)) / (1 + least / 40), { t: 'make', site: best, unit });
  }

  // ---- army

  /** Our usual mix, turned towards what beats the rivals we have met. */
  private mix(): Array<[TeamUnit, number]> {
    const met = Object.values(this.bot.met).flat();
    const mix = Object.entries(this.taste.mix) as Array<[TeamUnit, number]>;
    // Whoever holds a contract sits behind walls.
    const walls = this.power() > 0;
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
    const rich = Math.min(v.goods.money, v.goods.food + 60) / 260;
    for (const [unit, share] of mix) {
      if (used + bal.units[unit].command > limit) continue;
      const lack = share / total - (have[unit] ?? 0) / Math.max(4, used);
      this.make(unit, 0.75 + lack + Math.min(0.8, rich * 0.3) + (used < 4 ? 0.4 : 0) - (used >= this.taste.army ? 0.8 : 0), bal.units[unit].cost);
    }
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
          this.want((weak || stuck ? 2.4 : 1.1) / (1 + distance(a.x, a.y, b.x, b.y) / 700), { t: 'merge', team: b.id, into: a.id }, b.id);
        }
      }
    }
  }

  /** The strength of the team it takes to clear a contract of rivals. */
  private power(): number {
    return FORCE * Math.max(0, ...this.open.map((c) => this.threat(c)));
  }

  /** What rivals had there when we last saw it; after a few minutes nobody knows. */
  private threat(c: Contract): number {
    const [strong, tick] = this.bot.threat[c.site] ?? [0, 0];
    return this.v.tick - tick < 900 ? strong : 0;
  }

  /** Rivals wait there, and we have nobody to send against them. */
  private closed(c: Contract): boolean {
    const threat = this.threat(c);
    return threat > 1.5 && this.sent(c.site) < threat * 0.7;
  }

  // ---- buildings

  private convert(): void {
    const { v } = this;
    const have = (f: Facility) => this.owned.filter((s) => v.sites[s.id].facility === f).length + v.jobs.filter((j) => j.facility === f).length;
    if (this.time < 45) return;
    // A depot around the corner from a contract makes every run to it short.
    if (!this.bot.ban.forward && have('depot') < 2) {
      for (const c of this.open) {
        const at = this.at(c.site);
        const gap = Math.min(...this.owned.filter((s) => v.sites[s.id].facility === 'hq' || v.sites[s.id].facility === 'depot').map((s) => distance(s.x, s.y, at.x, at.y)));
        const left = (c.need - c.have[v.me]) / c.need;
        if (gap > 500 && left > 0.4) this.toFacility('depot', 1.1 + 0.3 * c.worth, false, at);
      }
    }
    const { mix } = this.taste;
    if (have('barracks') === 0) this.toFacility('barracks', 1.5);
    if (have('garage') === 0 && this.time > 240 && (mix.armour ?? 0) > 0) this.toFacility('garage', (mix.armour ?? 0) >= 2 ? 1.3 : 0.7);
    if (have('garage') === 0 && this.taste.keen?.includes('armour')) this.toFacility('garage', 1.9, true);
    if (have('barracks') === 1 && v.goods.money > 500) this.toFacility('barracks', 0.8);
    if (have('workshop') === 0 && this.taste.build > 1) this.toFacility('workshop', 0.9);
  }

  /** Turn one of our buildings into something: the cheapest that is not needed for goods. */
  private toFacility(facility: Exclude<Facility, 'hq'>, score: number, vital = false, near: { x: number; y: number } | null = null): void {
    const { v, bal } = this;
    const { cost, cheapIn } = bal.convert[facility];
    if (v.jobs.some((j) => j.facility === facility) || v.crews[0] === 0) return;
    let best = -1;
    let top = -Infinity;
    for (const s of this.owned) {
      const known = v.sites[s.id];
      if (known.facility || v.jobs.some((j) => j.site === s.id) ) continue;
      if (near && distance(s.x, s.y, near.x, near.y) > 450) continue;
      const cheap = cheapIn.includes(s.kind);
      const goods = s.kind in v.goods;
      const value = (cheap ? 1.2 : 0) - (goods ? 1 : 0) - (near ? distance(s.x, s.y, near.x, near.y) / 900 : distance(s.x, s.y, this.home.x, this.home.y) / 1500);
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
        if (v.sites[s.id].owner !== NEUTRAL || (!cheapIn.includes(s.kind) && s.kind in v.goods) || isPublic(s.kind)) continue;
        if (near && distance(s.x, s.y, near.x, near.y) > 450) continue;
        const at = this.at(s.id);
        const d = distance(t.x, t.y, at.x, at.y) + (near ? 0 : distance(this.home.x, this.home.y, at.x, at.y));
        this.go((score * (cheapIn.includes(s.kind) ? 1.1 : 0.85)) / (1 + d / 1200), t, s.id);
      }
    }
  }

  // ---- contracts

  /** Which contracts to bring goods to. */
  private supply(): void {
    const { v } = this;
    for (const c of v.contracts) {
      const on = v.routes.some((r) => r.kind === 'haul' && r.to === c.site);
      if (c.closed >= 0) continue;
      if (this.lost(c)) {
        if (on) this.want(2, { t: 'supply', site: c.site, on: false });
        continue;
      }
      // With one kind of goods for two contracts, the better one goes first.
      const better = this.open.some((o) => o !== c && o.res === c.res && o.worth > c.worth && v.tick >= o.opens && c.have[v.me] < c.need * 0.5);
      const shut = this.closed(c);
      if (on && (better || (shut && this.open.length > 1))) this.want(1.5, { t: 'supply', site: c.site, on: false });
      if (!on && !better && !shut && v.tick >= c.opens - 100) this.want(3 + c.worth, { t: 'supply', site: c.site, on: true });
    }
  }

  /** Soldiers at contracts: they protect our own vans there and stop those of others. */
  private hold(): void {
    const { v, bal, taste } = this;
    if (this.bot.ban.blind || this.bot.ban.guards) return;
    for (const c of this.open) {
      if (v.tick < c.opens - 300) continue;
      const at = this.at(c.site);
      const threat = this.threat(c);
      const there = this.sent(c.site);
      // It matters most when somebody is close to getting it.
      const far = Math.max(Math.max(...c.have) / c.need, c.closes > 0 ? (v.tick - c.opens) / (c.closes - c.opens) : 0);
      // First something to live on, unless somebody is there already.
      const fed = Math.min(1, v.routes.filter((r) => r.kind === 'gather').length / 5);
      const pull = taste.guard * (0.8 + 0.35 * c.worth + 0.8 * far) * (threat > 0 ? 1 : fed) * (there > 0 || threat > 0 ? 1 : 0.7);
      for (const t of this.mine) {
        if (!this.fighters(t) || t.inside === c.site || this.gathers(t) || t.id === this.host) continue;
        const now = this.open.find((o) => o.site === t.inside);
        if (now ? now.worth >= c.worth || threat > 0 : !this.idle(t, 60)) continue;
        if (there > Math.max(1.5, threat * FORCE) || siege(bal, t) + there < threat * FORCE) continue;
        this.go(pull / (1 + this.walk(t, at) / 150), t, c.site);
      }
    }
  }

  private hq(): number {
    return this.owned.find((s) => this.v.sites[s.id].facility === 'hq')?.id ?? this.owned.find((s) => this.v.sites[s.id].facility === 'depot')?.id ?? -1;
  }

  // ---- bridges, tunnels and blocks

  private works(): void {
    const { v, city, bal, taste } = this;
    const bankOf = (site: number) => city.bank[city.sites[site].node];
    const base = this.hq();
    if (base < 0) return;
    const goals = this.open.map((c) => c.site);
    const crossing = v.routes.filter((r) => bankOf(r.from) !== bankOf(r.to));
    const across = crossing.length > 0 || goals.some((s) => bankOf(s) !== bankOf(base));
    const down = v.bridges.flatMap((hp, i) => (hp <= 0 ? [i + 1] : []));
    const free = v.crews[0] > v.jobs.length;
    if (across && down.length > 0 && free && v.goods.metal >= bal.bridge.repairMetal && !v.jobs.some((j) => j.kind === 'repair')) {
      this.want(down.length === v.bridges.length ? 2.4 : 0.5 * taste.build, { t: 'repair', bridge: down[0] });
    }
    if (this.bot.ban.links || !free) return;
    // Fast roads: first for the runs to contracts, then for whatever is far away.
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
  }

  /** Cut a bridge that a rival has to cross to a contract, and we do not. */
  private cutOff(): void {
    const { v, city, taste } = this;
    const base = this.hq();
    if (this.bot.ban.links || base < 0) return;
    const bankOf = (site: number) => city.bank[city.sites[site].node];
    // Not while we need the bridges ourselves.
    if (this.open.some((c) => bankOf(c.site) !== bankOf(base)) || v.routes.some((r) => bankOf(r.from) !== bankOf(r.to))) return;
    for (const c of this.open) {
      const far = v.sites.some((s, i) => s.facility === 'hq' && s.owner !== v.me && bankOf(i) !== bankOf(c.site));
      if (!far || c.worth < 2) continue;
      const node = city.sites[c.site].node;
      for (const t of this.mine) {
        if (!t.kinds.includes('breachers') || !this.idle(t, 60) || t.own.orders[0]?.t === 'cut') continue;
        v.bridges.forEach((hp, i) => {
          if (hp <= 0) return;
          const at = city.nodes[city.bridgeNodes[i][0]];
          const d = distance(t.x, t.y, at.x, at.y);
          const near = distance(at.x, at.y, city.nodes[node].x, city.nodes[node].y);
          this.want((taste.guard * 1.4) / (1 + d / 900 + near / 1800), { t: 'cut', team: t.id, bridge: i + 1, edge: -1 }, t.id);
        });
      }
    }
  }

  /** Take away the tracks and fast roads rivals have built, above all from whoever is about to get a contract. */
  private cutLinks(): void {
    const { v, city, taste } = this;
    if (this.bot.ban.links) return;
    for (const l of v.links) {
      if (l.owner === v.me || (l.kind !== 'track' && l.kind !== 'express' && l.kind !== 'tunnel')) continue;
      const last = this.open.some((c) => c.have[l.owner] > c.need / 2);
      const worth = (l.kind === 'track' ? 1 : 0.4) * (last ? 2 : 1) * taste.guard;
      for (const t of this.mine) {
        if (!t.kinds.includes('breachers') || !this.idle(t, last ? 60 : undefined) || t.own.orders[0]?.t === 'cut') continue;
        const d = Math.min(...[l.a, l.b].map((n) => distance(t.x, t.y, city.nodes[n].x, city.nodes[n].y)));
        this.want(worth / (1 + d / 900), { t: 'cut', team: t.id, bridge: 0, edge: l.edge }, t.id);
      }
    }
  }

  // ---- rivals

  private contest(): void {
    const { v, bal, taste } = this;
    const army = this.mine.reduce((sum, t) => sum + (this.fighters(t) ? strength(bal, t) : 0), 0);
    const bold = Math.min(1.3, army / taste.army);
    for (const t of this.mine) {
      if (!this.fighters(t)) continue;
      const mine = strength(bal, t);
      const free = this.idle(t) && !this.gathers(t);
      if (free) {
        for (const s of this.city.sites) {
          const known = v.sites[s.id];
          if (known.owner === NEUTRAL || known.owner === v.me || known.facility === 'hq') continue;
          const at = this.at(s.id);
          const d = distance(t.x, t.y, at.x, at.y);
          if (!this.takes(t)) continue;
          const worth = known.facility ? taste.raid * 1.3 : taste.raid;
          const storm = t.kinds.includes('breachers') ? 1.5 : 1;
          this.go((bold * worth * storm) / (1 + d / 900) - this.danger(at.x, at.y, 220) / (mine * 4 + 1), t, s.id);
        }
      }
      for (const f of this.foes) {
        const d = distance(t.x, t.y, f.x, f.y);
        if (d > 600 || this.v.own.find((o) => o.id === t.id)?.orders[0]?.t === 'chase') continue;
        const prize = f.kinds.includes('head') ? 0.6 + taste.hunt : 0.5;
        if (!this.guarding(t) && against(bal, t, f) > against(bal, f, t) * 0.9) this.want((prize * bold) / (1 + d / 400), { t: 'chase', team: t.id, target: f.id }, t.id);
      }
      // Get out of a losing fight.
      const worst = t.health.reduce((a, b) => a + b, 0) / t.health.length;
      if (t.fighting && worst < 45 && this.danger(t.x, t.y, 150) > mine * 1.5) {
        const back = this.hq();
        if (back >= 0) this.go(1.8, t, back);
      }
    }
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
      const worth = v.sites[s.id].facility === 'hq' ? 2 : v.sites[s.id].facility ? 1.1 : 0.6;
      for (const t of this.mine) {
        if (!this.fighters(t) || t.inside === s.id) continue;
        const d = distance(t.x, t.y, at.x, at.y);
        if (strength(bal, t) > threat * 0.6) this.go((worth * (0.6 + taste.home)) / (1 + d / 600), t, s.id);
      }
    }
    // Keep a team at home once there is something to lose.
    if (this.time > 240 && taste.home > 0.9) {
      const back = this.hq();
      if (back >= 0 && this.sent(back) <= this.head()) {
        for (const t of this.mine) if (this.fighters(t) && this.idle(t)) this.go(taste.home * 0.7, t, back);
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
    const threat = this.danger(head.x, head.y, 160);
    if (threat < 3) return;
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
