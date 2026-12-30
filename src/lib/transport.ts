import { BALANCE } from '../data/balance.ts';
import { onFoot } from '../sim/sim.ts';
import type { Command, UnitKind } from '../sim/types.ts';
import type { TeamView, View, WorkerView } from '../sim/view.ts';
import { unitsText } from './describe.ts';
import { workerName } from './teams.ts';

export interface RideChoice {
  id: number;
  icon: UnitKind;
  name: string;
  detail: string;
  order: Extract<Command, { t: 'lift' }> | null;
}

/** Vans for a team, or teams for a van. Both pickers describe the same pairs; the host checks them again when the order arrives. */
export function rideChoices(view: View, selected: TeamView | WorkerView, loading: boolean): RideChoice[] {
  const teams = view.teams.filter((t) => t.owner === view.me && t.kinds.every(onFoot) && (loading || t.id === selected.id));
  const vans = view.workers.filter((w) => w.owner === view.me && w.kind === 'van' && (!loading || w.id === selected.id));
  return vans.flatMap((van) => teams.map((team): RideChoice => {
    const reason = team.ride ? 'Already travelling' : view.staff.find((w) => w.id === van.id)?.lift !== -1 ? 'Already assigned' : null;
    return {
      ...(loading ? { id: team.id, icon: team.kinds[0], name: unitsText(team.kinds) } : { id: van.id, icon: 'van', name: workerName(view, van) }),
      detail: reason ?? (loading ? `${Math.round(Math.hypot(team.x - van.x, team.y - van.y))} m away` : `${BALANCE.units.van.speed} m/s · ${van.load ? 'Has goods' : 'One team'}`),
      order: reason ? null : { t: 'lift', team: team.id, van: van.id },
    };
  }));
}
