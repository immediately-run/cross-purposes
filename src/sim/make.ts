// New teams and workers, and small questions about them that both orders and time ask.
import { TEAM_SIZE, TRUCK_SEATS } from '../data/balance.ts';
import { onFoot, type Sim } from './sim.ts';
import type { Member, Resource, Team, Worker } from './types.ts';

export const isResource = (kind: string): kind is Resource => kind === 'money' || kind === 'food' || kind === 'fuel' || kind === 'metal';

export const fits = (t: Team, into: Team): boolean =>
  into !== t && into.owner === t.owner && into.members.length + t.members.length <= TEAM_SIZE && !(into.cargo && t.cargo);

export function canPickUp(truck: Team, party: Team): boolean {
  if (!fits(truck, party) || truck.van >= 0 || party.van >= 0 || truck.cargo?.kind === 'object') return false;
  const seats = truck.members.filter((m) => m.kind === 'truck').length * TRUCK_SEATS;
  return party.members.every((m) => onFoot(m.kind)) &&
    truck.members.filter((m) => onFoot(m.kind)).length + party.members.length <= seats;
}

export function newTeam(sim: Sim, owner: number, node: number, members: Member[]): Team {
  const { x, y } = sim.city.nodes[node];
  const quiet = members.every((m) => m.kind === 'agent') || members.some((m) => m.kind === 'head');
  const team: Team = {
    id: sim.world.nextId++, owner, x, y, node, edge: -1, along: 0, path: [], members, stance: quiet ? 'quiet' : 'engage',
    orders: [], inside: -1, work: 0, cargo: null, fought: -1, led: 0, van: -1, aboard: false,
  };
  sim.world.teams.push(team);
  return team;
}

export const newWorker = (sim: Sim, owner: number, node: number, kind: 'crew' | 'van'): Worker => {
  const { x, y } = sim.city.nodes[node];
  const w: Worker = {
    id: sim.world.nextId++, owner, x, y, node, edge: -1, along: 0, path: [], kind, hp: sim.bal.units[kind].hp,
    state: 'idle', task: -1, timer: 0, load: 0, res: 'money', post: -1, only: -1, lift: -1,
  };
  sim.world.workers.push(w);
  return w;
};
