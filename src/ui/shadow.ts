// The rules need a whole match to answer "how long would this tunnel be?". This builds one out of
// what the player knows, so the answer on screen is the one the host will give, as far as they can tell.
import { BALANCE } from '../data/balance.ts';
import type { City, Edge } from '../sim/city.ts';
import { planLink, type LinkPlan } from '../sim/commands.ts';
import { findWay, type Travel } from '../sim/network.ts';
import { createSim, edgeOf, type Sim } from '../sim/sim.ts';
import type { Link, LinkKind, Refusal, World } from '../sim/types.ts';
import type { View } from '../sim/view.ts';

export function shadowOf(city: City, view: View): Sim {
  const gone: Link = { kind: 'track', owner: -1, a: 0, b: 1, length: 1, points: [], hp: 0, covers: [], known: [] };
  const links: Link[] = [];
  for (const l of view.links) {
    const i = l.edge - city.edges.length;
    while (links.length < i) links.push(gone);
    const [a, b] = [city.nodes[l.a], city.nodes[l.b]];
    links[i] = { ...gone, kind: l.kind, owner: l.owner, a: l.a, b: l.b, hp: 1, covers: l.covers, known: [view.me], length: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  const world = {
    players: [], teams: [], workers: [], jobs: [], routes: [], links, network: 0, tick: view.tick,
    sites: view.sites.map((s) => ({ ...s, tap: -1 })), bridges: view.bridges,
  } as unknown as World;
  return createSim(city, BALANCE, world);
}

export const plan = (city: City, view: View, kind: LinkKind, a: number, b: number): LinkPlan | Refusal =>
  planLink(shadowOf(city, view), view.me, kind, a, b);

/** A stretch of the line that shows where a team goes: by street, or from one station to another. */
export interface Leg {
  points: number[];
  /** The two stations of a ride. */
  ride: number[] | null;
}

/** The line between two junctions for somebody who travels like this, with each ride apart. */
export function legsBetween(sim: Sim, me: number, a: number, b: number, travel: Travel, speed: number): Leg[] {
  const legs: Leg[] = [];
  let at = a;
  for (const id of findWay(sim, a, b, me, travel, speed)?.edges ?? []) {
    const e = edgeOf(sim, id);
    const next = e.a === at ? e.b : e.a;
    const points = lineOf([e], at);
    const last = legs[legs.length - 1];
    if (last && !last.ride && !e.metro) last.points.push(...points);
    else legs.push({ points, ride: e.metro ? [at, next].map((n) => sim.city.siteAt[n]) : null });
    at = next;
  }
  return legs;
}

/** The line along streets between two junctions, for showing where goods go. */
export const lineBetween = (sim: Sim, me: number, a: number, b: number): number[] => legsBetween(sim, me, a, b, 'van', 20)[0]?.points ?? [];

export function lineOf(edges: Edge[], from: number): number[] {
  const out: number[] = [];
  let at = from;
  for (const e of edges) {
    if (e.a === at) out.push(...e.points);
    else for (let i = e.points.length - 2; i >= 0; i -= 2) out.push(e.points[i], e.points[i + 1]);
    at = e.a === at ? e.b : e.a;
  }
  return out;
}
