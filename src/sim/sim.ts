// A running match: the city, the world and what can be worked out from the two.
import type { Balance } from '../data/balance.ts';
import { measure, type City, type Edge } from './city.ts';
import { NEUTRAL, type GameEvent, type Goods, type Mover, type Resource, type Team, type World } from './types.ts';

/** Steps of the simulation per second. */
export const RATE = 10;
export const STEP = 1 / RATE;

export const RESOURCES: Resource[] = ['money', 'food', 'fuel', 'metal'];

export interface Sim {
  city: City;
  bal: Balance;
  world: World;
  /** What happened since somebody last collected it. Not part of the world. */
  events: GameEvent[];
  net: Network;
  /** Vehicles on each street, renewed twice a second. */
  load: Float32Array;
  /** What each player can see right now, renewed twice a second. */
  sight: Sight[];
}

export interface Sight {
  teams: Set<number>;
  workers: Set<number>;
  sites: Uint8Array;
}

/** The ways through the city as they are now: streets plus what was built, minus what is cut. */
export interface Network {
  version: number;
  links: Edge[];
  linkAround: Map<number, number[]>;
  /** Owner of the road block on a street plus one, or 0. */
  blocked: Uint8Array;
  express: Uint8Array;
}

export function createSim(city: City, bal: Balance, world: World): Sim {
  const sim: Sim = {
    city, bal, world, events: [], load: new Float32Array(city.edges.length),
    net: { version: -1, links: [], linkAround: new Map(), blocked: new Uint8Array(0), express: new Uint8Array(0) },
    sight: world.players.map(() => ({ teams: new Set<number>(), workers: new Set<number>(), sites: new Uint8Array(city.sites.length) })),
  };
  refreshNetwork(sim);
  return sim;
}

export function refreshNetwork(sim: Sim): void {
  const { city, world } = sim;
  if (sim.net.version === world.network) return;
  const net: Network = {
    version: world.network, links: [], linkAround: new Map(),
    blocked: new Uint8Array(city.edges.length), express: new Uint8Array(city.edges.length),
  };
  world.links.forEach((l, i) => {
    const id = city.edges.length + i;
    const from = city.nodes[l.a];
    const to = city.nodes[l.b];
    const points = [from.x, from.y, ...l.points, to.x, to.y];
    net.links.push({ id, a: l.a, b: l.b, length: l.length, level: 1, bridge: 0, points, marks: measure(points), metro: false });
    if (l.hp <= 0) return;
    if (l.kind === 'block') for (const e of l.covers) net.blocked[e] = l.owner + 1;
    else if (l.kind === 'express') for (const e of l.covers) net.express[e] = 1;
    else {
      for (const n of [l.a, l.b]) net.linkAround.set(n, [...(net.linkAround.get(n) ?? []), id]);
    }
  });
  sim.net = net;
}

export const edgeOf = (sim: Sim, id: number): Edge =>
  id < sim.city.edges.length ? sim.city.edges[id] : sim.net.links[id - sim.city.edges.length];

/** The next number in [0, 1) of the match's own sequence. */
export function random(world: World): number {
  world.rng = (world.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(world.rng ^ (world.rng >>> 15), 1 | world.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const alive = (world: World, player: number): boolean => player !== NEUTRAL && world.players[player].out < 0;

export const seconds = (world: World): number => world.tick / RATE;

export const canPay = (have: Goods, cost: Goods): boolean => RESOURCES.every((r) => have[r] >= cost[r]);

export function pay(have: Goods, cost: Goods, times = -1): void {
  for (const r of RESOURCES) have[r] += times * cost[r];
}

export const scaled = (cost: Goods, by: number): Goods => ({
  money: Math.round(cost.money * by), food: Math.round(cost.food * by),
  fuel: Math.round(cost.fuel * by), metal: Math.round(cost.metal * by),
});

export const total = (g: Goods): number => g.money + g.food + g.fuel + g.metal;

export const tell = (sim: Sim, event: GameEvent): void => void sim.events.push(event);

export function tellAll(sim: Sim, event: GameEvent): void {
  sim.world.players.forEach((_, to) => sim.events.push({ ...event, to }));
}

/** On the metro: out of sight, and out of every fight. */
export const underground = (sim: Sim, m: Mover): boolean => m.edge >= 0 && m.edge < sim.city.edges.length && sim.city.edges[m.edge].metro;

export const teamById = (world: World, id: number): Team | undefined => world.teams.find((t) => t.id === id);

export const onFoot = (kind: string): boolean => kind !== 'armour' && kind !== 'truck' && kind !== 'van' && kind !== 'crew';

export const calmFor = (world: World, team: Team): number => (team.fought < 0 ? Infinity : (world.tick - team.fought) / RATE);

/** Agents alone pass for ordinary people, unless they were in a fight just now. */
export const undercover = (world: World, team: Team): boolean =>
  team.members.every((m) => m.kind === 'agent') && calmFor(world, team) > 10;

export function commandUsed(sim: Sim, player: number): number {
  let used = 0;
  for (const t of sim.world.teams) if (t.owner === player) for (const m of t.members) used += sim.bal.units[m.kind].command;
  for (const s of sim.world.sites) if (s.owner === player) for (const q of s.queue) used += sim.bal.units[q.unit].command;
  return used;
}

export function commandLimit(sim: Sim, player: number): number {
  let n = 0;
  for (const t of sim.world.teams) if (t.owner === player) for (const m of t.members) if (m.kind === 'lieutenant') n++;
  const { base, perLieutenant, max } = sim.bal.command;
  return Math.min(max, base + n * perLieutenant);
}
