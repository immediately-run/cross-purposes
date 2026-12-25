import type { TeamView, View } from '../sim/view.ts';

/** On its way, or in the middle of something. A team that only stands in a place it has dealt with is free. */
export function isBusy(view: View, team: TeamView): boolean {
  const orders = view.own.find((o) => o.id === team.id)?.orders ?? [];
  const [first] = orders;
  if (!first) return false;
  if (orders.length > 1 || first.t !== 'go' || first.site < 0 || team.inside !== first.site) return true;
  return view.sites[first.site].owner !== view.me && !view.mission.done.includes(first.site);
}
