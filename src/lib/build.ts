// Finds the right place for whatever a player wants to make, so that nobody has to know it.
import { BALANCE } from '../data/balance.ts';
import type { City } from '../sim/city.ts';
import { scaled } from '../sim/sim.ts';
import { NEUTRAL, type Facility, type Goods, type UnitKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';

export type Convertible = Exclude<Facility, 'hq'>;
export const FACILITIES = Object.keys(BALANCE.convert) as Convertible[];

const ours = (view: View, i: number): boolean => view.sites[i].owner === view.me;

/** Our buildings that make this unit, the one that is done first in front. */
export function makersOf(view: View, unit: UnitKind): number[] {
  const wait = (i: number) => view.sites[i].queue.reduce((n, q) => n + q.left, 0);
  return view.sites.flatMap((s, i) => (ours(view, i) && s.facility && BALANCE.makes[s.facility].includes(unit) && s.queue.length < 5 ? [i] : []))
    .sort((a, b) => wait(a) - wait(b));
}

/** What has to be there before this unit can be made. */
export const makerKind = (unit: UnitKind): Facility => (Object.keys(BALANCE.makes) as Facility[]).find((f) => BALANCE.makes[f].includes(unit))!;

/** Why this unit cannot be made now apart from its price, or null. */
export function blocked(view: View, unit: UnitKind): string | null {
  if (unit === 'van') return view.vans[0] >= view.vans[1] ? 'Needs a depot' : null;
  if (unit === 'crew') return view.crews[0] >= view.crews[1] ? 'Four at most' : null;
  const { command } = BALANCE.units[unit];
  return command > 0 && view.command[0] + command > view.command[1] ? 'Needs a lieutenant' : null;
}

export const isCheap = (city: City, site: number, facility: Convertible): boolean => BALANCE.convert[facility].cheapIn.includes(city.sites[site].kind);

export const priceAt = (city: City, site: number, facility: Convertible): Goods => scaled(BALANCE.convert[facility].cost, isCheap(city, site, facility) ? 0.5 : 1);

/** Our buildings that can become this facility, the best in front: half price first, and those that give goods last. */
export function placesFor(view: View, city: City, facility: Convertible): number[] {
  const home = view.sites.findIndex((s, i) => ours(view, i) && s.facility === 'hq');
  const value = (i: number): number => {
    const { x, y, kind } = city.sites[i];
    const far = home < 0 ? 0 : Math.hypot(x - city.sites[home].x, y - city.sites[home].y) / 2000;
    return (isCheap(city, i, facility) ? 1.5 : 0) - (kind in view.goods && !view.sites[i].facility ? 1 : 0) - (view.sites[i].facility ? 2 : 0) - far;
  };
  return view.sites.flatMap((s, i) => (ours(view, i) && s.facility !== 'hq' && s.facility !== facility && !view.mission.sites.includes(i) && !view.jobs.some((j) => j.site === i) ? [i] : []))
    .sort((a, b) => value(b) - value(a));
}

/** With nothing to convert: buildings worth taking for it, unguarded ones near home. */
export function takeFor(view: View, city: City, facility: Convertible): number[] {
  const home = view.sites.findIndex((s, i) => ours(view, i) && s.facility === 'hq');
  if (home < 0) return [];
  const far = (i: number) => Math.hypot(city.sites[i].x - city.sites[home].x, city.sites[i].y - city.sites[home].y) - (isCheap(city, i, facility) ? 300 : 0);
  return view.sites.flatMap((s, i) => (s.owner === NEUTRAL && !['police', 'gov', 'museum'].includes(city.sites[i].kind) && !view.mission.sites.includes(i) ? [i] : []))
    .sort((a, b) => far(a) - far(b)).slice(0, 4);
}
