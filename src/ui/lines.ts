// The lines on the map: where a team is going, which way goods travel, what has been built.
// Working out a way costs a little, so each is remembered until the network changes.
import { BALANCE } from '../data/balance.ts';
import { nearestNode, type City } from '../sim/city.ts';
import type { Travel } from '../sim/network.ts';
import { onFoot } from '../sim/sim.ts';
import type { Sim } from '../sim/sim.ts';
import type { TeamView, View } from '../sim/view.ts';
import type { Drawing } from '../render/overlay.ts';
import { legsBetween, lineBetween, lineOf, shadowOf, type Leg } from './shadow.ts';

export class Lines {
  private sim: Sim | null = null;
  private key = '';
  private known = new Map<string, Leg[]>();
  private readonly city: City;

  constructor(city: City) {
    this.city = city;
  }

  private way(view: View, a: number, b: number, travel: Travel = 'van', speed = 20): Leg[] {
    const id = `${a}-${b}-${travel}-${speed}`;
    let legs = this.known.get(id);
    if (!legs) this.known.set(id, (legs = legsBetween(this.sim!, view.me, a, b, travel, speed)));
    return legs;
  }

  /** Forget what the network no longer allows. */
  private refresh(view: View): Sim {
    const { city } = this;
    const key = JSON.stringify([view.links.map((l) => l.edge), view.bridges.map((b) => b > 0), view.sites.map((s, i) => city.sites[i].kind === 'station' && s.owner)]);
    if (key !== this.key || !this.sim || this.known.size > 400) {
      this.key = key;
      this.sim = shadowOf(city, view);
      this.known.clear();
    }
    return this.sim;
  }

  /** The way a team has before it. */
  private orders(view: View, team: number): Leg[] {
    const { city } = this;
    const t = view.teams.find((x) => x.id === team);
    const own = view.own.find((x) => x.id === team);
    if (!t || !own || own.orders.length === 0) return [];
    const travel = travelOf(t);
    const speed = travel === 'van' ? BALANCE.units.van.speed : own.speed;
    const legs: Leg[] = [{ points: [t.x, t.y], ride: null }];
    let from = nearestNode(city, t.x, t.y);
    // The host says how it goes now, once that is settled; the rest is worked out here.
    let now: Travel = own.metro && travel === 'foot' ? 'escort' : travel;
    if (own.metro?.length) {
      const [a, b] = own.metro.map((s) => city.sites[s].node);
      if (t.ride !== 3) legs.push(...this.way(view, from, a, now, speed));
      const start = t.ride === 3 ? t : city.nodes[a];
      legs.push({ points: [start.x, start.y, city.nodes[b].x, city.nodes[b].y], ride: own.metro });
      from = b;
    }
    for (const o of own.orders) {
      const met = o.t === 'chase' || o.t === 'join' ? view.teams.find((x) => x.id === o.team) : null;
      const to = o.t === 'chase' || o.t === 'join' ? (met ? nearestNode(city, met.x, met.y) : from) : o.node;
      if (to !== from) legs.push(...this.way(view, from, to, now, speed));
      now = travel;
      from = to;
    }
    return joined(legs);
  }

  /** The two stations a team rides between next, if it does. */
  rideOf(view: View, team: number): number[] | null {
    const metro = view.own.find((x) => x.id === team)?.metro;
    if (metro?.length) return metro;
    this.refresh(view);
    return this.orders(view, team).find((l) => l.ride)?.ride ?? null;
  }

  build(view: View, team: number, site: number): Drawing['lines'] {
    const { city } = this;
    const sim = this.refresh(view);
    return {
      orders: this.orders(view, team),
      routes: view.routes.map((r) => ({
        points: this.way(view, city.sites[r.from].node, city.sites[r.to].node)[0]?.points ?? [], mission: r.kind === 'haul', strong: site === r.from || site === r.to,
      })),
      links: view.links.map((l) => ({
        kind: l.kind, owner: l.owner,
        points: l.covers.length > 0 ? lineOf(l.covers.map((id) => city.edges[id]), l.a) : l.kind === 'track' ? trackLine(sim, l.a, l.b) : [city.nodes[l.a].x, city.nodes[l.a].y, city.nodes[l.b].x, city.nodes[l.b].y],
      })),
    };
  }
}

/** How a team gets about, from what is seen of it. */
const travelOf = (t: TeamView): Travel =>
  t.ride === 1 || t.ride === 2 ? 'van' : !t.kinds.every(onFoot) ? 'wheels' : t.cargo ? 'escort' : 'foot';

/** One leg for every stretch between two rides. */
function joined(legs: Leg[]): Leg[] {
  const out: Leg[] = [];
  for (const { points, ride } of legs) {
    const last = out[out.length - 1];
    if (last && !last.ride && !ride) last.points.push(...points);
    else out.push({ points: [...points], ride });
  }
  return out.filter((l) => l.points.length > 2);
}

/** A track follows the streets it was laid in. */
const trackLine = (sim: Sim, a: number, b: number): number[] => lineBetween(sim, -1, a, b);
