// Everything the game says in words.
import { BALANCE } from '../data/balance.ts';
import { seconds } from '../sim/missions.ts';
import type { City } from '../sim/city.ts';
import { NEUTRAL, type Facility, type GameEvent, type Goods, type LinkKind, type Mission, type MissionKind, type Refusal, type Resource, type SiteKind, type UnitKind } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import type { SoundName } from './sound.ts';

export const GOODS: Record<Resource, string> = { money: 'Money', food: 'Food', fuel: 'Fuel', metal: 'Metal' };

export const SITE: Record<SiteKind, { name: string; about: string }> = {
  money: { name: 'Bank', about: 'Vans collect money here.' },
  food: { name: 'Market', about: 'Vans collect food here.' },
  fuel: { name: 'Fuel station', about: 'Vans collect fuel here. Half price as a garage.' },
  metal: { name: 'Metalworks', about: 'Vans collect metal here. Half price as a workshop.' },
  comms: { name: 'Telecom site', about: 'Shows you everybody who moves within 450 metres, and listens in on a rival’s Head there. Half price as a depot.' },
  police: { name: 'Police station', about: 'Guarded. Half price as barracks.' },
  museum: { name: 'Museum', about: 'Guarded.' },
  gov: { name: 'Government office', about: 'Guarded.' },
  hotel: { name: 'Hotel', about: 'Half price as a safe house.' },
  station: { name: '{Stop}', about: 'People ride from any {stop} to any other in 15 seconds, unless a rival holds it.' },
};

export const FACILITY: Record<Facility, { name: string; about: string }> = {
  hq: { name: 'Headquarters', about: 'Vans deliver here. Makes rifles, crews and vans.' },
  depot: { name: 'Depot', about: 'Another place to deliver to, and four more vans.' },
  barracks: { name: 'Barracks', about: 'Makes rifles and breachers.' },
  garage: { name: 'Garage', about: 'Makes armoured cars, trucks and vans.' },
  safehouse: { name: 'Safe house', about: 'Makes agents and lieutenants.' },
  workshop: { name: 'Workshop', about: 'Your crews work half as fast again.' },
};

export const UNIT: Record<UnitKind, { name: string; many: string; about: string }> = {
  rifles: { name: 'Rifles', many: 'Rifles', about: 'Take and hold buildings. Strong against breachers.' },
  breachers: { name: 'Breachers', many: 'Breachers', about: 'Strong against vehicles and people indoors. Take rivals’ buildings twice as fast, cut bridges and links.' },
  armour: { name: 'Armoured car', many: 'Armoured cars', about: 'Fast, strong against people. Cannot take buildings.' },
  agent: { name: 'Agent', many: 'Agents', about: 'Goes unseen. Finds out rivals’ missions, gets past guards and skims goods.' },
  lieutenant: { name: 'Lieutenant', many: 'Lieutenants', about: 'Four more command points, and teams near them fight harder.' },
  head: { name: 'Head', many: 'Heads', about: 'Teams near the Head fight a third harder, and things are made faster where it is. Lose it and you are out.' },
  truck: { name: 'Truck', many: 'Trucks', about: 'Carries three squads, or the object of a heist.' },
  crew: { name: 'Crew', many: 'Crews', about: 'Converts buildings, builds links, repairs bridges.' },
  van: { name: 'Van', many: 'Vans', about: 'Collects goods by itself, and carries teams.' },
};

export const LINK: Record<LinkKind, { name: string; about: string; start: string; end: string }> = {
  express: { name: 'Express road', about: 'Vehicles go two and a half times as fast. Everybody can use it.', start: 'Tap where the road starts.', end: 'Tap where it ends.' },
  tunnel: { name: 'Tunnel', about: 'A hidden short cut for your people and vans, even under the {water}.', start: 'Tap where the tunnel starts.', end: 'Tap where it comes out.' },
  track: { name: 'Track', about: 'The fastest way for your vans and people, between two buildings you hold.', start: 'Tap the building the track starts from.', end: 'Tap the building it goes to.' },
  pontoon: { name: 'Pontoon bridge', about: 'A new crossing of the {water} for everybody.', start: 'Tap one bank of the {water}.', end: 'Tap the other bank.' },
  block: { name: 'Road block', about: 'Closes a street to everybody else.', start: 'Tap a crossing.', end: 'Tap the next crossing along the street.' },
};

export const MISSION: Record<MissionKind, { name: string; brief: string; steps: [string, string, string] }> = {
  extraction: {
    name: 'Extraction',
    brief: 'Somebody you need is hidden in one of three buildings. Find them and get them out of the {place}.',
    steps: ['Search the marked buildings', 'Find the contact', 'Bring the contact to the {stop} and hold it until the {leaves} leaves'],
  },
  heist: {
    name: 'Heist',
    brief: 'A guarded museum holds something you want. Clear the guards, load it onto a truck and drive it to the drop-off.',
    steps: ['Make a truck', 'Clear the museum and load the object', 'Drive it to the drop-off'],
  },
  data: {
    name: 'Data theft',
    brief: 'Get agents into two of three buildings to copy what is there, then send it from a telecom site.',
    steps: ['Take the telecom site', 'Copy the files in two buildings', 'Hold the telecom site while it sends'],
  },
  haul: {
    name: 'Haul',
    brief: 'A buyer is waiting for a large shipment. Take the meeting place and supply it.',
    steps: ['Take the meeting place', 'Deliver the first part', 'Deliver the rest'],
  },
  relocation: {
    name: 'Relocation',
    brief: 'Your headquarters is no longer safe. Prepare a house across the {water} and move your Head there.',
    steps: ['Take the new house', 'Supply it', 'Bring the Head there and stay for a while'],
  },
  lifeline: {
    name: 'Lifeline',
    brief: 'Connect two buildings with your own track and prove that it works.',
    steps: ['Take both buildings', 'Build a track between them', 'Run loads along it'],
  },
};

/** How to get in the way of each mission, for somebody who has found out about it. */
export const FOIL: Record<MissionKind, string> = {
  extraction: 'Their contact has to leave by {leaves}: wait at the {stop} with soldiers.',
  heist: 'They need a truck, and breachers stop trucks. Get between the museum and the drop-off.',
  data: 'Everything goes out through one telecom site. Hold it, and they are stuck.',
  haul: 'Take the meeting place from them, or stop the vans on their way to it.',
  relocation: 'Their Head must cross the {water} to the new house. Take the house, or cut the bridge.',
  lifeline: 'Take one end of their track, or cut the track with breachers.',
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

export interface Step {
  text: string;
  /** Sites it is about. */
  sites: number[];
  /** A supply run that can be started right now. */
  supply?: { from: number; to: number };
}

/** What to do next for the mission, as concretely as the game can tell. */
export function nextStep(view: View, city: City): Step {
  const m = view.mission;
  const own = (s: number) => view.sites[s].owner === view.me;
  const name = (s: number) => thePlace(city, s);
  const mine = view.teams.filter((t) => t.owner === view.me);
  const has = (k: UnitKind) => mine.some((t) => (t.kinds as UnitKind[]).includes(k));
  const facility = (f: Facility) => view.sites.some((s) => s.owner === view.me && s.facility === f);
  const guards = (s: number) => view.teams.some((t) => t.owner === NEUTRAL && t.inside === s);
  const left = m.sites.slice(0, 3).filter((s) => !m.done.includes(s));
  const base = view.sites.findIndex((s) => s.owner === view.me && s.facility === 'hq');
  const running = (to: number) => view.routes.some((r) => r.kind === 'haul' && r.to === to);
  const make = (unit: UnitKind, from: Facility, then: Step): Step => {
    if (has(unit)) return then;
    if (facility(from)) return { text: `Make ${unit === 'agent' ? 'an agent' : 'a truck'} at your ${FACILITY[from].name.toLowerCase()}`, sites: view.sites.flatMap((s, i) => (s.owner === view.me && s.facility === from ? [i] : [])) };
    return { text: `Turn a building into a ${FACILITY[from].name.toLowerCase()}, to make ${unit === 'agent' ? 'agents' : 'a truck'}`, sites: m.sites };
  };
  switch (m.kind) {
    case 'extraction':
      if (m.dropped >= 0) return { text: 'Pick up the contact', sites: [] };
      if (m.stage === 2) {
        const waiting = mine.some((t) => t.cargo > 0 && t.inside === m.sites[3]);
        return { text: waiting ? `Hold ${name(m.sites[3])} until the ${city.words.leaves} leaves: ${Math.max(0, Math.ceil(seconds(BALANCE, 'extraction', 'board') - m.have))} s` : `Bring the contact to ${name(m.sites[3])}`, sites: [m.sites[3]] };
      }
      return { text: `Search the marked buildings: ${m.done.length} of 3 done`, sites: left };
    case 'heist':
      if (m.dropped >= 0) return { text: 'Pick up the object with a truck', sites: [] };
      if (m.stage === 2) return { text: `Drive the object to ${name(m.sites[1])}`, sites: [m.sites[1]] };
      return make('truck', 'garage', guards(m.sites[0]) || !view.sites[m.sites[0]].seen
        ? { text: `Clear the guards at ${name(m.sites[0])}`, sites: [m.sites[0]] }
        : { text: `Send the truck into ${name(m.sites[0])}`, sites: [m.sites[0]] });
    case 'data':
      if (m.stage === 2) {
        return own(m.sites[3])
          ? { text: `Hold ${name(m.sites[3])}: ${Math.max(0, Math.ceil(seconds(BALANCE, 'data', 'transmit') - m.have))} s to go`, sites: [m.sites[3]] }
          : { text: `Take back ${name(m.sites[3])}`, sites: [m.sites[3]] };
      }
      if (m.done.length >= 2) return { text: `Take ${name(m.sites[3])}`, sites: [m.sites[3]] };
      return make('agent', 'safehouse', { text: `Copy the files with an agent: ${m.done.length} of 2 done`, sites: left });
    case 'haul': {
      const [goal] = m.sites;
      if (!own(goal)) return { text: `Take ${name(goal)}`, sites: [goal] };
      const text = `Supply ${name(goal)} with ${m.res}: ${m.have} of ${m.need}`;
      return running(goal) || base < 0 ? { text, sites: [goal] } : { text: `Start supplying ${name(goal)} with ${m.res}`, sites: [goal], supply: { from: base, to: goal } };
    }
    case 'relocation': {
      const [goal] = m.sites;
      if (!own(goal)) return { text: `Take ${name(goal)}`, sites: [goal] };
      if (m.stage === 2) return { text: m.have > 0 ? `Stay there: ${Math.max(0, Math.ceil(seconds(BALANCE, 'relocation', 'settle') - m.have))} s to go` : `Bring your Head to ${name(goal)}`, sites: [goal] };
      const text = `Supply ${name(goal)} with ${m.res}: ${m.have} of ${m.need} loads`;
      return running(goal) || base < 0 ? { text, sites: [goal] } : { text: `Start supplying ${name(goal)} with ${m.res}`, sites: [goal], supply: { from: base, to: goal } };
    }
    case 'lifeline': {
      const [a, b] = m.sites;
      const missing = [a, b].filter((s) => !own(s));
      if (missing.length > 0) return { text: `Take ${name(missing[0])}`, sites: missing };
      if (m.stage < 2) {
        const busy = view.jobs.some((j) => j.link === 'track' || j.link === 'tunnel');
        return { text: busy ? 'Wait for the track to be finished' : 'Build a track between the two buildings', sites: [a, b] };
      }
      return running(b) ? { text: `Run ${m.res} along the track: ${m.have} of ${m.need} loads`, sites: [a, b] } : { text: `Start running ${m.res} along the track`, sites: [a, b], supply: { from: a, to: b } };
    }
  }
}

export const REFUSAL: Record<Refusal, string> = {
  cost: 'Not enough goods', command: 'No command points left. A lieutenant brings four more', teams: 'All six teams are full',
  depots: 'No room for more vans. A depot brings four more', crew: 'Four crews is the most you can have', path: 'There is no way there',
  vans: 'No available van. Pick a free van or build one at headquarters.',
  pickup: 'Pickup cancelled. Choose a team on foot that fits in the truck.',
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
    case 'short':
      return { text: 'Deliveries are coming in short. Somebody is skimming', tone: 'bad' };
    case 'tapped':
      return view.sites[e.site].owner === view.me
        ? { text: `Found and removed a skimmer at ${thePlace(city, e.site)}`, tone: 'good', sound: 'taken', at: site(e.site) }
        : { text: `Your agent now skims ${thePlace(city, e.site)}`, tone: 'good', sound: 'taken', at: site(e.site) };
    case 'loot':
      return { text: `Captured ${e.amount} ${RES(e.res)}`, tone: 'good' };
    case 'stage':
      return { text: e.stage === 2 ? 'Last step. Everybody now knows where' : 'Mission: next step', tone: 'good', sound: 'stage', loud: true };
    case 'searched':
      return { text: e.found ? 'Found what you came for' : 'Nobody here. Try the next building', tone: e.found ? 'good' : 'plain', at: site(e.site), loud: true };
    case 'dropped':
      return { text: view.mission.kind === 'heist' ? 'The object was dropped' : 'The contact was left behind', tone: 'bad', sound: 'lost', at: e, loud: true };
    case 'alarm':
      return e.player === view.me ? null : { text: `${who(e.player)} is close to finishing at ${thePlace(city, e.site)}`, tone: 'bad', sound: 'alarm', at: site(e.site), loud: true };
    case 'out':
      return { text: e.player === view.me ? 'Your Head is gone' : `${who(e.player)} is out`, tone: e.player === view.me ? 'bad' : 'good', sound: 'lost', loud: true };
    case 'curfew':
      return { text: 'Curfew. Guards leave, every goal is public, and mission work counts double', tone: 'plain', sound: 'alarm', loud: true };
    case 'intel': {
      const about = view.intel.find((i) => i.player === e.player);
      const text = e.level === 1 && about?.kind ? `${who(e.player)}’s mission: ${MISSION[about.kind].name.toLowerCase()}` : e.level === 2 ? `You know where ${who(e.player)}’s mission takes place` : `You can now follow ${who(e.player)}’s mission live`;
      return { text, tone: 'good', sound: 'stage', at: about?.sites[0] === undefined ? undefined : site(about.sites[0]), loud: true };
    }
    case 'overheard':
      return { text: `${['', 'Somebody has found out what your mission is', 'Somebody knows where your mission takes place', 'Somebody follows every step of your mission'][e.level]}. Look for an agent near your Head`, tone: 'bad', sound: 'alarm', loud: true };
    case 'ping':
      return { text: e.player === view.me ? 'Pointed out to everybody' : `${who(e.player)} points here`, tone: 'plain', sound: 'ping', at: e };
    case 'refused':
      return { text: REFUSAL[e.why], tone: 'bad', sound: 'no' };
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

export function progressText(m: Mission): string {
  return `${Math.round(m.progress * 100)}%`;
}
