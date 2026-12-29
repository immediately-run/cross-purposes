// New teams and workers, and small questions about them that both orders and time ask.
import { TEAM_SIZE, type Balance } from '../data/balance.ts';
import type { Sim } from './sim.ts';
import type { Member, PoolUnit, Resource, Team, Worker } from './types.ts';

export const isResource = (kind: string): kind is Resource => kind === 'money' || kind === 'food' || kind === 'fuel' || kind === 'metal';

export const fits = (t: Team, into: Team): boolean =>
  into !== t && into.owner === t.owner && into.members.length + t.members.length <= TEAM_SIZE;

/** What one van or truck takes of these goods. */
export const capacity = (bal: Balance, kind: PoolUnit, res: Resource): number =>
  kind === 'crew' ? 0 : bal.economy.load[kind] * (res === 'money' ? bal.economy.cash : 1);

export function newTeam(sim: Sim, owner: number, node: number, members: Member[]): Team {
  const { x, y } = sim.city.nodes[node];
  const quiet = members.some((m) => m.kind === 'head');
  const team: Team = {
    id: sim.world.nextId++, owner, x, y, node, edge: -1, along: 0, path: [], members, stance: quiet ? 'quiet' : 'engage',
    orders: [], inside: -1, work: 0, fought: -1, led: false, van: -1, aboard: false,
  };
  sim.world.teams.push(team);
  return team;
}

export const newWorker = (sim: Sim, owner: number, node: number, kind: PoolUnit): Worker => {
  const { x, y } = sim.city.nodes[node];
  const w: Worker = {
    id: sim.world.nextId++, owner, x, y, node, edge: -1, along: 0, path: [], kind, hp: sim.bal.units[kind].hp,
    state: 'idle', task: -1, timer: 0, load: 0, res: 'money', post: -1, only: -1, lift: -1,
  };
  sim.world.workers.push(w);
  return w;
};
