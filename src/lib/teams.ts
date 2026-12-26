import { TEAM_SIZE, TRUCK_SEATS } from '../data/balance.ts';
import { onFoot } from '../sim/sim.ts';
import type { TeamView, View, WorkerView } from '../sim/view.ts';

/** On its way, or in the middle of something. A team that only stands in a place it has dealt with is free. */
export function isBusy(view: View, team: TeamView): boolean {
  if (team.ride > 0) return true;
  const orders = view.own.find((o) => o.id === team.id)?.orders ?? [];
  const [first] = orders;
  if (!first) return false;
  if (orders.length > 1 || first.t !== 'go' || first.site < 0 || team.inside !== first.site) return true;
  return view.sites[first.site].owner !== view.me && !view.mission.done.includes(first.site);
}

export const healthOf = (team: TeamView): number =>
  Math.round(team.health.reduce((a, b) => a + b, 0) / team.health.length);

export const workerName = (view: View, worker: WorkerView): string => {
  const index = view.workers.filter((w) => w.owner === worker.owner && w.kind === worker.kind && w.id < worker.id).length;
  return `${worker.kind === 'van' ? 'Van' : 'Crew'} ${index + 1}`;
};

export function truckSpace({ kinds, cargo }: Pick<TeamView, 'kinds' | 'cargo'>) {
  const seats = kinds.filter((k) => k === 'truck').length * TRUCK_SEATS;
  const passengers = kinds.flatMap((k, i) => onFoot(k) ? [i] : []);
  const free = cargo === 2 ? 0 : Math.min(seats - passengers.length, TEAM_SIZE - kinds.length);
  return { seats, passengers, free };
}
