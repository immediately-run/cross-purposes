// Deals a match: where everybody starts, and which contracts the city will post.
import type { Balance } from '../data/balance.ts';
import { distance, isPublic, type City, type SiteDef } from './city.ts';
import { reach } from './network.ts';
import { createSim, random, RATE, refreshNetwork, RESOURCES, type Sim } from './sim.ts';
import { newTeam, newWorker } from './make.ts';
import { stepLead, stepSight } from './sight.ts';
import { NEUTRAL, type Contract, type Resource, type World } from './types.ts';

/** Enough to find a fair one, and few enough that the same few do not win every time. */
const DRAWS = 24;
const REACH = 750;
/** Sets of contracts to choose the most even one from. */
const SETS = 40;
/** What the city asks for. */
const WANTED: Resource[] = ['food', 'fuel', 'metal'];

function emptyWorld(city: City, seed: number, names: string[], bal: Balance): World {
  return {
    seed, rng: seed | 0, tick: 0, over: false, winners: [], how: null, nextId: 1,
    players: names.map((name) => ({
      name, goods: { ...bal.start.goods }, back: -1, delivered: 0,
      seen: city.sites.map(() => [NEUTRAL, null] as [number, null]),
    })),
    sites: city.sites.map((s) => ({
      owner: NEUTRAL, facility: null, stock: RESOURCES.includes(s.kind as never) ? bal.economy.siteStock : 0,
      queue: [], taker: NEUTRAL, taking: 0,
    })),
    contracts: [], teams: [], workers: [], links: [], jobs: [], routes: [], bridges: city.file.bridges.map(() => bal.bridge.hp), network: 0,
  };
}

export function deal(city: City, bal: Balance, seed: number, names: string[]): Sim {
  const world = emptyWorld(city, seed, names, bal);
  const sim = createSim(city, bal, world);
  const homes = dealHomes(sim, names.length);

  homes.forEach((site, p) => {
    Object.assign(world.sites[site], { owner: p, facility: 'hq', stock: 0 });
    const { node } = city.sites[site];
    const guard = newTeam(sim, p, node, [{ kind: 'head', hp: bal.units.head.hp }]);
    guard.inside = site;
    const first = newTeam(sim, p, node, Array.from({ length: bal.start.rifles }, () => ({ kind: 'rifles' as const, hp: bal.units.rifles.hp })));
    first.inside = site;
    for (let i = 0; i < bal.start.crews; i++) newWorker(sim, p, node, 'crew');
    for (let i = 0; i < bal.start.vans; i++) newWorker(sim, p, node, 'van');
  });
  // Where the others live is no secret.
  for (const player of world.players) homes.forEach((site, p) => (player.seen[site] = [p, 'hq']));
  world.contracts = dealContracts(sim, homes);
  refreshNetwork(sim);
  stepLead(sim);
  stepSight(sim);
  return sim;
}

/**
 * How hard it is to get going from a building: the ways to the first goods. In percent of matches lost
 * against somebody who has none of it, fitted to 320 deals that bots played six times each.
 */
function hardshipOf(sim: Sim, site: number): number {
  const { city, bal } = sim;
  const ways = (travel: 'foot' | 'van', speed: number) => {
    const to = reach(sim, city.sites[site].node, NEUTRAL, travel, speed);
    return (kinds: string[]) => city.sites.filter((s) => s.id !== site && kinds.includes(s.kind)).map((s) => to[s.node]).sort((a, b) => a - b);
  };
  const walk = ways('foot', bal.units.rifles.speed);
  const near = ways('van', bal.units.van.speed)(RESOURCES).slice(0, 8);
  const { money, food, metal, drive } = bal.deal;
  return money * walk(['money'])[0] + food * walk(['food'])[0] + metal * walk(['metal'])[0] + (drive * near.reduce((a, b) => a + b, 0)) / near.length;
}

/** Starting buildings that are apart, and equally good to start from. */
function dealHomes(sim: Sim, count: number): number[] {
  const { city, world } = sim;
  const fit = city.sites.filter((s) => s.kind !== 'station' && !isPublic(s.kind) && s.x > 250 && s.y > 250 && s.x < city.width - 250 && s.y < city.height - 250);
  const supply = (site: number): number[] =>
    RESOURCES.map((r) => city.sites.reduce((sum, s) => {
      const d = distance(s.x, s.y, city.sites[site].x, city.sites[site].y);
      return s.kind === r && s.id !== site && d < REACH ? sum + 1 - d / (REACH * 2) : sum;
    }, 0));
  // Where contracts could be: as near to one as to the other, and to nobody too far.
  const shared = city.sites.filter((s) => isPublic(s.kind));
  const rounds = sim.bal.contracts.rounds.reduce((n, r) => n + r.count, 0);
  const farOff = (homes: number[]): number => {
    const off = shared.map((s) => {
      const ways = homes.map((h) => distance(city.sites[h].x, city.sites[h].y, s.x, s.y));
      return Math.max(...ways) - Math.min(...ways) + Math.max(0, Math.max(...ways) - 900);
    }).sort((a, b) => a - b);
    return off[Math.min(rounds, off.length - 1)];
  };
  const supplies = new Map(fit.map((s) => [s.id, supply(s.id)]));
  const rich = fit.filter((s) => supplies.get(s.id)!.every((n) => n > 0.5));
  const ease = new Map<number, number>();
  const hardship = (site: number): number => {
    if (!ease.has(site)) ease.set(site, hardshipOf(sim, site));
    return ease.get(site)!;
  };
  let best: number[] = [];
  let bestScore = -Infinity;
  for (let draw = 0; draw < DRAWS; draw++) {
    const homes: number[] = [];
    while (homes.length < count) {
      const s = rich[Math.floor(random(world) * rich.length)].id;
      if (!homes.includes(s)) homes.push(s);
    }
    let score = 0;
    for (let i = 0; i < count; i++) {
      let nearest = Infinity;
      for (let j = 0; j < count; j++) if (i !== j) nearest = Math.min(nearest, distance(city.sites[homes[i]].x, city.sites[homes[i]].y, city.sites[homes[j]].x, city.sites[homes[j]].y));
      if (nearest < 1100) score -= (1100 - nearest) / 50;
      // Two players on the whole map would never meet.
      if (nearest > 2300) score -= (nearest - 2300) / 200;
    }
    const hard = homes.map(hardship);
    score -= (Math.max(...hard) - Math.min(...hard)) / 4;
    score -= farOff(homes) / 150;
    if (score > bestScore) {
      bestScore = score;
      best = homes;
    }
  }
  return best;
}

/** The places of the contracts: as far from one player as from the other, never two next to each other. */
function dealContracts(sim: Sim, homes: number[]): Contract[] {
  const { city, bal, world } = sim;
  const pick = <T>(list: T[]): T => list[Math.floor(random(world) * list.length)];
  const from = homes.map((h) => reach(sim, city.sites[h].node, NEUTRAL, 'van', bal.units.van.speed));
  const hard = homes.map((h) => hardshipOf(sim, h));
  const open = city.sites.filter((s) => isPublic(s.kind)).flatMap((s) => {
    const ways = from.map((to) => to[s.node]);
    const [near, far] = [Math.min(...ways), Math.max(...ways)];
    // Unfairness counts most; then nobody should live next door, nor at the other end of the city.
    return far < Infinity ? [{ site: s, off: (far - near) / far + Math.max(0, 25 - near) / 25 + Math.max(0, far - 60) / 40 }] : [];
  }).sort((a, b) => a.off - b.off);
  const draw = (): Contract[] => {
    const taken: SiteDef[] = [];
    let last: Resource | null = null;
    return bal.contracts.rounds.flatMap(({ at, count, worth, need, lasts }) => Array.from({ length: count }, (): Contract => {
      const left = open.filter(({ site }) => !taken.includes(site));
      const apart = left.filter(({ site }) => taken.every((t) => distance(t.x, t.y, site.x, site.y) > 350));
      const { site } = pick((apart.length > 0 ? apart : left).slice(0, 6));
      taken.push(site);
      const res: Resource = pick(WANTED.filter((r) => r !== last));
      last = res;
      return { site: site.id, res, need, worth, opens: at * RATE, closes: lasts > 0 ? (at + lasts) * RATE : 0, have: homes.map(() => 0), winner: NEUTRAL, closed: -1 };
    }));
  };
  /** Whoever has the harder start lives nearer to the contracts. */
  const unfair = (contracts: Contract[]): number => {
    const total = contracts.reduce((n, c) => n + c.worth, 0);
    const all = hard.map((h, p) => h + (bal.deal.contract * contracts.reduce((n, c) => n + c.worth * from[p][city.sites[c.site].node], 0)) / total);
    return Math.max(...all) - Math.min(...all);
  };
  return Array.from({ length: SETS }, draw).map((contracts) => ({ contracts, off: unfair(contracts) })).reduce((a, b) => (b.off < a.off ? b : a)).contracts;
}
