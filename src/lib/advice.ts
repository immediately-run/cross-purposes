// What a helpful friend would say next, where they would point, and what they would do in your place.
// It knows no more than the player does.
import { BALANCE, TEAM_SIZE } from '../data/balance.ts';
import type { IconName } from '../data/icons.ts';
import { isPublic, type City } from '../sim/city.ts';
import { canPay, onFoot } from '../sim/sim.ts';
import { NEUTRAL, type Command, type Contract, type Goods, type Resource, type UnitKind } from '../sim/types.ts';
import type { TeamView, View } from '../sim/view.ts';
import { plan } from '../ui/shadow.ts';
import { blocked, makerKind, makersOf, placesFor, priceAt, type Convertible } from './build.ts';
import { FACILITY, orderText, pointsText, thePlace, UNIT } from './describe.ts';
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

const AN: Partial<Record<UnitKind, string>> = { rifles: 'rifles', breachers: 'breachers', armour: 'an armoured car' };
const RESOURCE = ['money', 'food', 'fuel', 'metal'];

export function advise(view: View, city: City): Advice | null {
  const mine = view.teams.filter((t) => t.owner === view.me);
  const ownOf = (t: TeamView) => view.own.find((o) => o.id === t.id)!;
  const held = (i: number) => view.sites[i].owner === view.me;
  const all = view.sites.map((_, i) => i);
  const hq = all.find((i) => held(i) && view.sites[i].facility === 'hq')!;
  const heart = city.sites[hq];
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const squads = (t: TeamView) => t.kinds.filter((k) => k !== 'head').length;
  const fighter = (t: TeamView) => !t.kinds.includes('head');
  const taker = (t: TeamView) => fighter(t) && t.kinds.some(onFoot);
  const busy = (t: TeamView) => isBusy(view, t);
  const contractOf = (site: number) => view.contracts.find((c) => c.site === site);
  /** Stays at a contract that still runs. */
  const guarding = (t: TeamView) => t.inside >= 0 && (contractOf(t.inside)?.closed ?? 0) < 0;
  const free = (t: TeamView) => taker(t) && !busy(t) && !guarding(t);
  const headed = (t: TeamView, site: number) => {
    const o = ownOf(t).orders[0];
    return o?.t === 'go' && o.site === site;
  };
  const going = (site: number, fit: (t: TeamView) => boolean) => mine.find((t) => fit(t) && headed(t, site));
  const tip = (icon: IconName, text: string, site = -1, act: Command[] = [], team = -1): Advice => ({ icon, text, site, team, act, at: site >= 0 ? city.sites[site] : undefined });

  /** Send the team that suits best. */
  const send = (icon: IconName, site: number, text: string, fit: (t: TeamView) => boolean): Advice => {
    const under = going(site, fit);
    if (under) return tip(icon, gap(under, city.sites[site]) > 40 ? `${text} Your team is on its way.` : `${text} Your team is at it.`, site, [], under.id);
    const value = (t: TeamView) => gap(t, city.sites[site]) + (busy(t) ? 900 : 0) + (guarding(t) ? 1500 : 0) - squads(t) * 60;
    const [best] = mine.filter((t) => fit(t) && !(busy(t) && t.inside >= 0)).sort((a, b) => value(a) - value(b));
    return tip(icon, text, site, best ? [{ t: 'go', team: best.id, node: -1, site }] : [], best?.id);
  };

  const enough = (cost: Goods): boolean => canPay(view.goods, cost);
  const missing = (cost: Goods): string => (Object.keys(cost) as Resource[]).filter((r) => view.goods[r] < cost[r]).join(' and ');

  /** Another building that gives goods; the kind we have least of first. */
  const gather = (text: string, kind?: string): Advice | null => {
    const count = (k: string) => all.filter((i) => held(i) && city.sites[i].kind === k && !view.sites[i].facility).length;
    const value = (i: number) => gap(city.sites[i], heart) + count(city.sites[i].kind) * 500;
    const [site] = all.filter((i) => view.sites[i].owner === NEUTRAL && (kind ? city.sites[i].kind === kind : RESOURCE.includes(city.sites[i].kind)) && !going(i, taker)).sort((a, b) => value(a) - value(b));
    if (site === undefined) return null;
    if (mine.some(free)) return send(city.sites[site].kind, site, text, free);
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
      const value = (i: number) => gap(city.sites[i], heart) - (cheap.includes(city.sites[i].kind) ? 500 : 0);
      const [next] = all.filter((i) => view.sites[i].owner === NEUTRAL && !isPublic(city.sites[i].kind) && (!RESOURCE.includes(city.sites[i].kind) || cheap.includes(city.sites[i].kind))).sort((a, b) => value(a) - value(b));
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
    const text = `${why} Tap Build and choose ${AN[unit] ?? `a ${UNIT[unit].name.toLowerCase()}`}.`;
    const { cost } = BALANCE.units[unit];
    return enough(cost) ? tip(unit, text, site, [{ t: 'make', site, unit }]) : tip(unit, `${text} You still need more ${missing(cost)}.`, site);
  };

  const aboard = mine.find((t) => (t.ride === 1 || t.ride === 2) && !ownOf(t).orders.length);
  if (aboard) return { ...tip('van', 'Your van needs a destination. Select the van or its team, then tap where to go.', -1, [], aboard.id), at: aboard };

  // ---- first of all something to live on
  const sources = view.routes.filter((r) => r.kind === 'gather').length;
  const moving = mine.filter((t) => taker(t) && busy(t));
  const running = view.contracts.filter((c) => c.closed < 0);
  const supplied = (c: Contract) => view.routes.some((r) => r.kind === 'haul' && r.to === c.site);
  const waits = running.some((c) => view.tick >= c.opens && !supplied(c)) && sources > 0;
  if (sources < 2 && !waits) {
    if (moving.length > 0 && !mine.some(free)) return { ...tip('rifles', 'They are on their way. Drag the map to look around. A building takes 10 seconds to take.'), at: moving[0], team: moving[0].id };
    const first = gather(sources === 0 ? 'Send your rifles to a building nearby that gives goods: tap the team, then the building.' : 'Yours. Vans now bring its goods home. Take another one, of a different kind.');
    if (first) return first;
  }

  // ---- then the contracts
  const open = running.filter((c) => view.tick >= c.opens).sort((a, b) => b.worth * 500 - gap(city.sites[b.site], heart) - a.worth * 500 + gap(city.sites[a.site], heart));
  const ours = open.filter(supplied);
  const rivals = (c: Contract) => view.teams.filter((t) => t.owner !== view.me && t.inside === c.site).reduce((n, t) => n + squads(t), 0);
  const [next] = open.filter((c) => !supplied(c));
  if (next && ours.length < 2) {
    return tip('haul', `${thePlace(city, next.site).replace(/^t/, 'T')} needs ${orderText(next)}, for ${pointsText(next.worth)}. Tap it at the top, then Supply. Your vans do the rest.`, next.site, [{ t: 'supply', site: next.site, on: true }]);
  }
  // Rivals at the door of a contract shoot whatever comes.
  const taken = ours.find((c) => rivals(c) > 0);
  if (taken) {
    const need = Math.ceil(rivals(taken) * 1.4);
    const [strong, other] = mine.filter((t) => fighter(t) && !t.ride).sort((a, b) => squads(b) - squads(a));
    const why = `Rivals are inside ${thePlace(city, taken.site)} and shoot at your vans.`;
    if (strong && squads(strong) >= need) return send('engage', taken.site, `${why} Drive them out.`, (t) => t === strong);
    const joins = mine.find((t) => ownOf(t).orders[0]?.t === 'join');
    if (joins) return { ...tip('merge', `${why} Two of your teams are joining.`, -1, [], joins.id), at: joins };
    if (strong && other && !headed(strong, taken.site) && strong.kinds.length + other.kinds.length <= TEAM_SIZE) return { ...tip('merge', `${why} Join two of your teams to be strong enough.`, -1, [{ t: 'merge', team: other.id, into: strong.id }], strong.id), at: strong };
    if (!blocked(view, 'rifles')) return make(makersOf(view, 'breachers').length > 0 && view.goods.metal >= 20 ? 'breachers' : 'rifles', `${why} You need more soldiers.`);
  }

  // ---- and more of everything
  const short = ours.find((c) => view.goods[c.res] < BALANCE.economy.load.van);
  if (short) {
    const more = gather(`Your stores are out of ${short.res}. Take another place that gives it.`, short.res);
    if (more && more.act.length > 0) return more;
  }
  if (view.vans[0] < Math.min(7, view.vans[1])) return make('van', 'More vans carry more.');
  if (mine.filter(taker).length < 3 && !blocked(view, 'rifles')) return make('rifles', 'With another team you can do more at once.');
  if (sources < 6) {
    const more = gather('Take another building that gives goods.');
    if (more && more.act.length > 0) return more;
  }
  const bare = ours.find((c) => !mine.some((t) => t.inside === c.site || headed(t, c.site)));
  if (bare && mine.some(free)) return send('rifles', bare.site, `Put soldiers into ${thePlace(city, bare.site)}, so that nobody waits there for your vans.`, free);
  if (view.vans[0] >= view.vans[1] && view.vans[1] < 13) return turnInto('depot', `A depot lets you have ${BALANCE.economy.vansPerDepot} more vans, and makes trucks.`);
  const [main] = ours;
  if (main && !view.jobs.some((j) => j.kind === 'link') && !view.links.some((l) => l.kind === 'express' && l.owner === view.me)) {
    const run = view.routes.find((r) => r.kind === 'haul' && r.to === main.site)!;
    const road = plan(city, view, 'express', city.sites[run.from].node, city.sites[main.site].node);
    if (typeof road !== 'string' && view.goods.metal > road.metal + 60) return tip('express', `Vans go two and a half times as fast on an express road. Build one to ${thePlace(city, main.site)}.`, main.site, [{ t: 'link', kind: 'express', a: city.sites[run.from].node, b: city.sites[main.site].node }]);
  }
  if (!all.some((i) => held(i) && view.sites[i].facility === 'barracks')) return turnInto('barracks', 'Barracks make soldiers faster, and breachers too.');
  if (view.goods.money > 220 && !blocked(view, 'rifles')) return make('rifles', 'You have goods to spare. More soldiers keep your vans safe.');
  if (next) return tip('haul', `${thePlace(city, next.site).replace(/^t/, 'T')} needs ${orderText(next)}, for ${pointsText(next.worth)}.`, next.site, [{ t: 'supply', site: next.site, on: true }]);
  if (main) return tip('haul', `Your vans are bringing ${main.res} to ${thePlace(city, main.site)}: ${main.have[view.me]} of ${main.need}.`, main.site);
  const [soon] = running;
  return soon ? tip('haul', `The next contract opens soon: ${orderText(soon)} to ${thePlace(city, soon.site)}.`, soon.site) : null;
}
