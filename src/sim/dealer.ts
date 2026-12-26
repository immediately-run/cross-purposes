// Deals a match: where everybody starts, what each has to do and which buildings are guarded.
import type { Balance } from '../data/balance.ts';
import { distance, type City } from './city.ts';
import { findWay } from './network.ts';
import { createSim, random, refreshNetwork, RESOURCES, type Sim } from './sim.ts';
import { newTeam, newWorker } from './make.ts';
import { stepLead, stepSight } from './sight.ts';
import { NEUTRAL, type Mission, type MissionKind, type World } from './types.ts';

export const MISSIONS: MissionKind[] = ['extraction', 'heist', 'data', 'haul', 'relocation', 'lifeline'];

const DRAWS = 160;
const REACH = 750;

function emptyWorld(city: City, seed: number, names: string[], bal: Balance): World {
  return {
    seed, rng: seed | 0, tick: 0, over: false, winners: [], how: null, nextId: 1,
    players: names.map((name) => ({
      name, out: -1, goods: { ...bal.start.goods }, delivered: 0, heard: names.map(() => 0),
      seen: city.sites.map(() => [NEUTRAL, null] as [number, null]),
      mission: { kind: 'haul', stage: 0, progress: 0, sites: [], secret: -1, done: [], need: 0, have: 0, res: 'metal', dropped: -1 },
    })),
    sites: city.sites.map((s) => ({
      owner: NEUTRAL, facility: null, stock: RESOURCES.includes(s.kind as never) ? bal.economy.siteStock : 0,
      queue: [], tap: NEUTRAL, taker: NEUTRAL, taking: 0,
    })),
    teams: [], workers: [], links: [], jobs: [], routes: [], bridges: city.file.bridges.map(() => bal.bridge.hp), network: 0,
  };
}

/** `fixed` lets tests and the simulator choose the missions. */
export function deal(city: City, bal: Balance, seed: number, names: string[], fixed: MissionKind[] = []): Sim {
  const world = emptyWorld(city, seed, names, bal);
  const sim = createSim(city, bal, world);
  const pick = <T>(list: T[]): T => list[Math.floor(random(world) * list.length)];

  const homes = dealHomes(sim, names.length);
  const deck = [...MISSIONS].sort((a, b) => MISSIONS.indexOf(a) - MISSIONS.indexOf(b));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random(world) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  // Now and then two players are after the same kind of thing.
  if (names.length > 1 && random(world) < 0.2) deck[1] = deck[0];

  const used = new Set(homes);
  world.players.forEach((player, p) => {
    player.mission = dealMission(sim, fixed[p] ?? deck[p], homes, p, used, pick);
    if (player.mission.secret >= 0) player.mission.secret = pick(player.mission.sites.slice(0, 3));
    for (const s of player.mission.sites) used.add(s);
  });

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
  dealGuards(sim, homes);
  refreshNetwork(sim);
  stepLead(sim);
  stepSight(sim);
  return sim;
}

/** Starting buildings that are apart, and equally well supplied. */
function dealHomes(sim: Sim, count: number): number[] {
  const { city, world } = sim;
  const fit = city.sites.filter((s) => s.kind !== 'station' && s.x > 250 && s.y > 250 && s.x < city.width - 250 && s.y < city.height - 250);
  const supply = (site: number): number[] =>
    RESOURCES.map((r) => city.sites.reduce((sum, s) => {
      const d = distance(s.x, s.y, city.sites[site].x, city.sites[site].y);
      return s.kind === r && s.id !== site && d < REACH ? sum + 1 - d / (REACH * 2) : sum;
    }, 0));
  const supplies = new Map(fit.map((s) => [s.id, supply(s.id)]));
  const rich = fit.filter((s) => supplies.get(s.id)!.every((n) => n > 0.5));
  let best: number[] = [];
  let bestScore = -Infinity;
  for (let draw = 0; draw < DRAWS; draw++) {
    const homes: number[] = [];
    while (homes.length < count) {
      const s = rich[Math.floor(random(world) * rich.length)].id;
      if (!homes.includes(s)) homes.push(s);
    }
    let score = 0;
    const all = homes.map((h) => supplies.get(h)!);
    for (let i = 0; i < count; i++) {
      let nearest = Infinity;
      for (let j = 0; j < count; j++) if (i !== j) nearest = Math.min(nearest, distance(city.sites[homes[i]].x, city.sites[homes[i]].y, city.sites[homes[j]].x, city.sites[homes[j]].y));
      if (nearest < 1100) score -= (1100 - nearest) / 50;
      // Two players on the whole map would never meet.
      if (nearest > 2300) score -= (nearest - 2300) / 200;
    }
    for (let r = 0; r < RESOURCES.length; r++) {
      const of = all.map((s) => s[r]);
      score -= 3 * (Math.max(...of) - Math.min(...of));
    }
    const totals = all.map((s) => s.reduce((a, b) => a + b, 0));
    score -= 2 * (Math.max(...totals) - Math.min(...totals));
    if (score > bestScore) {
      bestScore = score;
      best = homes;
    }
  }
  return best;
}

function dealMission(sim: Sim, kind: MissionKind, homes: number[], p: number, used: Set<number>, pick: <T>(list: T[]) => T): Mission {
  const { city, bal } = sim;
  const home = city.sites[homes[p]];
  const effort = bal.missions.effort[kind];
  const apart = (a: number, b: number) => distance(city.sites[a].x, city.sites[a].y, city.sites[b].x, city.sites[b].y);
  const others = homes.filter((h) => h !== home.id);
  /** A site at about this distance from a place, not on top of anybody's headquarters. */
  const near = (from: number, want: number, kinds: string[], not: number[] = []): number => {
    const open = city.sites.filter((s) => !used.has(s.id) && !not.includes(s.id) && (kinds.length === 0 || kinds.includes(s.kind)));
    // On a small map every one of a kind may lie next to somebody's headquarters.
    const away = open.filter((s) => others.every((h) => apart(h, s.id) > 350) && apart(home.id, s.id) > 200);
    const fit = away.length > 0 ? away : open;
    const ranked = fit.map((s) => ({ id: s.id, off: Math.abs(apart(from, s.id) - want) })).sort((a, b) => a.off - b.off);
    return pick(ranked.slice(0, 5)).id;
  };
  const m: Mission = { kind, stage: 0, progress: 0, sites: [], secret: -1, done: [], need: 1, have: 0, res: 'metal', dropped: -1 };
  const res = () => pick(['food', 'fuel', 'metal'] as const);
  switch (kind) {
    case 'extraction': {
      // The search starts around the corner and widens; only the way out leads across town.
      const a = near(home.id, 450, ['hotel', 'gov', 'museum', 'police']);
      const b = near(home.id, 650, ['hotel', 'gov', 'museum', 'police'], [a]);
      const c = near(home.id, 850, ['hotel', 'gov', 'museum', 'police'], [a, b]);
      const exit = near(home.id, 2400, ['station'], [a, b, c]);
      return { ...m, sites: [a, b, c, exit], secret: 0, need: 3 };
    }
    case 'heist': {
      const from = near(home.id, 550, ['museum']);
      const to = near(from, 1500 * effort, ['hotel', 'station', 'comms'], [from]);
      return { ...m, sites: [from, to] };
    }
    case 'data': {
      const a = near(home.id, 450, ['gov', 'museum']);
      const b = near(home.id, 700, ['gov', 'museum'], [a]);
      const c = near(home.id, 1000, ['gov', 'museum'], [a, b]);
      return { ...m, sites: [a, b, c, near(home.id, 800, ['comms'], [a, b, c])], need: Math.round(bal.missions.infiltrate * effort) };
    }
    case 'haul':
      return { ...m, sites: [near(home.id, 750, [])], need: Math.round((bal.missions.haulGoods * effort) / bal.economy.vanLoad) * bal.economy.vanLoad, res: res() };
    case 'relocation': {
      const beyond = city.sites.filter((s) => city.bank[s.node] !== city.bank[home.node] && !used.has(s.id));
      const away = beyond.filter((s) => others.every((h) => apart(h, s.id) > 450));
      const across = away.length > 0 ? away : beyond;
      const ranked = across.sort((s, t) => Math.abs(apart(home.id, s.id) - 1100) - Math.abs(apart(home.id, t.id) - 1100));
      return { ...m, sites: [pick(ranked.slice(0, 6)).id], need: Math.max(1, Math.round(bal.missions.relocationLoads * effort)), res: res() };
    }
    case 'lifeline': {
      const a = near(home.id, 450, []);
      let b = near(a, 850, [], [a]);
      // The two ends must be close enough by street for a track.
      for (let i = 0; i < 8; i++) {
        const way = findWay(sim, city.sites[a].node, city.sites[b].node, NEUTRAL, 'wheels', 10);
        if (way && way.seconds * 10 < bal.links.track.max * 0.8) break;
        b = near(a, 700 - i * 50, [], [a, b]);
      }
      return { ...m, sites: [a, b], need: Math.max(1, Math.round(bal.missions.lifelineLoads * effort)), res: res() };
    }
  }
}

function dealGuards(sim: Sim, homes: number[]): void {
  const { city, world, bal } = sim;
  const count = city.sites.map((s): number => (s.kind === 'police' || s.kind === 'gov' || s.kind === 'museum' ? 1 : 0));
  for (const { mission } of world.players) {
    const n = bal.missions.guards[mission.kind] ?? 0;
    const at = mission.kind === 'heist' ? mission.sites.slice(0, 1) : mission.sites.slice(0, 3);
    if (n > 0) for (const s of at) count[s] = Math.max(count[s], n);
  }
  count.forEach((n, site) => {
    if (n === 0 || homes.includes(site)) return;
    const guards = newTeam(sim, NEUTRAL, city.sites[site].node, Array.from({ length: n }, () => ({ kind: 'rifles' as const, hp: bal.units.rifles.hp })));
    guards.inside = site;
  });
}
