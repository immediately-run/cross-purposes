// Everything the game says in words.
import { BALANCE } from '../data/balance.ts';
import type { City } from '../sim/city.ts';
import { NEUTRAL, type Contract, type Facility, type GameEvent, type Goods, type LinkKind, type Refusal, type Resource, type SiteKind, type UnitKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import type { SoundName } from './sound.ts';

export const GOODS: Record<Resource, string> = { money: 'Money', food: 'Food', fuel: 'Fuel', metal: 'Metal' };

export const SITE: Record<SiteKind, { name: string; about: string }> = {
  money: { name: 'Bank', about: 'Vans collect money here.' },
  food: { name: 'Market', about: 'Vans collect food here.' },
  fuel: { name: 'Fuel station', about: 'Vans collect fuel here. Half price as a garage.' },
  metal: { name: 'Metalworks', about: 'Vans collect metal here. Half price as a workshop.' },
  comms: { name: 'Telecom site', about: 'Shows you everybody who moves within 450 metres, walls or not. Half price as a depot.' },
  police: { name: 'Police station', about: 'Half price as barracks.' },
  museum: { name: 'Museum', about: 'Belongs to everybody: nobody can take it, but contracts are posted here.' },
  gov: { name: 'Public office', about: 'Belongs to everybody: nobody can take it, but contracts are posted here.' },
  hotel: { name: 'Hotel', about: 'Half price as a depot.' },
  station: { name: '{Stop}', about: 'People ride from any {stop} to any other in 15 seconds, unless a rival holds it.' },
};

export const FACILITY: Record<Facility, { name: string; about: string }> = {
  hq: { name: 'Headquarters', about: 'Goods come in and go out here. Makes rifles, crews and vans. Nobody can take it.' },
  depot: { name: 'Depot', about: 'Goods come in and go out here too: put one near a contract. Makes vans and trucks, and lets you have six more.' },
  barracks: { name: 'Barracks', about: 'Makes rifles and breachers.' },
  garage: { name: 'Garage', about: 'Makes armoured cars and vans.' },
  workshop: { name: 'Workshop', about: 'Your crews work half as fast again.' },
};

export const UNIT: Record<UnitKind, { name: string; many: string; about: string }> = {
  rifles: { name: 'Rifles', many: 'Rifles', about: 'Take buildings, guard your vans, stop those of others. Strong against breachers.' },
  breachers: { name: 'Breachers', many: 'Breachers', about: 'Strong against vehicles and people indoors. Take rivals’ buildings twice as fast, cut bridges and links.' },
  armour: { name: 'Armoured car', many: 'Armoured cars', about: 'Fast, strong against people. Cannot take buildings.' },
  head: { name: 'Head', many: 'Heads', about: 'Teams near the Head fight a third harder, and things are made faster where it is. If you lose it, the next one needs 90 seconds.' },
  truck: { name: 'Truck', many: 'Trucks', about: 'Carries as much as three vans, but only by road, and slower.' },
  crew: { name: 'Crew', many: 'Crews', about: 'Converts buildings, builds links, repairs bridges.' },
  van: { name: 'Van', many: 'Vans', about: 'Collects goods and supplies contracts by itself, and carries teams.' },
};

export const LINK: Record<LinkKind, { name: string; about: string; start: string; end: string }> = {
  express: { name: 'Express road', about: 'Vehicles go two and a half times as fast. Everybody can use it.', start: 'Tap where the road starts.', end: 'Tap where it ends.' },
  tunnel: { name: 'Tunnel', about: 'A hidden short cut for your people and vans, even under the {water}.', start: 'Tap where the tunnel starts.', end: 'Tap where it comes out.' },
  track: { name: 'Track', about: 'The fastest way for your vans and people, between two buildings you hold.', start: 'Tap the building the track starts from.', end: 'Tap the building it goes to.' },
  pontoon: { name: 'Pontoon bridge', about: 'A new crossing of the {water} for everybody.', start: 'Tap one bank of the {water}.', end: 'Tap the other bank.' },
  block: { name: 'Road block', about: 'Closes a street to everybody else.', start: 'Tap a crossing.', end: 'Tap the next crossing along the street.' },
};

export function siteName(city: City, id: number): string {
  const { kind, name } = city.sites[id];
  if (kind === 'station') return /pályaudvar/.test(name) ? name : `${name} ${city.words.stop}`;
  return name ? `${SITE[kind].name}, ${name}` : SITE[kind].name;
}

/** The same in the middle of a sentence: "the bank in Fő utca". */
export function thePlace(city: City, id: number): string {
  const { kind, name } = city.sites[id];
  if (kind === 'station') return siteName(city, id);
  return name ? `the ${SITE[kind].name.toLowerCase()} in ${name}` : `the ${SITE[kind].name.toLowerCase()}`;
}

const mins = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const clock = (tick: number): string => mins(tick / 10);

/** "160 food" */
export const orderText = (c: Contract): string => `${c.need} ${RES(c.res)}`;
export const pointsText = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

export const REFUSAL: Record<Refusal, string> = {
  cost: 'Not enough goods', command: `${BALANCE.command} command points is the most you can have`, teams: 'All six teams are full',
  depots: `No room for more vans. A depot brings ${BALANCE.economy.vansPerDepot} more`, crew: 'Four crews is the most you can have', path: 'There is no way there',
  vans: 'No available van. Pick a free van or build one at headquarters.',
  place: 'That does not work there', length: 'That is too far', busy: 'Already being done',
};

export interface News {
  text: string;
  tone: 'good' | 'bad' | 'plain';
  sound?: SoundName;
  /** Where on the map, if anywhere. */
  at?: { x: number; y: number };
  /** Worth interrupting something else for. */
  loud?: boolean;
}

const RES = (r: Resource): string => GOODS[r].toLowerCase();

export function describe(e: GameEvent, view: View, city: City): News | null {
  const site = (id: number) => ({ x: city.sites[id].x, y: city.sites[id].y });
  const who = (p: number) => (p === view.me ? 'You' : view.players[p]?.name ?? 'Somebody');
  switch (e.t) {
    case 'taken':
      return { text: `${siteName(city, e.site)} is yours`, tone: 'good', sound: 'taken', at: site(e.site) };
    case 'lost':
      return { text: `${who(e.by)} took ${thePlace(city, e.site)}`, tone: 'bad', sound: 'lost', at: site(e.site), loud: true };
    case 'attack':
      return { text: 'You are under attack', tone: 'bad', sound: 'attack', at: e };
    case 'killed':
      if (e.owner === view.me) return { text: `Lost: ${UNIT[e.unit].name.toLowerCase()}`, tone: 'bad', at: e };
      return e.owner === NEUTRAL ? null : { text: `${who(e.owner)} lost ${UNIT[e.unit].name.toLowerCase()}`, tone: 'good', at: e };
    case 'made':
      return { text: `${UNIT[e.unit].name} ready`, tone: 'plain', sound: 'made', at: site(e.site) };
    case 'converted':
      return { text: `${FACILITY[view.sites[e.site].facility ?? 'depot'].name} ready`, tone: 'good', sound: 'built', at: site(e.site) };
    case 'built':
      return { text: `${LINK[e.kind].name} finished`, tone: 'good', sound: 'built', at: city.nodes[e.node] };
    case 'cut':
      return { text: e.bridge ? `${city.file.bridges[e.bridge - 1]} is cut` : 'A link has been cut', tone: 'bad', sound: 'lost', at: city.nodes[e.node], loud: true };
    case 'loot':
      return { text: `Captured ${e.amount} ${RES(e.res)}`, tone: 'good' };
    case 'posted': {
      const c = view.contracts.find((x) => x.site === e.site);
      return c ? { text: `New contract: ${orderText(c)} to ${thePlace(city, e.site)}, ${pointsText(c.worth)}`, tone: 'plain', sound: 'stage', at: site(e.site), loud: true } : null;
    }
    case 'close':
      return e.player === view.me
        ? { text: `Nearly there: ${thePlace(city, e.site)}`, tone: 'good', at: site(e.site) }
        : { text: `${who(e.player)} will soon have ${thePlace(city, e.site)}`, tone: 'bad', sound: 'alarm', at: site(e.site), loud: true };
    case 'won': {
      const c = view.contracts.find((x) => x.site === e.site);
      const back = c && c.have[view.me] > 0 && e.player !== view.me ? `. Your ${c.have[view.me]} ${RES(c.res)} came back` : '';
      if (e.player < 0) return { text: `Nobody got ${thePlace(city, e.site)}${back}`, tone: 'plain', at: site(e.site), loud: true };
      return e.player === view.me
        ? { text: `Contract done: ${pointsText(e.worth)} for you`, tone: 'good', sound: 'stage', at: site(e.site), loud: true }
        : { text: `${pointsText(e.worth)} for ${who(e.player)}${back}`, tone: 'bad', sound: 'lost', at: site(e.site), loud: true };
    }
    case 'headless':
      return { text: e.player === view.me ? `Your Head is gone. The next one comes in ${BALANCE.headBack} seconds` : `${who(e.player)} lost their Head for a while`, tone: e.player === view.me ? 'bad' : 'good', sound: 'lost', loud: true };
    case 'back':
      return { text: 'You have a new Head at headquarters', tone: 'good', sound: 'made', at: site(e.site) };
    case 'ping':
      return { text: e.player === view.me ? 'Pointed out to everybody' : `${who(e.player)} points here`, tone: 'plain', sound: 'ping', at: e };
    case 'refused':
      return { text: REFUSAL[e.why], tone: 'bad', sound: 'no' };
    // The bar at the top shows it.
    case 'opened':
    case 'over':
      return null;
  }
}

/** "3 Rifles, Truck" */
export function unitsText(kinds: UnitKind[]): string {
  return [...new Set(kinds)].map((k) => {
    const n = kinds.filter((x) => x === k).length;
    return n > 1 ? `${n} ${UNIT[k].many}` : UNIT[k].name;
  }).join(', ');
}

export const costText = (g: Goods): string =>
  (Object.keys(GOODS) as Resource[]).filter((r) => g[r] > 0).map((r) => `${g[r]} ${RES(r)}`).join(', ');
