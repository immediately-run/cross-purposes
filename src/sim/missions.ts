// The six missions. Each has three stages; the last one raises the alarm that tells everybody where.
import type { Balance } from '../data/balance.ts';
import { soldiers } from './combat.ts';
import { RATE, tell, tellAll, undercover, type Sim } from './sim.ts';
import { NEUTRAL, type Mission, type MissionKind, type Route, type Team, type Worker } from './types.ts';

/** Missions are looked at twice a second. */
const STEP = 0.5;

/** From curfew on, all work on missions counts more, so that no match drags on. */
const rush = ({ world, bal }: Sim): number => (world.tick >= bal.clock.curfew * RATE ? bal.clock.rush : 1);

/** The site everybody is told about in the last stage. */
export function hotSite(m: Mission): number {
  switch (m.kind) {
    case 'extraction':
    case 'data':
      return m.sites[3];
    case 'heist':
    case 'lifeline':
      return m.sites[1];
    case 'haul':
    case 'relocation':
      return m.sites[0];
  }
}

/** Seconds a mission's work takes, by how much of it there is to do. */
export const seconds = (bal: Balance, kind: MissionKind, what: 'search' | 'board' | 'load' | 'transmit' | 'settle'): number =>
  Math.round(bal.missions[what] * bal.missions.effort[kind]);

function raise(sim: Sim, player: number, stage: 1 | 2): void {
  const { mission } = sim.world.players[player];
  if (mission.stage >= stage) return;
  mission.stage = stage;
  tell(sim, { to: player, t: 'stage', stage });
  if (stage === 2) tellAll(sim, { to: 0, t: 'alarm', player, site: hotSite(mission) });
}

const guarded = (sim: Sim, site: number, against: number): boolean =>
  sim.world.teams.some((t) => t.inside === site && t.owner !== against && (t.owner === NEUTRAL || soldiers(sim, t)));

/** Whether this team can get on with quiet work in the building it is in. */
const free = (sim: Sim, t: Team): boolean => !guarded(sim, t.inside, t.owner) || undercover(sim.world, t);

/** Seconds of work a team has put into the building it is in; true once it is enough. */
function work(sim: Sim, t: Team, needed: number): boolean {
  if (!free(sim, t)) {
    t.work = 0;
    return false;
  }
  t.work += STEP * rush(sim);
  if (t.work < needed) return false;
  t.work = 0;
  return true;
}

export function trackBetween(sim: Sim, player: number, a: number, b: number): boolean {
  const [from, to] = [sim.city.sites[a].node, sim.city.sites[b].node];
  return sim.world.links.some(
    (l) => l.owner === player && l.hp > 0 && (l.kind === 'track' || l.kind === 'tunnel') &&
      ((l.a === from && l.b === to) || (l.a === to && l.b === from)),
  );
}

export function stepMissions(sim: Sim): void {
  const { world, bal, city } = sim;
  pickUp(sim);
  const done: number[] = [];
  world.players.forEach((player, p) => {
    if (player.out >= 0) return;
    const m = player.mission;
    const mine = world.teams.filter((t) => t.owner === p);
    const own = (s: number) => world.sites[s].owner === p;
    let finished = false;

    const carrier = mine.find((t) => t.cargo?.mission === p);
    const delivered = (site: number) =>
      carrier !== undefined && carrier.edge < 0 && carrier.node === city.sites[site].node && !guarded(sim, site, p);

    switch (m.kind) {
      case 'extraction': {
        for (const t of mine) {
          if (m.stage === 2 || t.inside < 0 || !m.sites.slice(0, 3).includes(t.inside) || m.done.includes(t.inside)) continue;
          const slow = guarded(sim, t.inside, p) ? 2 : 1;
          if (!work(sim, t, seconds(bal, 'extraction', 'search') * slow)) continue;
          m.done.push(t.inside);
          const found = t.inside === m.secret;
          tell(sim, { to: p, t: 'searched', site: t.inside, found });
          raise(sim, p, 1);
          if (!found) continue;
          t.cargo = { kind: 'person', mission: p };
          t.fought = world.tick;
          raise(sim, p, 2);
        }
        // The train does not leave at once: they have to hold out at the station.
        const wait = seconds(bal, 'extraction', 'board');
        if (m.stage === 2) m.have = Math.max(0, m.have + (delivered(m.sites[3]) ? STEP * rush(sim) : -STEP / 2));
        finished = m.stage === 2 && m.have >= wait;
        m.progress = m.stage === 2 ? 0.55 + 0.25 * nearness(sim, p, m.sites[3], m.secret) + (0.19 * m.have) / wait : 0.15 * m.done.length;
        break;
      }
      case 'heist': {
        const [from, to] = m.sites;
        if (m.stage === 0 && (mine.some((t) => t.members.some((u) => u.kind === 'truck')) || mine.some((t) => t.inside === from))) raise(sim, p, 1);
        for (const t of mine) {
          if (m.stage === 2 || t.inside !== from || !t.members.some((u) => u.kind === 'truck') || guarded(sim, from, p)) continue;
          if (!work(sim, t, seconds(bal, 'heist', 'load'))) continue;
          t.cargo = { kind: 'object', mission: p };
          raise(sim, p, 2);
        }
        finished = delivered(to);
        const clear = !world.teams.some((t) => t.owner === NEUTRAL && t.inside === from);
        m.progress = m.stage === 2 ? 0.55 + 0.4 * nearness(sim, p, to, from) : (m.stage === 1 ? 0.15 : 0) + (clear ? 0.25 : 0);
        break;
      }
      case 'data': {
        const telecom = m.sites[3];
        for (const t of mine) {
          if (t.inside < 0 || !m.sites.slice(0, 3).includes(t.inside) || m.done.includes(t.inside) || m.done.length >= 2) continue;
          if (!t.members.some((u) => u.kind === 'agent') || !work(sim, t, m.need)) continue;
          m.done.push(t.inside);
          tell(sim, { to: p, t: 'searched', site: t.inside, found: true });
        }
        if (own(telecom) || m.done.length > 0) raise(sim, p, 1);
        if (own(telecom) && m.done.length >= 2) raise(sim, p, 2);
        if (m.stage === 2) m.have = Math.max(0, m.have + (own(telecom) ? STEP * rush(sim) : -STEP / 2));
        finished = m.stage === 2 && m.have >= seconds(bal, 'data', 'transmit');
        m.progress = m.stage === 2 ? 0.6 + 0.39 * (m.have / seconds(bal, 'data', 'transmit')) : 0.22 * m.done.length + (own(telecom) ? 0.12 : 0);
        break;
      }
      case 'haul': {
        if (own(m.sites[0])) raise(sim, p, 1);
        if (m.have >= m.need * 0.6) raise(sim, p, 2);
        finished = m.have >= m.need;
        m.progress = (m.stage > 0 ? 0.12 : 0) + (0.87 * m.have) / m.need;
        break;
      }
      case 'relocation': {
        const [home] = m.sites;
        if (own(home)) raise(sim, p, 1);
        if (m.stage === 1 && m.done.length === 0 && m.have >= m.need) {
          m.have = 0;
          m.done.push(home);
          raise(sim, p, 2);
        }
        const there = m.stage === 2 && own(home) && !guarded(sim, home, p) &&
          mine.some((t) => t.inside === home && t.members.some((u) => u.kind === 'head'));
        if (m.stage === 2) m.have = there ? m.have + STEP * rush(sim) : 0;
        finished = m.stage === 2 && m.have >= seconds(bal, 'relocation', 'settle');
        m.progress = m.stage === 2 ? 0.7 + 0.29 * (m.have / seconds(bal, 'relocation', 'settle')) : (m.stage === 1 ? 0.12 : 0) + (0.55 * m.have) / m.need;
        break;
      }
      case 'lifeline': {
        const [a, b] = m.sites;
        if (own(a) && own(b)) raise(sim, p, 1);
        if (m.stage >= 1 && trackBetween(sim, p, a, b)) raise(sim, p, 2);
        finished = m.have >= m.need;
        m.progress = m.stage === 2 ? 0.45 + (0.54 * m.have) / m.need : m.stage === 1 ? 0.2 : own(a) || own(b) ? 0.1 : 0;
        break;
      }
    }
    if (finished) {
      m.progress = 1;
      done.push(p);
    }
  });
  if (done.length > 0) finish(sim, done, 'mission');
}

/** How much of the way from `from` to `to` the carried thing has covered, 0 to 1. */
function nearness(sim: Sim, player: number, to: number, from: number): number {
  const { world, city } = sim;
  const goal = city.nodes[city.sites[to].node];
  const start = city.nodes[city.sites[from].node];
  const holder = world.teams.find((t) => t.cargo?.mission === player);
  const { dropped } = world.players[player].mission;
  const at = holder ?? (dropped >= 0 ? city.nodes[dropped] : start);
  const gone = Math.sqrt((at.x - goal.x) ** 2 + (at.y - goal.y) ** 2);
  const whole = Math.sqrt((start.x - goal.x) ** 2 + (start.y - goal.y) ** 2) || 1;
  return Math.max(0, Math.min(1, 1 - gone / whole));
}

/** A dropped person or object goes with the first team that reaches it and can take it. */
function pickUp(sim: Sim): void {
  const { world } = sim;
  world.players.forEach((player, p) => {
    const m = player.mission;
    if (m.dropped < 0 || player.out >= 0) return;
    const kind = m.kind === 'heist' ? 'object' : 'person';
    const here = world.teams.filter(
      (t) => t.owner !== NEUTRAL && t.edge < 0 && t.node === m.dropped && !t.cargo &&
        (kind === 'person' || t.members.some((u) => u.kind === 'truck')),
    );
    if (here.length === 0) return;
    // With rivals on the spot, nobody can pick it up until the fight is settled.
    if (new Set(here.map((t) => t.owner)).size > 1) return;
    here[0].cargo = { kind, mission: p };
    m.dropped = -1;
  });
}

/** Whether a haul route to this site serves the player's mission. */
export function haulFor(m: Mission, from: number, to: number): boolean {
  if (m.kind === 'haul') return to === m.sites[0] && m.stage > 0;
  if (m.kind === 'relocation') return to === m.sites[0] && m.stage === 1;
  if (m.kind === 'lifeline') return from === m.sites[0] && to === m.sites[1] && m.stage === 2;
  return false;
}

/** A van has brought a load to a mission site. */
export function deliver(sim: Sim, w: Worker, route: Route): void {
  const m = sim.world.players[w.owner].mission;
  if (!haulFor(m, route.from, route.to)) return;
  m.have += (m.kind === 'haul' ? w.load : 1) * rush(sim);
}

export function finish(sim: Sim, winners: number[], how: 'mission' | 'last' | 'time'): void {
  const { world } = sim;
  if (world.over) return;
  world.over = true;
  world.winners = winners;
  world.how = how;
  tellAll(sim, { to: 0, t: 'over' });
}

export function stepEnd(sim: Sim): void {
  const { world, bal } = sim;
  const left = world.players.flatMap((p, i) => (p.out < 0 ? [i] : []));
  if (left.length <= 1 && world.players.length > 1) return finish(sim, left, 'last');
  if (world.tick === bal.clock.curfew * RATE) {
    tellAll(sim, { to: 0, t: 'curfew' });
    world.teams = world.teams.filter((t) => t.owner !== NEUTRAL);
  }
  if (world.tick < bal.clock.end * RATE) return;
  const rank = (i: number): [number, number] => [Math.floor(world.players[i].mission.progress * 100), world.players[i].delivered];
  left.sort((a, b) => rank(b)[0] - rank(a)[0] || rank(b)[1] - rank(a)[1]);
  finish(sim, left.filter((i) => rank(i).join() === rank(left[0]).join()), 'time');
}
