// Finding ways through the city and moving along them.
import { distance, pointOn } from './city.ts';
import { edgeOf, onFoot, STEP, type Sim } from './sim.ts';
import { NEUTRAL, type Mover, type Team } from './types.ts';

/** People take the metro; vans go wherever a street, track or tunnel does; heavy vehicles only by road. `escort` is on foot without the metro. */
export type Travel = 'foot' | 'escort' | 'van' | 'wheels';

export const travelOf = (team: Team): Travel =>
  team.aboard ? 'van' : !team.members.every((m) => onFoot(m.kind)) ? 'wheels' : 'foot';

export function teamSpeed(sim: Sim, team: Team): number {
  if (team.aboard) return sim.bal.units.van.speed;
  // Whatever a team brings along slows it down.
  return Math.min(...team.members.map((m) => sim.bal.units[m.kind].speed));
}

/** Metres a second on an edge for somebody with this speed, or 0 where they may not go. */
export function speedOn(sim: Sim, id: number, player: number, travel: Travel, speed: number): number {
  const { city, world, net, bal } = sim;
  if (id < city.edges.length) {
    const e = city.edges[id];
    if (e.metro) {
      if (travel !== 'foot') return 0;
      const [a, b] = [world.sites[city.siteAt[e.a]].owner, world.sites[city.siteAt[e.b]].owner];
      return (a === NEUTRAL || a === player) && (b === NEUTRAL || b === player) ? e.length / bal.metroSeconds : 0;
    }
    if (e.bridge && world.bridges[e.bridge - 1] <= 0) return 0;
    if (net.blocked[id] && net.blocked[id] !== player + 1) return 0;
    if (travel === 'foot' || travel === 'escort') return speed;
    const room = (e.length * (e.level + 1) * (net.express[id] ? 2 : 1)) / bal.laneMetres;
    const jam = Math.max(1, sim.load[id] / Math.max(1.5, room));
    const pace = (net.express[id] ? bal.links.express.speed : 1) * (e.level === 0 ? 0.75 : 1);
    return (speed * pace) / Math.min(3.5, jam);
  }
  const link = world.links[id - city.edges.length];
  if (link.hp <= 0) return 0;
  if (link.kind === 'pontoon') return travel === 'foot' || travel === 'escort' ? Math.min(speed, bal.links.pontoon.speed) : bal.links.pontoon.speed;
  if (link.owner !== player || travel === 'wheels') return 0;
  return link.kind === 'track' ? bal.links.track.speed : Math.max(speed, bal.links.tunnel.speed);
}

let cost = new Float64Array(0);
let via = new Int32Array(0);
let stamp = new Int32Array(0);
let done = new Int32Array(0);
let round = 0;
const heapKey: number[] = [];
const heapNode: number[] = [];

function push(key: number, node: number): void {
  let i = heapKey.length;
  heapKey.push(key);
  heapNode.push(node);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapKey[p] <= key) break;
    heapKey[i] = heapKey[p];
    heapNode[i] = heapNode[p];
    i = p;
  }
  heapKey[i] = key;
  heapNode[i] = node;
}

function pop(): number {
  const top = heapNode[0];
  const key = heapKey.pop()!;
  const node = heapNode.pop()!;
  const n = heapKey.length;
  if (n > 0) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && heapKey[c + 1] < heapKey[c]) c++;
      if (heapKey[c] >= key) break;
      heapKey[i] = heapKey[c];
      heapNode[i] = heapNode[c];
      i = c;
    }
    heapKey[i] = key;
    heapNode[i] = node;
  }
  return top;
}

export interface Way {
  edges: number[];
  seconds: number;
}

/** Fills `cost` and `via` from a junction on, until `to` is reached or, with -1, everywhere. */
function search(sim: Sim, from: number, to: number, player: number, travel: Travel, speed: number): void {
  const { city, net } = sim;
  if (cost.length < city.nodes.length) {
    cost = new Float64Array(city.nodes.length);
    via = new Int32Array(city.nodes.length);
    stamp = new Int32Array(city.nodes.length);
    done = new Int32Array(city.nodes.length);
  }
  round++;
  heapKey.length = 0;
  heapNode.length = 0;
  // Never more than the way can take: by the fastest link, or by the metro for those who may use it.
  const fastest = Math.max(sim.bal.links.track.speed, speed * sim.bal.links.express.speed);
  const goal = to < 0 ? null : city.nodes[to];
  const ride = goal && travel === 'foot' ? sim.bal.metroSeconds + city.toStation[to] / fastest : Infinity;
  const guess = (n: number) => {
    if (!goal) return 0;
    const direct = distance(city.nodes[n].x, city.nodes[n].y, goal.x, goal.y) / fastest;
    return ride === Infinity ? direct : Math.min(direct, city.toStation[n] / fastest + ride);
  };
  cost[from] = 0;
  stamp[from] = round;
  via[from] = -1;
  push(guess(from), from);
  while (heapKey.length > 0) {
    const n = pop();
    if (done[n] === round) continue;
    if (n === to) break;
    done[n] = round;
    const more = net.linkAround.get(n);
    const near = city.around[n];
    const count = near.length + (more?.length ?? 0);
    for (let k = 0; k < count; k++) {
      const id = k < near.length ? near[k] : more![k - near.length];
      const e = edgeOf(sim, id);
      const next = e.a === n ? e.b : e.a;
      if (done[next] === round) continue;
      const pace = speedOn(sim, id, player, travel, speed);
      if (pace <= 0) continue;
      const c = cost[n] + e.length / pace;
      if (stamp[next] !== round || c < cost[next]) {
        stamp[next] = round;
        cost[next] = c;
        via[next] = id;
        push(c + guess(next), next);
      }
    }
  }
}

/** Seconds from a junction to every other one; Infinity where there is no way. */
export function reach(sim: Sim, from: number, player: number, travel: Travel, speed: number): number[] {
  search(sim, from, -1, player, travel, speed);
  return sim.city.nodes.map((_, n) => (stamp[n] === round ? cost[n] : Infinity));
}

/** The quickest way between two junctions, or null. */
export function findWay(sim: Sim, from: number, to: number, player: number, travel: Travel, speed: number): Way | null {
  if (from === to) return { edges: [], seconds: 0 };
  search(sim, from, to, player, travel, speed);
  if (stamp[to] !== round) return null;
  const edges: number[] = [];
  for (let n = to; n !== from; ) {
    const e = edgeOf(sim, via[n]);
    edges.push(e.id);
    n = e.a === n ? e.b : e.a;
  }
  return { edges: edges.reverse(), seconds: cost[to] };
}

/** The end of the edge a mover is heading for, or the junction it stands on. */
export function ahead(sim: Sim, m: Mover): number {
  if (m.edge < 0) return m.node;
  const e = edgeOf(sim, m.edge);
  return e.a === m.node ? e.b : e.a;
}

/** Point a mover at a junction. False when there is no way. */
export function headFor(sim: Sim, m: Mover, to: number, travel: Travel, speed: number): boolean {
  if (m.edge < 0) {
    const way = findWay(sim, m.node, to, m.owner, travel, speed);
    if (!way) return false;
    m.path = way.edges;
    return true;
  }
  const e = edgeOf(sim, m.edge);
  const next = ahead(sim, m);
  const on = findWay(sim, next, to, m.owner, travel, speed);
  const back = findWay(sim, m.node, to, m.owner, travel, speed);
  if (!on && !back) return false;
  const pace = Math.max(1, speedOn(sim, m.edge, m.owner, travel, speed));
  const onward = on ? on.seconds + (e.length - m.along) / pace : Infinity;
  const backward = back ? back.seconds + m.along / pace : Infinity;
  if (backward < onward) {
    m.node = next;
    m.along = e.length - m.along;
    m.path = back!.edges;
  } else m.path = on!.edges;
  return true;
}

/** Move one step along the path. True once the end is reached. */
export function advance(sim: Sim, m: Mover, travel: Travel, speed: number): boolean {
  let time = STEP;
  while (time > 0) {
    if (m.edge < 0) {
      if (m.path.length === 0) return true;
      const next = m.path[0];
      const e = edgeOf(sim, next);
      if ((e.a !== m.node && e.b !== m.node) || speedOn(sim, next, m.owner, travel, speed) <= 0) {
        // The way ahead has closed since this path was made.
        const to = destination(sim, m);
        if (!headFor(sim, m, to, travel, speed)) {
          m.path = [];
          return true;
        }
        if (m.path.length === 0) return true;
        continue;
      }
      m.path.shift();
      m.edge = next;
      m.along = 0;
    }
    const e = edgeOf(sim, m.edge);
    // Whoever is already on a bridge when it is cut gets off it.
    const pace = e.metro ? e.length / sim.bal.metroSeconds : Math.max(3, speedOn(sim, m.edge, m.owner, travel, speed));
    const left = (e.length - m.along) / pace;
    if (left > time) {
      m.along += pace * time;
      time = 0;
    } else {
      time -= left;
      m.node = ahead(sim, m);
      m.edge = -1;
      m.along = 0;
    }
  }
  place(sim, m);
  return m.edge < 0 && m.path.length === 0;
}

/**
 * The stations a team is riding between, or will on the way it has picked. Empty when it goes by street all the
 * way, null while it has yet to pick one: whoever gets an order in the middle of a street walks to its end first.
 */
export function rideOf(sim: Sim, t: Team): number[] | null {
  const { siteAt } = sim.city;
  let at = ahead(sim, t);
  if (t.edge >= 0 && edgeOf(sim, t.edge).metro) return [siteAt[t.node], siteAt[at]];
  if (t.van >= 0 || travelOf(t) !== 'foot') return [];
  const [order] = t.orders;
  if (order && 'node' in order && t.path.length === 0 && at !== order.node) return null;
  for (const id of t.path) {
    const e = edgeOf(sim, id);
    const next = e.a === at ? e.b : e.a;
    if (e.metro) return [siteAt[at], siteAt[next]];
    at = next;
  }
  return [];
}

/** Where the path ends. */
function destination(sim: Sim, m: Mover): number {
  let at = m.node;
  for (const id of m.path) {
    const e = edgeOf(sim, id);
    at = e.a === at ? e.b : e.a;
  }
  return at;
}

export function place(sim: Sim, m: Mover): void {
  if (m.edge < 0) {
    m.x = sim.city.nodes[m.node].x;
    m.y = sim.city.nodes[m.node].y;
    return;
  }
  const e = edgeOf(sim, m.edge);
  const at = pointOn(e.points, e.marks, (e.a === m.node ? m.along : e.length - m.along) * (e.marks[e.marks.length - 1] / e.length));
  m.x = at.x;
  m.y = at.y;
}
