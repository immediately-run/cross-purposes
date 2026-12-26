import { BALANCE } from '../src/data/balance.ts';
import type { City } from '../src/sim/city.ts';
import { deal } from '../src/sim/dealer.ts';
import type { Sim } from '../src/sim/sim.ts';
import { step } from '../src/sim/step.ts';
import type { MissionKind, Team } from '../src/sim/types.ts';
import { cityOf } from '../tools/balance/play.ts';

export const city: City = cityOf('budapest');

export const match = (seed = 1, missions: MissionKind[] = ['haul', 'data'], players = 2): Sim =>
  deal(city, BALANCE, seed, Array.from({ length: players }, (_, i) => `P${i}`), missions);

export function run(sim: Sim, seconds: number, until: () => boolean = () => false): void {
  for (let i = 0; i < seconds * 10 && !until(); i++) step(sim);
}

export const teamOf = (sim: Sim, player: number, kind: string): Team => sim.world.teams.find((t) => t.owner === player && t.members.some((m) => m.kind === kind))!;

/** Put a team somewhere without the walk. */
export function put(_sim: Sim, t: Team, site: number): void {
  const { node } = city.sites[site];
  Object.assign(t, { node, edge: -1, along: 0, path: [], x: city.nodes[node].x, y: city.nodes[node].y, inside: site, orders: [] });
}
