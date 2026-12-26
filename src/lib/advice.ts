// What a helpful friend would say next, where they would point, and what they would do in your place.
// It knows no more than the player does.
import { BALANCE, TEAM_SIZE } from '../data/balance.ts';
import type { IconName } from '../data/icons.ts';
import { lookout, type City } from '../sim/city.ts';
import { canPay, onFoot, RATE } from '../sim/sim.ts';
import { seconds } from '../sim/missions.ts';
import { NEUTRAL, type Command, type Goods, type LinkKind, type UnitKind } from '../sim/types.ts';
import type { TeamView, View } from '../sim/view.ts';
import { plan } from '../ui/shadow.ts';
import { blocked, makerKind, makersOf, placesFor, priceAt, type Convertible } from './build.ts';
import { FACILITY, thePlace, UNIT } from './describe.ts';
import { isBusy } from './teams.ts';

export interface Advice {
  icon: IconName;
  text: string;
  /** Where to look on the map. */
  at?: { x: number; y: number };
  /** The site it is about, or -1. */
  site: number;
  /** The team that would go. */
  team: number;
  /** What "do it for me" sends; nothing when there is only waiting to do. */
  act: Command[];
}

const AN: Partial<Record<UnitKind, string>> = { rifles: 'rifles', breachers: 'breachers', armour: 'an armoured car', agent: 'an agent' };
const RESOURCE = ['money', 'food', 'fuel', 'metal'];

/** The next step for our own mission, or, with `spy`, towards finding out about that rival's. */
export function advise(view: View, city: City, spy = -1): Advice | null {
  const m = view.mission;
  const mine = view.teams.filter((t) => t.owner === view.me);
  const ownOf = (t: TeamView) => view.own.find((o) => o.id === t.id)!;
  const canRide = (t: TeamView) => !t.ride && t.kinds.every(onFoot) &&
    view.workers.some((w) => w.kind === 'van' && w.owner === view.me && view.staff.some((o) => o.id === w.id && o.lift < 0));
  const held = (i: number) => view.sites[i].owner === view.me;
  const all = view.sites.map((_, i) => i);
  const hq = all.find((i) => held(i) && view.sites[i].facility === 'hq') ?? -1;
  const heart = city.sites[hq >= 0 ? hq : m.sites[0]];
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  /** "2 minutes", for work of this mission. */
  const took = (what: 'search' | 'settle'): string => {
    const s = seconds(BALANCE, m.kind, what);
    return s < 90 ? `${s} seconds` : `about ${Math.round(s / 60)} minutes`;
  };
  const fighter = (t: TeamView) => !t.kinds.includes('head') && t.kinds.some((k) => k === 'rifles' || k === 'breachers' || k === 'armour');
  const taker = (t: TeamView) => fighter(t) && t.kinds.some((k) => onFoot(k));
  const busy = (t: TeamView) => isBusy(view, t);
  const squads = (t: TeamView) => t.kinds.filter((k) => k === 'rifles' || k === 'breachers' || k === 'armour').length;
  const going = (site: number, fit: (t: TeamView) => boolean) => mine.find((t) => fit(t) && ownOf(t).orders[0]?.t === 'go' && (ownOf(t).orders[0] as { site: number }).site === site);
  /** Enemies in a building; where nobody has looked, what buildings of its kind usually have. */
  const guards = (site: number): number => {
    if (view.sites[site].seen || held(site)) return view.teams.filter((t) => t.owner !== view.me && t.inside === site).reduce((n, t) => n + t.kinds.length, 0);
    const { kind } = city.sites[site];
    if (view.sites[site].owner !== NEUTRAL || view.tick / RATE > BALANCE.clock.curfew) return 1;
    if (m.kind === 'heist' && site === m.sites[0] && m.stage < 2) return BALANCE.missions.guards.heist ?? 0;
    return kind === 'police' || kind === 'gov' || kind === 'museum' ? 2 : 0;
  };
  const tip = (icon: IconName, text: string, site = -1, act: Command[] = [], team = -1): Advice => ({ icon, text, site, team, act, at: site >= 0 ? city.sites[site] : undefined });

  const hidden = (t: TeamView) => t.kinds.every((k) => k === 'agent');

  /** Send the team that suits best. */
  const send = (icon: IconName, site: number, text: string, fit: (t: TeamView) => boolean): Advice => {
    const under = going(site, fit);
    if (under) {
      const far = gap(under, city.sites[site]);
      if (far > 700 && canRide(under)) return tip('van', 'Long walk ahead. Select the team, tap Ride and choose a van to speed up the trip.', site, [{ t: 'lift', team: under.id }], under.id);
      return tip(icon, far > 40 ? `${text} Your team is on its way.` : `${text} Your team is at it.`, site, [], under.id);
    }
    const value = (t: TeamView) => gap(t, city.sites[site]) + (busy(t) ? 900 : 0) - squads(t) * 60;
    const [best] = mine.filter((t) => fit(t) && t.cargo === 0 && !(busy(t) && t.inside >= 0)).sort((a, b) => value(a) - value(b));
    return tip(icon, text, site, best ? [{ t: 'go', team: best.id, node: -1, site }] : [], best?.id);
  };

  const enough = (cost: Goods): boolean => canPay(view.goods, cost);
  const missing = (cost: Goods): string => (Object.keys(cost) as Array<keyof Goods>).filter((r) => view.goods[r] < cost[r]).join(' and ');

  /** Another building that gives goods; the kind we have least of first. */
  const gather = (text: string, kind?: string): Advice | null => {
    const count = (k: string) => all.filter((i) => held(i) && city.sites[i].kind === k && !view.sites[i].facility).length;
    const value = (i: number) => gap(city.sites[i], heart) + count(city.sites[i].kind) * 500;
    const [site] = all.filter((i) => view.sites[i].owner === NEUTRAL && !m.sites.includes(i) && (kind ? city.sites[i].kind === kind : RESOURCE.includes(city.sites[i].kind)) && !going(i, taker)).sort((a, b) => value(a) - value(b));
    if (site === undefined) return null;
    if (mine.some((t) => taker(t) && !busy(t) && t.cargo === 0)) return send(city.sites[site].kind, site, text, taker);
    return mine.filter(taker).length < 3 && !blocked(view, 'rifles') ? make('rifles', `${text} All your teams are busy, so you need another one.`) : null;
  };

  /** Giving this up would leave us without a source of its goods. */
  const last = (i: number): boolean => city.sites[i].kind in view.goods && all.filter((j) => held(j) && city.sites[j].kind === city.sites[i].kind && !view.sites[j].facility).length < 2;

  const turnInto = (facility: Convertible, why: string): Advice => {
    const name = FACILITY[facility].name.toLowerCase();
    const job = view.jobs.find((j) => j.facility === facility);
    if (job) return tip('crew', `A crew is making your ${name}: ${job.crew < 0 ? 'it is on its way' : `${job.left} s to go`}.`, job.site);
    const places = placesFor(view, city, facility);
    const site = places.find((i) => !last(i)) ?? places[0];
    if (site === undefined || last(site)) {
      const cheap = BALANCE.convert[facility].cheapIn;
      const value = (i: number) => gap(city.sites[i], heart) - (cheap.includes(city.sites[i].kind) ? 500 : 0) + guards(i) * 900;
      const [next] = all.filter((i) => view.sites[i].owner === NEUTRAL && (!RESOURCE.includes(city.sites[i].kind) || cheap.includes(city.sites[i].kind)) && !m.sites.includes(i)).sort((a, b) => value(a) - value(b));
      if (next !== undefined) return send(facility, next, `${why} Take ${thePlace(city, next)} first, to turn it into ${facility === 'barracks' ? '' : 'a '}${name}.`, taker);
    }
    const cost = priceAt(city, site, facility);
    const text = `${why} Tap ${thePlace(city, site)}, then Convert and choose ${name}.`;
    return enough(cost) ? tip(facility, text, site, [{ t: 'convert', site, facility }]) : tip(facility, `${text} It still needs more ${missing(cost)}.`, site);
  };

  const make = (unit: UnitKind, why: string): Advice => {
    const [site] = makersOf(view, unit);
    if (site === undefined) return turnInto(makerKind(unit) as Convertible, why);
    if (view.sites[site].queue.some((q) => q.unit === unit)) return tip(unit, `${why} ${UNIT[unit].many} are being made at your ${FACILITY[view.sites[site].facility!].name.toLowerCase()}.`, site);
    if (blocked(view, unit) && unit !== 'van' && unit !== 'crew') return make('lieutenant', 'You have no command points left. A lieutenant brings four more.');
    const text = `${why} Tap Build and choose ${AN[unit] ?? `a ${UNIT[unit].name.toLowerCase()}`}.`;
    const { cost } = BALANCE.units[unit];
    return enough(cost) ? tip(unit, text, site, [{ t: 'make', site, unit }]) : tip(unit, `${text} You still need more ${missing(cost)}.`, site);
  };

  /** Beat whoever guards a place, or first make soldiers for it. */
  const clear = (icon: IconName, site: number, text: string): Advice => {
    const need = Math.ceil(guards(site) * 1.3);
    const strong = mine.filter(fighter).sort((a, b) => squads(b) - squads(a))[0];
    if (!strong || squads(strong) < need) {
      const other = mine.filter((t) => fighter(t) && t !== strong && strong && !t.ride && !strong.ride && t.kinds.length + strong.kinds.length <= TEAM_SIZE).sort((a, b) => squads(b) - squads(a))[0];
      const why = `${guards(site)} guards are in ${thePlace(city, site)}.`;
      const joins = mine.find((t) => ownOf(t).orders[0]?.t === 'join');
      if (joins) return { ...tip('merge', `${why} Two of your teams are joining.`, -1, [], joins.id), at: joins };
      if (strong && other && squads(strong) + squads(other) >= need) return { ...tip('merge', `${why} Join two of your teams to be strong enough.`, -1, [{ t: 'merge', team: other.id, into: strong.id }], strong.id), at: strong };
      return make(makersOf(view, 'breachers').length > 0 && view.goods.metal >= 20 ? 'breachers' : 'rifles', `${why} You need more soldiers.`);
    }
    return send(icon, site, text, (t) => t === strong);
  };

  const track = (kind: LinkKind, a: number, b: number): Command => ({ t: 'link', kind, a: city.sites[a].node, b: city.sites[b].node });
  const running = (to: number) => view.routes.some((r) => r.kind === 'haul' && r.to === to);

  /** Keep the vans of a supply run busy. */
  const supply = (from: number, to: number): Advice | null => {
    if (!running(to)) return tip('route', `Your vans can now bring ${m.res} to ${thePlace(city, to)}. Start the supply run.`, to, [{ t: 'route', from, to }]);
    if (view.goods[m.res] < 60) {
      const more = gather(`You are short of ${m.res}. Take another place that gives it.`, m.res);
      if (more) return more;
    }
    if (view.vans[0] < Math.min(view.vans[1], 7)) return make('van', 'More vans carry more.');
    if (view.vans[1] < 8) return turnInto('depot', 'A depot lets you have four more vans.');
    const road = view.links.some((l) => l.kind === 'express' && l.owner === view.me) || view.jobs.some((j) => j.kind === 'link');
    if (!road && m.kind !== 'lifeline' && gap(city.sites[from], city.sites[to]) < BALANCE.links.express.max) {
      const preview = plan(city, view, 'express', city.sites[from].node, city.sites[to].node);
      if (typeof preview !== 'string' && view.goods.metal > preview.metal + 40) return tip('express', 'Vans go two and a half times as fast on an express road. Build one along the supply run.', to, [track('express', from, to)]);
    }
    return null;
  };

  const listen = (rival: number): Advice => {
    const { name } = view.players[rival];
    const head = view.teams.find((t) => t.owner === rival && t.kinds.includes('head'));
    const home = all.find((i) => view.sites[i].owner === rival && view.sites[i].facility === 'hq');
    const at = head ?? (home === undefined ? undefined : city.sites[home]);
    if (!at) return tip('agent', `Nobody knows where ${name}’s Head is now. Look for it, or take a telecom site: it hears whoever moves nearby.`);
    const agents = mine.filter(hidden).sort((a, b) => gap(a, at) - gap(b, at));
    if (agents.length === 0) return make('agent', `Only an agent gets close to ${name}’s Head unnoticed.`);
    if (gap(agents[0], at) <= BALANCE.intel.agent.range) return { ...tip('agent', `Your agent is listening in on ${name}. Keep it there, away from soldiers.`, -1, [], agents[0].id), at: agents[0] };
    const node = lookout(city, at.x, at.y);
    const sent = agents.find((t) => (ownOf(t).orders[0] as { node?: number } | undefined)?.node === node);
    if (sent) return { ...tip('agent', `Your agent is on its way to ${name}’s Head.`, -1, [], sent.id), at };
    const free = agents.find((t) => !busy(t)) ?? agents[0];
    return { ...tip('agent', `Send an agent close to ${name}’s Head to learn their mission.`, -1, [{ t: 'go', team: free.id, node, site: -1 }], free.id), at };
  };
  if (spy >= 0) return listen(spy);

  const aboard = mine.find((t) => (t.ride === 1 || t.ride === 2) && !ownOf(t).orders.length);
  if (aboard) return { ...tip('van', 'Your van needs a destination. Select the van or its team, then tap where to go.', -1, [], aboard.id), at: aboard };

  // ---- first of all something to live on
  const goods = view.routes.filter((r) => r.kind === 'gather').length;
  const moving = mine.filter((t) => taker(t) && busy(t));
  if (goods < 2 && m.stage < 2) {
    if (moving.length > 0) return { ...tip('rifles', 'They are on their way. Drag the map to look around. A building takes 10 seconds to take.'), at: moving[0], team: moving[0].id };
    const first = gather(goods === 0 ? 'Send your rifles to a building nearby that gives goods: tap the team, then the building.' : 'Yours. Vans now bring its goods home. Take another one, of a different kind.');
    if (first) return first;
  }
  if (m.stage < 2 && m.dropped < 0) {
    if (view.vans[0] < 4) return make('van', 'Another van brings in more goods.');
    if (mine.filter(taker).length < 2 && !blocked(view, 'rifles')) return make('rifles', 'With a second team you can do two things at once.');
    if (goods < 5 && moving.length === 0) {
      const more = gather('Take another building that gives goods.');
      if (more && more.act.length > 0) return more;
    }
  }

  // ---- then the mission
  const left = m.sites.slice(0, 3).filter((s) => !m.done.includes(s));
  if (m.dropped >= 0) {
    const at = city.nodes[m.dropped];
    const [near] = mine.filter((t) => !t.kinds.includes('head') && (m.kind !== 'heist' || t.kinds.includes('truck'))).sort((a, b) => gap(a, at) - gap(b, at));
    if (!near && m.kind === 'heist') return make('truck', 'The object lies in the street, and only a truck can carry it.');
    return { ...tip(m.kind === 'heist' ? 'object' : 'person', m.kind === 'heist' ? 'The object lies in the street. Send a truck to pick it up.' : 'Your contact is alone in the street. Send somebody to fetch them.', -1, near ? [{ t: 'go', team: near.id, node: m.dropped, site: -1 }] : [], near?.id), at };
  }
  const bring = (site: number, text: string, fit: (t: TeamView) => boolean): Advice => {
    const t = mine.find(fit);
    if (!t) return tip('target', text, site);
    if (t.inside === site) return tip('target', 'You’ve arrived. Hold this building and keep rivals away.', site, [], t.id);
    const sent = (ownOf(t).orders[0] as { site?: number } | undefined)?.site === site;
    const lift: Command[] = canRide(t) ? [{ t: 'lift', team: t.id }] : [];
    if (sent) return tip('target', `${text} ${lift.length > 0 ? 'Tap Ride and choose a van for a lift.' : 'They are on their way: guard them.'}`, site, lift, t.id);
    return tip('target', text, site, [{ t: 'go', team: t.id, node: -1, site }, ...lift], t.id);
  };
  const next = ((): Advice | null => {
    switch (m.kind) {
      case 'extraction': {
        if (m.stage === 2 && mine.some((t) => t.cargo > 0 && t.inside === m.sites[3])) return send('engage', m.sites[3], `Your contact waits for the ${city.words.leaves}. Bring soldiers to hold the ${city.words.stop} until it leaves.`, fighter);
        if (m.stage === 2) return bring(m.sites[3], `Bring your contact to ${thePlace(city, m.sites[3])}.`, (t) => t.cargo > 0);
        const agents = mine.filter(hidden);
        const free = agents.find((t) => !busy(t));
        const open = left.filter((s) => !going(s, hidden)).sort((a, b) => gap(city.sites[a], free ?? heart) - gap(city.sites[b], free ?? heart));
        if (free && open.length > 0) return send('agent', open[0], `Your contact is in one of three buildings. Agents get past the guards: search ${thePlace(city, open[0])}.`, (t) => t === free);
        if (agents.length < 2 && open.length > 0) return make('agent', agents.length === 0 ? 'Agents get past the guards of the places you must search.' : 'A second agent halves the search.');
        return tip('agent', `Your agents are searching. It takes ${took('search')} in each building.`, left.find((s) => going(s, hidden)) ?? left[0]);
      }
      case 'heist': {
        const [from, to] = m.sites;
        const truck = (t: TeamView) => t.kinds.includes('truck');
        if (m.stage === 2) return bring(to, `Drive the object to ${thePlace(city, to)}, and guard the truck on its way.`, (t) => t.cargo > 0);
        if (!mine.some(truck)) return make('truck', 'You need a truck for the object.');
        if (guards(from) > 0 || !view.sites[from].seen) return clear('engage', from, `Beat the guards in ${thePlace(city, from)}.`);
        return send('truck', from, `The guards are gone. Send the truck into ${thePlace(city, from)}.`, truck);
      }
      case 'data': {
        const telecom = m.sites[3];
        if (m.done.length >= 2) return held(telecom) ? send('data', telecom, 'Your data is going out. Keep soldiers in the telecom site until it is done.', fighter) : clear('comms', telecom, `Take ${thePlace(city, telecom)} to send your data.`);
        const agents = mine.filter(hidden);
        if (agents.length === 0) return make('agent', 'Only agents can copy the files.');
        const idle = agents.find((t) => !left.some((s) => going(s, (o) => o === t)));
        const [site] = left.filter((s) => !going(s, hidden)).sort((a, b) => gap(city.sites[a], heart) - gap(city.sites[b], heart));
        if (idle && site !== undefined) return send('agent', site, `Send an agent into ${thePlace(city, site)} to copy the files.`, (t) => t === idle);
        if (agents.length < 2 && site !== undefined && m.done.length === 0) return make('agent', 'A second agent can copy the other files at the same time.');
        if (!held(telecom)) return clear('comms', telecom, `While your agents work, take ${thePlace(city, telecom)}.`);
        return tip('agent', 'Your agents are copying the files. Keep others away from them.', left[0]);
      }
      case 'haul':
      case 'relocation': {
        const [goal] = m.sites;
        if (!held(goal)) return clear('target', goal, `Take ${thePlace(city, goal)}.`);
        if (m.kind === 'relocation' && m.stage === 2) return bring(goal, `Bring your Head to ${thePlace(city, goal)} and keep it there for ${took('settle')}.`, (t) => t.kinds.includes('head'));
        const next = hq >= 0 ? supply(hq, goal) : null;
        if (next) return next;
        break;
      }
      case 'lifeline': {
        const [a, b] = m.sites;
        for (const s of [a, b]) if (!held(s)) return clear('target', s, `Take ${thePlace(city, s)}, one end of your track.`);
        if (m.stage < 2) {
          if (view.jobs.some((j) => j.link === 'track' || j.link === 'tunnel')) return tip('crew', 'Your crew is laying the track.', a);
          const metal = (gap(city.sites[a], city.sites[b]) * 1.5 * BALANCE.links.track.metal) / 100;
          if (view.goods.metal < metal) return gather(`The track needs about ${Math.round(metal / 10) * 10} metal. Take another metalworks.`, 'metal') ?? tip('metal', 'Save up metal for the track.', a);
          return tip('track', 'Both ends are yours. Build the track between them.', a, [track('track', a, b)]);
        }
        const next = supply(a, b);
        if (next) return next;
        break;
      }
    }
    return null;
  })();
  const rich = view.goods.money > 260 && view.goods.food > 160;
  if (next && (next.act.length > 0 || !rich)) return next;
  // Nothing to do for the mission but wait: get stronger, and find out about the others.
  if (!all.some((i) => held(i) && view.sites[i].facility === 'barracks')) return turnInto('barracks', 'Barracks make soldiers faster, and breachers too. You will need them once everybody knows where your mission ends.');
  const dark = view.intel.find((i) => i.level < 3);
  const spying = dark && listen(dark.player);
  if (spying && (!next || spying.act.length > 0)) return spying;
  if (view.command[0] < view.command[1]) return make('rifles', 'You have goods to spare. More soldiers keep what is yours.');
  return next;
}
