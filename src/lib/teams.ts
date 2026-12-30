import { UNIT } from './describe.ts';
import type { TeamView, View, WorkerView } from '../sim/view.ts';

/** On its way, or in the middle of something. A team that only stands in a place it has dealt with is free. */
export function isBusy(view: View, team: TeamView): boolean {
  if (team.ride > 0) return true;
  const orders = view.own.find((o) => o.id === team.id)?.orders ?? [];
  const [first] = orders;
  if (!first) return false;
  if (orders.length > 1 || first.t !== 'go' || first.site < 0 || team.inside !== first.site) return true;
  return view.sites[first.site].owner !== view.me && !view.contracts.some((c) => c.site === first.site);
}

export const healthOf = (team: TeamView): number =>
  Math.round(team.health.reduce((a, b) => a + b, 0) / team.health.length);

export const workerName = (view: View, worker: WorkerView): string => {
  const index = view.workers.filter((w) => w.owner === worker.owner && w.kind === worker.kind && w.id < worker.id).length;
  return `${UNIT[worker.kind].name} ${index + 1}`;
};
