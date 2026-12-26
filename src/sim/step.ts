// One tenth of a second of the match.
import { TEAM_LIMIT, TEAM_SIZE } from '../data/balance.ts';
import { distance } from './city.ts';
import { apply, dismount, nearestDepot } from './commands.ts';
import { canPickUp, fits, isResource, newTeam, newWorker } from './make.ts';
import { canHit, soldiers, stepCombat } from './combat.ts';
import { deliver, haulFor, stepEnd, stepMissions } from './missions.ts';
import { advance, ahead, headFor, teamSpeed, travelOf } from './network.ts';
import { stepIntel } from './intel.ts';
import { stepLead, stepSight } from './sight.ts';
import { calmFor, onFoot, pay, refreshNetwork, STEP, tell, undercover, type Sim } from './sim.ts';
import { NEUTRAL, type Job, type Member, type Route, type Site, type Team, type TeamUnit, type UnitKind, type Worker, type World } from './types.ts';

const HALF = 5;

export function step(sim: Sim): void {
  const { world } = sim;
  if (world.over) return;
  world.tick++;
  refreshNetwork(sim);
  for (const t of world.teams) if (t.owner !== NEUTRAL) stepTeam(sim, t);
  for (const w of world.workers) stepWorker(sim, w);
  if (world.tick % HALF === 0) {
    countLoad(sim);
    stepCombat(sim);
    stepSites(sim);
    stepMissions(sim);
    heal(sim);
    stepLead(sim);
    stepSight(sim);
    stepIntel(sim, HALF / 10);
    stepEnd(sim);
  }
}

export function countLoad(sim: Sim): void {
  sim.load.fill(0);
  const count = (edge: number, by: number) => {
    if (edge >= 0 && edge < sim.load.length) sim.load[edge] += by;
  };
  for (const w of sim.world.workers) count(w.edge, 1);
  for (const t of sim.world.teams) if (travelOf(t) === 'wheels') count(t.edge, t.members.filter((m) => !onFoot(m.kind)).length);
}

// ---- teams

/** Metres between two teams that become one. */
const JOIN_WITHIN = 60;
function stepTeam(sim: Sim, t: Team): void {
  const { world, city } = sim;
  if (t.van >= 0 && waits(sim, t)) return;
  const order = t.orders[0];
  if (!order) {
    // A team may board before the player has picked a destination.
    if (t.aboard && t.fought >= 0 && world.tick - t.fought < 8 && inReach(sim, t)) dismount(sim, t);
    if (t.path.length > 0 || t.edge >= 0) advance(sim, t, travelOf(t), teamSpeed(sim, t));
    return;
  }
  // Teams told to fight stop for it; quiet ones keep going.
  if (t.stance === 'engage' && world.tick - t.fought < 8 && t.fought >= 0 && order.t !== 'cut' && inReach(sim, t)) {
    if (t.aboard) dismount(sim, t);
    return;
  }

  if (order.t === 'join') {
    const into = world.teams.find((o) => o.id === order.team);
    if (!into || !fits(t, into) || into.van >= 0 || (order.pickup && (!canPickUp(t, into) || into.orders.length > 0))) {
      if (order.pickup) t.orders = [];
      else t.orders.shift();
      t.path = [];
      if (order.pickup) tell(sim, { to: t.owner, t: 'refused', why: 'pickup' });
      return;
    }
    if (order.pickup && t.edge < 0 && into.edge < 0 && t.node === into.node) {
      t.members.push(...into.members);
      t.cargo ??= into.cargo;
      t.stance = into.stance;
      t.fought = Math.max(t.fought, into.fought);
      t.orders.shift();
      t.path = [];
      world.teams = world.teams.filter((o) => o !== into);
      return;
    }
    if (!order.pickup && distance(t.x, t.y, into.x, into.y) < JOIN_WITHIN) {
      if (t.van >= 0) dismount(sim, t);
      into.members.push(...t.members);
      into.cargo ??= t.cargo;
      world.teams = world.teams.filter((o) => o !== t);
      return;
    }
    leave(t);
    if (world.tick % 10 === 0 || (t.path.length === 0 && t.edge < 0)) {
      if (!headFor(sim, t, ahead(sim, into), travelOf(t), teamSpeed(sim, t)) && order.pickup) {
        t.orders = [];
        t.path = [];
        tell(sim, { to: t.owner, t: 'refused', why: 'path' });
        return;
      }
    }
    advance(sim, t, travelOf(t), teamSpeed(sim, t));
    return;
  }

  if (order.t === 'chase') {
    const prey = world.teams.find((o) => o.id === order.team);
    if (!prey || !sim.sight[t.owner].teams.has(prey.id)) {
      t.orders.shift();
      if (!t.orders.length && t.aboard) dismount(sim, t);
      return;
    }
    const near = distance(t.x, t.y, prey.x, prey.y) < sim.bal.combat.range * 0.6;
    if (near && t.edge < 0) t.path = [];
    else if (world.tick % 10 === 0 || (t.path.length === 0 && t.edge < 0)) headFor(sim, t, ahead(sim, prey), travelOf(t), teamSpeed(sim, t));
    leave(t);
    if (!near || t.edge >= 0) advance(sim, t, travelOf(t), teamSpeed(sim, t));
    return;
  }

  const goal = order.node;
  if (t.edge < 0 && t.node === goal) {
    t.path = [];
    if (t.aboard && t.orders.length === 1) dismount(sim, t);
    if (order.t === 'cut') return cut(sim, t);
    if (order.site >= 0 && t.inside !== order.site) {
      t.inside = order.site;
      t.work = 0;
    }
    // A site is worked on from inside; a place on the street is simply reached.
    if (order.site < 0 || t.orders.length > 1 && settled(sim, t)) t.orders.shift();
    return;
  }
  leave(t);
  if (t.path.length === 0 && t.edge < 0 && !headFor(sim, t, goal, travelOf(t), teamSpeed(sim, t))) {
    tell(sim, { to: t.owner, t: 'refused', why: 'path' });
    t.orders.shift();
    if (!t.orders.length && t.aboard) dismount(sim, t);
    return;
  }
  advance(sim, t, travelOf(t), teamSpeed(sim, t));
  if (t.edge < 0 && t.path.length === 0 && t.node !== goal) {
    if (city.nodes[goal] && !headFor(sim, t, goal, travelOf(t), teamSpeed(sim, t))) t.orders.shift();
  }
}

/** True while a team stands and waits for its van; gets in once the van is there. */
function waits(sim: Sim, t: Team): boolean {
  const van = sim.world.workers.find((w) => w.id === t.van);
  if (!van) {
    dismount(sim, t);
    return false;
  }
  if (t.aboard) return false;
  // Somebody in the middle of a street walks on to the next corner.
  if (t.edge >= 0) {
    t.path = [];
    advance(sim, t, travelOf(t), teamSpeed(sim, t));
    return true;
  }
  if (van.edge >= 0 || van.node !== t.node) return true;
  leave(t);
  t.aboard = true;
  t.path = [];
  return false;
}

function leave(t: Team): void {
  if (t.inside >= 0) t.work = 0;
  t.inside = -1;
}

const inReach = (sim: Sim, t: Team): boolean => sim.world.teams.some((o) => o.owner !== t.owner && canHit(sim, t, o));

/** Nothing left to do in this building, so the next order can start. */
function settled(sim: Sim, t: Team): boolean {
  const s = sim.world.sites[t.inside];
  const { mission } = sim.world.players[t.owner];
  if (t.work > 0) return false;
  if (mission.sites.includes(t.inside)) return s.owner === t.owner || mission.done.includes(t.inside) || t.cargo !== null;
  return s.owner === t.owner || !canTake(sim, t, s);
}

function cut(sim: Sim, t: Team): void {
  const { world, bal, city } = sim;
  const order = t.orders[0];
  if (order.t !== 'cut') return;
  const power = t.members.filter((m) => m.kind === 'breachers').length * bal.combat.wreck * STEP;
  const link = order.edge >= city.edges.length ? world.links[order.edge - city.edges.length] : null;
  const left = link ? link.hp : order.bridge > 0 ? world.bridges[order.bridge - 1] : 0;
  if (power === 0 || left <= 0) {
    t.orders.shift();
    return;
  }
  t.work += STEP;
  if (link) link.hp = Math.max(0, left - power);
  else world.bridges[order.bridge - 1] = Math.max(0, left - power);
  if (left - power > 0) return;
  world.network++;
  t.work = 0;
  t.orders.shift();
  world.players.forEach((_, to) => {
    if (!link || link.known.includes(to)) tell(sim, { to, t: 'cut', bridge: link ? 0 : order.bridge, node: order.node });
  });
}

function heal(sim: Sim): void {
  const { world, bal } = sim;
  for (const t of world.teams) {
    if (t.inside < 0 || calmFor(world, t) < bal.combat.healAfter) continue;
    const s = world.sites[t.inside];
    if (t.owner !== NEUTRAL && (s.owner !== t.owner || !s.facility)) continue;
    for (const m of t.members) m.hp = Math.min(bal.units[m.kind].hp, m.hp + bal.combat.healPerSecond * HALF * STEP);
  }
}

// ---- sites

/** Anybody on foot can take an empty neutral building; taking one from a rival needs soldiers. */
function canTake(sim: Sim, t: Team, s: Site): boolean {
  if (s.owner === t.owner) return false;
  return s.owner === NEUTRAL ? t.members.some((m) => onFoot(m.kind)) : soldiers(sim, t) && t.members.some((m) => onFoot(m.kind));
}

/** The Head sees to it in person. */
const headIn = (world: World, site: number, owner: number): boolean =>
  world.teams.some((t) => t.inside === site && t.owner === owner && t.members.some((m) => m.kind === 'head'));

function stepSites(sim: Sim): void {
  const { world, bal } = sim;
  const { siteStock, refill } = bal.economy;
  const half = HALF * STEP;
  const inside = new Map<number, Team[]>();
  for (const t of world.teams) if (t.inside >= 0) inside.set(t.inside, [...(inside.get(t.inside) ?? []), t]);

  world.sites.forEach((s, i) => {
    if (s.facility === 'hq' && s.owner !== NEUTRAL) pay(world.players[s.owner].goods, bal.economy.hqIncome, half);
    const { kind } = sim.city.sites[i];
    if (isResource(kind) && s.stock < siteStock) s.stock = Math.min(siteStock, s.stock + refill[kind] * half);
    if (s.queue.length > 0 && s.owner !== NEUTRAL) {
      s.queue[0].left -= half * (headIn(world, i, s.owner) ? bal.lead.make : 1);
      if (s.queue[0].left <= 0) {
        const next = s.queue.shift()!;
        // With all teams in use it waits here, and lets the others pass.
        if (!spawn(sim, i, next.unit)) s.queue.push({ ...next, left: 0 });
      }
    }
    const here = inside.get(i);
    if (!here) {
      s.taking = 0;
      s.taker = NEUTRAL;
      return;
    }
    // A tap comes off as soon as the owner sends somebody to look.
    if (s.tap !== NEUTRAL && here.some((t) => t.owner === s.owner)) {
      tell(sim, { to: s.owner, t: 'tapped', site: i });
      s.tap = NEUTRAL;
    }
    for (const t of here) {
      if (s.owner === NEUTRAL || t.owner === NEUTRAL || s.owner === t.owner || s.tap === t.owner) continue;
      if (!undercover(world, t)) continue;
      t.work += half;
      if (t.work < bal.take.tap) continue;
      t.work = 0;
      s.tap = t.owner;
      tell(sim, { to: t.owner, t: 'tapped', site: i });
    }
    const takers = here.filter((t) => t.owner !== NEUTRAL && canTake(sim, t, s) && !undercover(world, t) || (s.owner === NEUTRAL && t.owner !== NEUTRAL));
    const owners = new Set(here.filter((t) => !undercover(world, t) || t.owner === s.owner).map((t) => t.owner));
    const agentsOnly = owners.size === 0;
    const taker = takers[0]?.owner ?? NEUTRAL;
    if (taker === NEUTRAL || (!agentsOnly && (owners.size > 1 || !owners.has(taker))) || takers.some((t) => t.owner !== taker)) {
      s.taking = 0;
      s.taker = NEUTRAL;
      return;
    }
    if (s.taker !== taker) {
      s.taker = taker;
      s.taking = 0;
    }
    const breach = s.owner !== NEUTRAL && takers.some((t) => t.members.some((m) => m.kind === 'breachers')) ? bal.take.breach : 1;
    s.taking += half * breach * Math.max(...takers.map((t) => (t.led === 2 ? bal.lead.head.take : t.led === 1 ? bal.lead.lieutenant.take : 1)));
    if (s.taking >= (s.owner === NEUTRAL ? bal.take.neutral : bal.take.rival)) take(sim, i, taker);
  });
}

function take(sim: Sim, i: number, by: number): void {
  const { world, city } = sim;
  const s = world.sites[i];
  const from = s.owner;
  Object.assign(s, { owner: by, facility: null, queue: [], tap: NEUTRAL, taker: NEUTRAL, taking: 0 });
  tell(sim, { to: by, t: 'taken', site: i, by });
  if (from !== NEUTRAL) {
    tell(sim, { to: from, t: 'lost', site: i, by });
    world.routes = world.routes.filter((r) => r.owner !== from || (r.from !== i && r.to !== i));
    world.jobs = world.jobs.filter((j) => j.owner !== from || j.site !== i);
  }
  world.network++;
  // Goods start flowing to the nearest depot without being asked.
  if (sim.bal.economy.siteStock > 0 && isResource(city.sites[i].kind)) {
    const depot = nearestDepot(sim, by, i);
    if (depot >= 0) apply(sim, by, { t: 'route', from: i, to: depot });
  }
}

/** What goes together without being asked: agents, trucks and the Head keep to themselves. */
const trade = (kind: UnitKind): string => (kind === 'agent' || kind === 'truck' || kind === 'head' ? kind : 'army');

/** False if there is no team for it to be in. */
function spawn(sim: Sim, site: number, unit: UnitKind): boolean {
  const { world, city, bal } = sim;
  const { owner } = world.sites[site];
  const { node } = city.sites[site];
  if (unit === 'crew' || unit === 'van') {
    newWorker(sim, owner, node, unit);
    tell(sim, { to: owner, t: 'made', unit, site });
    return true;
  }
  const member: Member = { kind: unit as TeamUnit, hp: bal.units[unit].hp };
  const mine = world.teams.filter((t) => t.owner === owner);
  const waiting = mine.find((t) => t.inside === site && t.van < 0 && t.members.length < TEAM_SIZE &&
    (unit !== 'truck' || mine.length >= TEAM_LIMIT) && t.members.every((m) => trade(m.kind) === trade(unit)));
  if (waiting) waiting.members.push(member);
  else if (mine.length < TEAM_LIMIT) newTeam(sim, owner, node, [member]).inside = site;
  else return false;
  tell(sim, { to: owner, t: 'made', unit, site });
  return true;
}

// ---- vans and crews

function stepWorker(sim: Sim, w: Worker): void {
  if (w.kind === 'van') stepVan(sim, w);
  else stepCrew(sim, w);
}

const drive = (sim: Sim, w: Worker): boolean => advance(sim, w, 'van', sim.bal.units[w.kind].speed);
const send = (sim: Sim, w: Worker, node: number): boolean => headFor(sim, w, node, 'van', sim.bal.units[w.kind].speed);

/** The route that needs a van most: few vans on it, and goods we are short of. */
function chooseRoute(sim: Sim, w: Worker): Route | null {
  const { world, bal, city } = sim;
  const { goods, mission } = world.players[w.owner];
  let best: Route | null = null;
  let least = Infinity;
  for (const r of world.routes) {
    if (r.owner !== w.owner || (w.only >= 0 && r.from !== w.only)) continue;
    let busy = 0;
    for (const o of world.workers) if (o.kind === 'van' && o.task === r.id && o.id !== w.id) busy++;
    let need: number;
    if (r.kind === 'haul') {
      if (!haulFor(mission, r.from, r.to) || goods[r.res] < bal.economy.vanLoad || busy >= bal.economy.haulVans) continue;
      need = busy * 0.6 - 1;
    } else {
      if (world.sites[r.from].stock < bal.economy.vanLoad * (busy + 1) * 0.6) continue;
      need = busy + goods[r.res] / 220;
    }
    const at = city.nodes[city.sites[r.from].node];
    need += distance(w.x, w.y, at.x, at.y) / 2500;
    if (need < least) {
      least = need;
      best = r;
    }
  }
  return best;
}

/** Fetch a team, or carry it: then the van is wherever the team is. */
function stepLift(sim: Sim, w: Worker): void {
  const t = sim.world.teams.find((o) => o.id === w.lift);
  if (!t || t.van !== w.id) {
    w.lift = -1;
    w.path = [];
    return;
  }
  if (t.aboard) {
    Object.assign(w, { x: t.x, y: t.y, node: t.node, edge: t.edge, along: t.along, path: [] });
    return;
  }
  const to = ahead(sim, t);
  if (sim.world.tick % 10 === 0 || (w.path.length === 0 && w.edge < 0 && w.node !== to)) {
    if (!send(sim, w, to)) {
      tell(sim, { to: t.owner, t: 'refused', why: 'path' });
      return dismount(sim, t);
    }
  }
  drive(sim, w);
}

/** Go where the player sent it, and stay. */
function stepPost(sim: Sim, w: Worker): void {
  if (w.edge < 0 && w.path.length === 0 && (w.node === w.post || !send(sim, w, w.post))) return;
  drive(sim, w);
}

function stepVan(sim: Sim, w: Worker): void {
  const { world, bal, city } = sim;
  if (w.lift >= 0) return stepLift(sim, w);
  if (w.post >= 0) return stepPost(sim, w);
  const route = w.task >= 0 ? world.routes.find((r) => r.id === w.task) : undefined;
  if (!route && w.state !== 'idle') {
    w.state = 'idle';
    w.task = -1;
  }
  switch (w.state) {
    case 'idle': {
      if (w.path.length > 0 || w.edge >= 0) drive(sim, w);
      if ((world.tick + w.id) % 10 !== 0) return;
      if (w.load > 0) {
        // Still carrying something from a route that is gone: bring it home.
        const home = nearestDepot(sim, w.owner, city.siteAt[w.node] >= 0 ? city.siteAt[w.node] : 0);
        if (home < 0) return;
        if (w.edge < 0 && w.node === city.sites[home].node) {
          world.players[w.owner].goods[w.res] += w.load;
          w.load = 0;
        } else if (w.path.length === 0) send(sim, w, city.sites[home].node);
        return;
      }
      const next = chooseRoute(sim, w);
      if (!next || !send(sim, w, city.sites[next.from].node)) return;
      w.task = next.id;
      w.state = 'out';
      return;
    }
    case 'out':
      if (!drive(sim, w) || w.node !== city.sites[route!.from].node) {
        if (w.edge < 0 && w.path.length === 0 && !send(sim, w, city.sites[route!.from].node)) w.state = 'idle';
        return;
      }
      w.state = 'busy';
      w.timer = bal.economy.loadSeconds;
      return;
    case 'busy': {
      w.timer -= STEP;
      if (w.timer > 0) return;
      const site = world.sites[route!.from];
      const { goods } = world.players[w.owner];
      w.res = route!.res;
      if (route!.kind === 'haul') {
        if (goods[w.res] < bal.economy.vanLoad) {
          w.state = 'idle';
          w.task = -1;
          return;
        }
        w.load = bal.economy.vanLoad;
        goods[w.res] -= w.load;
      } else {
        w.load = Math.floor(Math.min(w.res === 'money' ? bal.economy.vanMoney : bal.economy.vanLoad, site.stock));
        site.stock -= w.load;
      }
      w.state = send(sim, w, city.sites[route!.to].node) ? 'back' : 'idle';
      return;
    }
    case 'back': {
      if (!drive(sim, w) || w.node !== city.sites[route!.to].node) {
        if (w.edge < 0 && w.path.length === 0 && !send(sim, w, city.sites[route!.to].node)) w.state = 'idle';
        return;
      }
      w.timer += STEP;
      if (w.timer < bal.economy.unloadSeconds) return;
      w.timer = 0;
      unload(sim, w, route!);
      w.state = 'idle';
      w.task = -1;
    }
  }
}

function unload(sim: Sim, w: Worker, route: Route): void {
  const { world, bal } = sim;
  if (route.kind === 'haul') {
    deliver(sim, w, route);
    w.load = 0;
    return;
  }
  let { load } = w;
  for (const at of [route.from, route.to]) {
    const { tap } = world.sites[at];
    if (tap === NEUTRAL || tap === w.owner) continue;
    const share = Math.floor(w.load * bal.economy.tapShare);
    world.players[tap].goods[w.res] += share;
    load -= share;
    if (world.tick % 7 === 0) tell(sim, { to: w.owner, t: 'short', site: at });
  }
  world.players[w.owner].goods[w.res] += load;
  world.players[w.owner].delivered += load;
  w.load = 0;
}

function stepCrew(sim: Sim, w: Worker): void {
  const { world, bal } = sim;
  if (w.post >= 0) {
    stepPost(sim, w);
    if (w.edge < 0 && w.path.length === 0) w.post = -1;
    return;
  }
  let job = world.jobs.find((j) => j.crew === w.id);
  if (!job) {
    w.state = 'idle';
    if (w.path.length > 0 || w.edge >= 0) drive(sim, w);
    if ((world.tick + w.id) % 5 !== 0) return;
    let least = Infinity;
    for (const j of world.jobs) {
      if (j.owner !== w.owner || j.crew >= 0) continue;
      const at = sim.city.nodes[j.node];
      const d = distance(w.x, w.y, at.x, at.y);
      if (d < least) {
        least = d;
        job = j;
      }
    }
    if (!job || !send(sim, w, job.node)) return;
    job.crew = w.id;
    w.state = 'out';
    return;
  }
  if (w.state !== 'busy') {
    if (drive(sim, w)) {
      if (w.node === job.node) w.state = 'busy';
      else if (!send(sim, w, job.node)) job.crew = -1;
    }
    return;
  }
  const shop = world.sites.some((s) => s.owner === w.owner && s.facility === 'workshop');
  job.left -= STEP * (shop ? bal.workshopBonus : 1) * (job.site >= 0 && headIn(world, job.site, w.owner) ? bal.lead.make : 1);
  if (job.left > 0) return;
  world.jobs = world.jobs.filter((j) => j !== job);
  w.state = 'idle';
  complete(sim, job);
}

function complete(sim: Sim, job: Job): void {
  const { world, bal } = sim;
  if (job.kind === 'convert') {
    const s = world.sites[job.site];
    if (s.owner !== job.owner) return;
    s.facility = job.facility;
    // It works for the network now and no longer gives goods of its own.
    world.routes = world.routes.filter((r) => r.from !== job.site || r.owner !== job.owner || r.kind === 'haul');
    tell(sim, { to: job.owner, t: 'converted', site: job.site });
    return;
  }
  if (job.kind === 'repair') {
    world.bridges[job.bridge - 1] = bal.bridge.hp;
    world.network++;
    return;
  }
  world.links.push(job.link!);
  world.network++;
  tell(sim, { to: job.owner, t: 'built', kind: job.link!.kind, node: job.node });
}
