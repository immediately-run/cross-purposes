// What players can ask for. Everything a player, a bot or another phone sends comes through `apply`,
// which trusts nothing.
import { TEAM_LIMIT } from '../data/balance.ts';
import { distance } from './city.ts';
import { findWay } from './network.ts';
import { haulFor } from './missions.ts';
import { alive, canPay, commandLimit, commandUsed, edgeOf, onFoot, pay, scaled, teamById, tell, underground, type Sim } from './sim.ts';
import { canPickUp, fits, isResource, newTeam } from './make.ts';
import type { Command, Facility, Goods, Job, Link, LinkKind, Order, Refusal, Resource, Team, Worker } from './types.ts';

const ORDER_LIMIT = 4;

const whole = (n: unknown, below: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < below;

/** Carry out a command, or tell the player why not. */
export function command(sim: Sim, player: number, c: Command): void {
  apply(sim, player, c);
}

export function apply(sim: Sim, player: number, c: Command): void {
  const { world, city } = sim;
  if (world.over || !alive(world, player) || typeof c !== 'object' || c === null) return;
  const refuse = (why: Refusal) => tell(sim, { to: player, t: 'refused', why });

  if ('team' in c) {
    const team = teamById(world, c.team);
    if (!team || team.owner !== player) return;
    orderTeam(sim, team, c, refuse);
    return;
  }

  switch (c.t) {
    case 'drive': {
      const w = world.workers.find((o) => o.id === c.worker && o.owner === player);
      const site = whole(c.site, city.sites.length) ? c.site : -1;
      const node = site >= 0 ? city.sites[site].node : c.node;
      if (!w || !whole(node, city.nodes.length)) return;
      if (w.lift >= 0) {
        apply(sim, player, { t: 'go', team: w.lift, node, site });
        return;
      }
      release(sim, w);
      w.path = [];
      const s = site >= 0 ? world.sites[site] : null;
      if (w.kind === 'van' && s?.owner === player && !s.facility && isResource(city.sites[site].kind)) {
        w.only = site;
        if (!world.routes.some((r) => r.owner === player && r.from === site)) {
          const depot = nearestDepot(sim, player, site);
          if (depot >= 0) apply(sim, player, { t: 'route', from: site, to: depot });
        }
      } else w.post = node;
      return;
    }
    case 'auto': {
      const w = world.workers.find((o) => o.id === c.worker && o.owner === player);
      if (w) release(sim, w);
      return;
    }
    case 'make': {
      if (!whole(c.site, city.sites.length)) return;
      const s = world.sites[c.site];
      if (s.owner !== player || !s.facility || !sim.bal.makes[s.facility].includes(c.unit)) return;
      const why = whyNotMake(sim, player, c.unit);
      if (s.queue.length >= 5) return refuse('busy');
      if (why) return refuse(why);
      pay(world.players[player].goods, sim.bal.units[c.unit].cost);
      s.queue.push({ unit: c.unit, left: sim.bal.units[c.unit].time });
      return;
    }
    case 'unmake': {
      if (!whole(c.site, city.sites.length)) return;
      const s = world.sites[c.site];
      if (s.owner !== player || s.queue.length === 0) return;
      pay(world.players[player].goods, sim.bal.units[s.queue.pop()!.unit].cost, 1);
      return;
    }
    case 'convert': {
      if (!whole(c.site, city.sites.length) || !(c.facility in sim.bal.convert)) return;
      const s = world.sites[c.site];
      if (s.owner !== player || s.facility === 'hq' || s.facility === c.facility) return refuse('place');
      if (world.jobs.some((j) => j.kind === 'convert' && j.site === c.site)) return refuse('busy');
      const { cost, time } = convertPrice(sim, c.site, c.facility);
      if (!canPay(world.players[player].goods, cost)) return refuse('cost');
      pay(world.players[player].goods, cost);
      addJob(sim, player, { kind: 'convert', node: city.sites[c.site].node, site: c.site, facility: c.facility, total: time });
      return;
    }
    case 'link': {
      const plan = planLink(sim, player, c.kind, c.a, c.b);
      if (typeof plan === 'string') return refuse(plan);
      const cost = metal(plan.metal);
      if (!canPay(world.players[player].goods, cost)) return refuse('cost');
      pay(world.players[player].goods, cost);
      addJob(sim, player, { kind: 'link', node: c.a, link: plan.link, total: plan.seconds });
      return;
    }
    case 'repair': {
      if (!whole(c.bridge - 1, world.bridges.length) || world.bridges[c.bridge - 1] >= sim.bal.bridge.hp) return;
      if (world.jobs.some((j) => j.kind === 'repair' && j.bridge === c.bridge && j.owner === player)) return refuse('busy');
      const cost = metal(sim.bal.bridge.repairMetal);
      if (!canPay(world.players[player].goods, cost)) return refuse('cost');
      pay(world.players[player].goods, cost);
      // From the end that is easier to reach.
      const crew = world.workers.find((w) => w.owner === player && w.kind === 'crew');
      const from = crew ?? city.nodes[0];
      const ends = [...city.bridgeNodes[c.bridge - 1]].sort(
        (a, b) => distance(city.nodes[a].x, city.nodes[a].y, from.x, from.y) - distance(city.nodes[b].x, city.nodes[b].y, from.x, from.y),
      );
      addJob(sim, player, { kind: 'repair', node: ends[0], bridge: c.bridge, total: sim.bal.bridge.repairSeconds });
      return;
    }
    case 'dropJob': {
      const job = world.jobs.find((j) => j.id === c.job && j.owner === player);
      if (!job) return;
      world.jobs = world.jobs.filter((j) => j !== job);
      pay(world.players[player].goods, jobPrice(sim, job), 1);
      return;
    }
    case 'route': {
      if (!whole(c.from, city.sites.length) || !whole(c.to, city.sites.length) || c.from === c.to) return;
      const [from, to] = [world.sites[c.from], world.sites[c.to]];
      const { mission } = world.players[player];
      if (from.owner !== player || to.owner !== player) return refuse('place');
      const { kind } = city.sites[c.from];
      const depot = to.facility === 'hq' || to.facility === 'depot';
      const forMission = haulFor({ ...mission, stage: mission.kind === 'lifeline' ? 2 : 1 }, c.from, c.to);
      const gather = !forMission && depot && isResource(kind) && !from.facility;
      if (!forMission && !gather) return refuse('place');
      const same = world.routes.find((r) => r.owner === player && r.from === c.from);
      if (same && same.to === c.to) return;
      if (same) world.routes = world.routes.filter((r) => r !== same);
      world.routes.push({
        id: world.nextId++, owner: player, from: c.from, to: c.to,
        kind: forMission ? 'haul' : 'gather', res: forMission ? mission.res : (kind as Resource),
      });
      return;
    }
    case 'dropRoute':
      world.routes = world.routes.filter((r) => r.id !== c.route || r.owner !== player);
      return;
    case 'ping':
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return;
      world.players.forEach((_, to) => tell(sim, { to, t: 'ping', player, x: Math.round(c.x), y: Math.round(c.y) }));
  }
}

function orderTeam(sim: Sim, team: Team, c: Extract<Command, { team: number }>, refuse: (why: Refusal) => void): void {
  const { world, city } = sim;
  const give = (order: Order, queue?: boolean) => {
    if (queue && team.orders.length > 0) {
      if (team.orders.length < ORDER_LIMIT) team.orders.push(order);
      return;
    }
    // The destination can arrive before a guest has seen the pickup acknowledged.
    // A second tap changes the destination; Stop cancels the pickup itself.
    const first = team.orders[0];
    if (first?.t === 'join' && first.pickup && order.t !== 'join') {
      team.orders = [first, order];
      return;
    }
    team.orders = [order];
    team.path = [];
    team.work = 0;
  };
  switch (c.t) {
    case 'go': {
      const site = whole(c.site, city.sites.length) ? c.site : -1;
      const node = site >= 0 ? city.sites[site].node : c.node;
      if (whole(node, city.nodes.length)) give({ t: 'go', node, site }, c.queue);
      return;
    }
    case 'chase':
      if (sim.sight[team.owner].teams.has(c.target) && teamById(world, c.target)?.owner !== team.owner) give({ t: 'chase', team: c.target }, c.queue);
      return;
    case 'cut': {
      if (!team.members.some((m) => m.kind === 'breachers')) return refuse('place');
      let ends: number[];
      if (whole(c.bridge - 1, world.bridges.length)) ends = city.bridgeNodes[c.bridge - 1];
      else {
        const link = world.links[c.edge - city.edges.length];
        if (!link || link.hp <= 0 || !link.known.includes(team.owner)) return;
        ends = [link.a, link.b];
      }
      const node = [...ends].sort((a, b) => far(sim, team, a) - far(sim, team, b))[0];
      give({ t: 'cut', bridge: c.bridge, edge: c.edge, node }, c.queue);
      return;
    }
    case 'stop':
      team.orders = [];
      team.path = [];
      dismount(sim, team);
      return;
    case 'walk':
      dismount(sim, team);
      return;
    case 'lift': {
      if (team.van >= 0) return;
      if (underground(sim, team) || !team.members.every((m) => onFoot(m.kind))) return refuse('place');
      // The nearest one that is not on its way with goods.
      const value = (w: Worker) => distance(w.x, w.y, team.x, team.y) + (w.load > 0 ? 700 : 0) + (w.post >= 0 ? -300 : 0);
      const free = world.workers.filter((w) => w.owner === team.owner && w.kind === 'van' && w.lift < 0);
      const van = c.van === undefined ? free.sort((a, b) => value(a) - value(b))[0] : free.find((w) => w.id === c.van);
      if (!van) return refuse('vans');
      // Standing orders to work inside the current building aren't a destination for the ride.
      const [first] = team.orders;
      if (first?.t === 'go' && team.edge < 0 && first.node === team.node) team.orders.shift();
      release(sim, van);
      van.path = [];
      van.lift = team.id;
      team.van = van.id;
      return;
    }
    case 'stance':
      if (c.stance === 'quiet' || c.stance === 'engage') team.stance = c.stance;
      return;
    case 'pickup': {
      const party = teamById(world, c.passenger);
      if (!party || party.owner !== team.owner) return;
      if (underground(sim, party) || !canPickUp(team, party)) return refuse('pickup');
      if (world.teams.some((t) => t.orders.some((o) => o.t === 'join' && o.pickup && o.team === party.id))) return refuse('busy');
      party.orders = [];
      party.path = [];
      give({ t: 'join', team: party.id, pickup: true });
      return;
    }
    case 'merge': {
      const into = teamById(world, c.into);
      if (!into || into === team || into.owner !== team.owner) return;
      if (!fits(team, into) || into.van >= 0 || team.van >= 0) return refuse('teams');
      give({ t: 'join', team: into.id });
      return;
    }
    case 'split': {
      if (!Array.isArray(c.members)) return;
      const picked = team.members.filter((_, i) => c.members.includes(i));
      if (picked.length === 0 || picked.length === team.members.length) return;
      if (world.teams.filter((t) => t.owner === team.owner).length >= TEAM_LIMIT) return refuse('teams');
      const rest = newTeam(sim, team.owner, team.node, picked);
      Object.assign(rest, { x: team.x, y: team.y, edge: team.edge, along: team.along, inside: team.inside, led: team.led, fought: team.fought });
      team.members = team.members.filter((m) => !picked.includes(m));
      if ((team.cargo?.kind === 'object' && !team.members.some((m) => m.kind === 'truck')) ||
          (team.cargo?.kind === 'person' && !team.members.some((m) => onFoot(m.kind)))) {
        rest.cargo = team.cargo;
        team.cargo = null;
      }
    }
  }
}

/** Out of the van, or no longer waiting for it; the van goes back to its work. */
export function dismount(sim: Sim, team: Team): void {
  const van = sim.world.workers.find((w) => w.id === team.van);
  if (van) {
    van.lift = -1;
    van.path = [];
    if (team.aboard) Object.assign(van, { x: team.x, y: team.y, node: team.node, edge: team.edge, along: team.along, path: [] });
  }
  if (team.aboard) team.path = [];
  team.van = -1;
  team.aboard = false;
}

/** Take a worker off whatever it is doing. */
function release(sim: Sim, w: Worker): void {
  const team = teamById(sim.world, w.lift);
  if (team) dismount(sim, team);
  for (const j of sim.world.jobs) if (j.crew === w.id) j.crew = -1;
  Object.assign(w, { lift: -1, post: -1, only: -1, task: -1, state: 'idle', timer: 0 });
}

export function nearestDepot(sim: Sim, player: number, site: number): number {
  const { world, city } = sim;
  let best = -1;
  let least = Infinity;
  world.sites.forEach((s, i) => {
    if (s.owner !== player || (s.facility !== 'hq' && s.facility !== 'depot')) return;
    const way = findWay(sim, city.sites[site].node, city.sites[i].node, player, 'van', sim.bal.units.van.speed);
    if (way && way.seconds < least) {
      least = way.seconds;
      best = i;
    }
  });
  return best;
}

const far = (sim: Sim, team: Team, node: number): number =>
  distance(team.x, team.y, sim.city.nodes[node].x, sim.city.nodes[node].y);

export function whyNotMake(sim: Sim, player: number, unit: keyof Sim['bal']['units']): Refusal | null {
  const { world, bal } = sim;
  if (!canPay(world.players[player].goods, bal.units[unit].cost)) return 'cost';
  const queued = (kind: string) => world.sites.reduce((n, s) => n + (s.owner === player ? s.queue.filter((q) => q.unit === kind).length : 0), 0);
  const have = (kind: string) => world.workers.filter((w) => w.owner === player && w.kind === kind).length + queued(kind);
  if (unit === 'van') return have('van') >= vanLimit(sim, player) ? 'depots' : null;
  if (unit === 'crew') return have('crew') >= bal.economy.crews ? 'crew' : null;
  // Who has lost a lieutenant may be over the limit, and must be able to train the next one.
  if (bal.units[unit].command > 0 && commandUsed(sim, player) + bal.units[unit].command > commandLimit(sim, player)) return 'command';
  return null;
}

export const vanLimit = (sim: Sim, player: number): number =>
  sim.bal.economy.vansPerDepot * sim.world.sites.filter((s) => s.owner === player && (s.facility === 'depot' || s.facility === 'hq')).length;

export function convertPrice(sim: Sim, site: number, facility: Facility): { cost: Goods; time: number } {
  const { cost, time, cheapIn } = sim.bal.convert[facility as Exclude<Facility, 'hq'>];
  const by = cheapIn.includes(sim.city.sites[site].kind) ? 0.5 : 1;
  return { cost: scaled(cost, by), time: time * by };
}

const metal = (amount: number): Goods => ({ money: 0, food: 0, fuel: 0, metal: amount });

function jobPrice(sim: Sim, job: Job): Goods {
  if (job.kind === 'convert') return convertPrice(sim, job.site, job.facility!).cost;
  if (job.kind === 'repair') return metal(sim.bal.bridge.repairMetal);
  return metal(linkMetal(sim, job.link!.kind, job.link!.length));
}

const linkMetal = (sim: Sim, kind: LinkKind, length: number): number =>
  Math.round(kind === 'block' ? sim.bal.links.block.metal : (sim.bal.links[kind].metal * length) / 100);

export interface LinkPlan {
  link: Link;
  metal: number;
  seconds: number;
}

/** What building this link would take, or why it cannot be built. Phones use it for the preview. */
export function planLink(sim: Sim, player: number, kind: LinkKind, a: number, b: number): LinkPlan | Refusal {
  const { world, city, bal } = sim;
  if (!(kind in bal.links) || !whole(a, city.nodes.length) || !whole(b, city.nodes.length) || a === b) return 'place';
  const rule = bal.links[kind];
  const [from, to] = [city.nodes[a], city.nodes[b]];
  const link: Link = {
    kind, owner: player, a, b, length: distance(from.x, from.y, to.x, to.y), points: [], hp: rule.hp, covers: [], known: [player],
  };
  const taken = (l: Link) => l.hp > 0 && l.kind === kind && ((l.a === a && l.b === b) || (l.a === b && l.b === a));
  if (world.links.some((l) => taken(l) && (l.owner === player || kind === 'pontoon'))) return 'busy';
  if (kind === 'track' || kind === 'express' || kind === 'block') {
    // Along the streets, never through the metro or somebody's private way.
    const way = findWay(sim, a, b, player, 'wheels', 1000);
    if (!way) return 'path';
    const edges = way.edges.filter((id) => id < city.edges.length);
    if (edges.length !== way.edges.length) return 'path';
    link.length = edges.reduce((sum, id) => sum + edgeOf(sim, id).length, 0);
    if (kind === 'block') {
      if (sim.net.blocked[edges[0]]) return 'busy';
      link.covers = [edges[0]];
      const e = edgeOf(sim, edges[0]);
      link.b = e.a === a ? e.b : e.a;
    } else if (kind === 'express') {
      link.covers = edges.filter((id) => !sim.net.express[id]);
      if (link.covers.length === 0) return 'busy';
      link.length = link.covers.reduce((sum, id) => sum + edgeOf(sim, id).length, 0);
      if (link.length > rule.max) return 'length';
    } else {
      const ends = [city.siteAt[a], city.siteAt[b]];
      if (ends.some((s) => s < 0 || world.sites[s].owner !== player)) return 'place';
      let at = a;
      for (const id of edges) {
        const e = edgeOf(sim, id);
        const points = e.a === at ? e.points : reversed(e.points);
        link.points.push(...points.slice(2));
        at = e.a === at ? e.b : e.a;
      }
      link.points.length = Math.max(0, link.points.length - 2);
    }
  } else if (kind === 'pontoon' && city.bank[a] === city.bank[b]) return 'place';
  if (rule.max > 0 && link.length > rule.max) return 'length';
  const seconds = kind === 'block' ? rule.seconds : (rule.seconds * link.length) / 100;
  return { link, metal: linkMetal(sim, kind, link.length), seconds: Math.max(6, seconds) };
}

function reversed(points: number[]): number[] {
  const out: number[] = [];
  for (let i = points.length - 2; i >= 0; i -= 2) out.push(points[i], points[i + 1]);
  return out;
}

function addJob(sim: Sim, owner: number, job: Pick<Job, 'kind' | 'node' | 'total'> & Partial<Job>): void {
  sim.world.jobs.push({
    id: sim.world.nextId++, owner, site: -1, facility: null, link: null, bridge: 0, left: job.total, crew: -1, ...job,
  });
}

