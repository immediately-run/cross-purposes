import { BALANCE } from '../data/balance.ts';
import { onFoot } from '../sim/sim.ts';
import type { Command, UnitKind } from '../sim/types.ts';
import type { TeamView, View, WorkerView } from '../sim/view.ts';
import { unitsText } from './describe.ts';
import { truckSpace, workerName } from './teams.ts';

export interface RideChoice {
  id: number;
  icon: UnitKind;
  name: string;
  detail: string;
  order: Extract<Command, { t: 'lift' | 'pickup' }> | null;
}

/** Both pickers describe the same pairs. The host checks them again when the order arrives. */
export function rideChoices(view: View, selected: TeamView | WorkerView, loading: boolean): RideChoice[] {
  const teams = view.teams.filter((t) => t.owner === view.me);
  const vans = view.workers.filter((w) => w.owner === view.me && w.kind === 'van');
  const trucks = teams.filter((t) => t.kinds.includes('truck'));
  const riders = teams.filter((t) => t.kinds.every(onFoot));
  const options: RideChoice[] = [];
  for (const vehicle of [...vans, ...trucks]) {
    if (loading && vehicle.id !== selected.id) continue;
    const van = 'kind' in vehicle;
    const carrier = van ? 'van' : 'truck';
    const busy = van ? view.staff.find((w) => w.id === vehicle.id)?.lift !== -1 :
      view.own.find((t) => t.id === vehicle.id)?.orders.some((o) => o.t === 'join' && o.pickup);
    for (const party of riders) {
      if (!loading && party.id !== selected.id) continue;
      const size = party.kinds.length;
      const waiting = view.own.some((t) => t.orders.some((o) => o.t === 'join' && o.pickup && o.team === party.id));
      const reason = party.ride ? 'Already travelling' : waiting ? 'Waiting for a truck' : busy ? 'Already assigned' :
        !van && vehicle.cargo === 2 ? 'Carrying an object' :
        !van && (truckSpace(vehicle).free < size || (party.cargo && vehicle.cargo)) ? 'Not enough room' : null;
      const target = loading ? party : vehicle;
      options.push({
        id: target.id,
        icon: loading ? party.kinds[0] : carrier,
        name: loading ? unitsText(party.kinds) : van ? workerName(view, vehicle) : unitsText(vehicle.kinds),
        detail: reason ?? (loading ? `${Math.round(Math.hypot(party.x - vehicle.x, party.y - vehicle.y))} m away` :
          `${BALANCE.units[carrier].speed} m/s · ${van ? (vehicle.load ? 'Has goods' : 'One team') : `${truckSpace(vehicle).free} seats free`}`),
        order: reason ? null : van ? { t: 'lift', team: party.id, van: vehicle.id } :
          { t: 'pickup', team: vehicle.id, passenger: party.id },
      });
    }
  }
  return options;
}
