// The lines on the map: where a team is going, which way goods travel, what has been built.
// Working out a way costs a little, so each is remembered until the network changes.
import { nearestNode, type City } from '../sim/city.ts';
import type { Sim } from '../sim/sim.ts';
import type { View } from '../sim/view.ts';
import type { Drawing } from '../render/overlay.ts';
import { lineBetween, lineOf, shadowOf } from './shadow.ts';

export class Lines {
  private sim: Sim | null = null;
  private key = '';
  private known = new Map<string, number[]>();
  private readonly city: City;

  constructor(city: City) {
    this.city = city;
  }

  private way(view: View, a: number, b: number): number[] {
    const id = `${a}-${b}`;
    let line = this.known.get(id);
    if (!line) this.known.set(id, (line = lineBetween(this.sim!, view.me, a, b)));
    return line;
  }

  build(view: View, team: number, site: number): Drawing['lines'] {
    const { city } = this;
    const key = JSON.stringify([view.links.map((l) => l.edge), view.bridges.map((b) => b > 0)]);
    if (key !== this.key || !this.sim || this.known.size > 400) {
      this.key = key;
      this.sim = shadowOf(city, view);
      this.known.clear();
    }
    const { sim } = this;
    const orders: number[] = [];
    const t = view.teams.find((x) => x.id === team);
    const own = view.own.find((x) => x.id === team);
    if (t && own) {
      let from = nearestNode(city, t.x, t.y);
      orders.push(t.x, t.y);
      for (const o of own.orders) {
        const met = o.t === 'chase' || o.t === 'join' ? view.teams.find((x) => x.id === o.team) : null;
        const to = o.t === 'chase' || o.t === 'join' ? (met ? nearestNode(city, met.x, met.y) : from) : o.node;
        if (to === from) continue;
        orders.push(...this.way(view, from, to));
        from = to;
      }
    }
    return {
      orders: orders.length > 2 ? orders : [],
      routes: view.routes.map((r) => ({
        points: this.way(view, city.sites[r.from].node, city.sites[r.to].node), mission: r.kind === 'haul', strong: site === r.from || site === r.to,
      })),
      links: view.links.map((l) => ({
        kind: l.kind, owner: l.owner,
        points: l.covers.length > 0 ? lineOf(l.covers.map((id) => city.edges[id]), l.a) : l.kind === 'track' ? trackLine(sim, l.a, l.b) : [city.nodes[l.a].x, city.nodes[l.a].y, city.nodes[l.b].x, city.nodes[l.b].y],
      })),
    };
  }
}

/** A track follows the streets it was laid in. */
const trackLine = (sim: Sim, a: number, b: number): number[] => lineBetween(sim, -1, a, b);
