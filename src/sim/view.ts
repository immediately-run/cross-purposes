// What one player may know. Bots decide from this, the screen draws it, and it is all that ever
// leaves the host for another phone: nothing in here is a secret from its player.
import { vanLimit } from './commands.ts';
import { pointsOf, posted } from './contracts.ts';
import { rideOf, teamSpeed } from './network.ts';
import { calmFor, commandUsed, RATE, underground, type Sim } from './sim.ts';
import { NEUTRAL, type Contract, type Facility, type Goods, type Job, type LinkKind, type Order, type PoolUnit, type Production, type Route, type Stance, type TeamUnit } from './types.ts';

export interface TeamView {
  id: number;
  owner: number;
  x: number;
  y: number;
  /** Its units, and the health of each from 0 to 100. */
  kinds: TeamUnit[];
  health: number[];
  inside: number;
  fighting: boolean;
  /** Its Head is near. */
  led: boolean;
  /** 0 on its own feet or wheels, 1 waiting for a van, 2 in it, 3 on the metro. */
  ride: 0 | 1 | 2 | 3;
}

export interface WorkerView {
  id: number;
  owner: number;
  x: number;
  y: number;
  kind: PoolUnit;
  load: number;
}

export interface SiteView {
  owner: number;
  facility: Facility | null;
  /** In sight right now; otherwise the rest is as last seen. */
  seen: boolean;
  /** Who is taking it, and how far along from 0 to 1. */
  taker: number;
  taking: number;
  /** Only for sites in sight: what is left to collect, 0 to 1. */
  stock: number;
  /** Only for our own. */
  queue: Production[];
}

export interface LinkView {
  edge: number;
  kind: LinkKind;
  owner: number;
  a: number;
  b: number;
  covers: number[];
}

/** What one of our own vans or crews is doing. */
export interface OwnWorker {
  id: number;
  health: number;
  /** Route of a van or truck, or job of a crew, or -1. */
  task: number;
  post: number;
  only: number;
  lift: number;
}

/** Our own teams have more to tell. */
export interface OwnTeam {
  id: number;
  speed: number;
  stance: Stance;
  orders: Order[];
  work: number;
  /** The two stations it rides between on its way, now or later. Empty: none. Null: it has yet to pick a way. */
  metro: number[] | null;
}

export interface View {
  tick: number;
  me: number;
  over: boolean;
  winners: number[];
  how: 'points' | 'time' | null;
  players: Array<{ name: string; points: number }>;
  goods: Goods;
  /** Used and allowed. */
  command: [number, number];
  vans: [number, number];
  crews: [number, number];
  /** Those that have been posted, in the order in which they open. */
  contracts: Contract[];
  /** Seconds until our Head is back, or 0 while we have one. */
  headless: number;
  teams: TeamView[];
  own: OwnTeam[];
  workers: WorkerView[];
  staff: OwnWorker[];
  sites: SiteView[];
  links: LinkView[];
  /** Strength of each named bridge, 0 to 1. */
  bridges: number[];
  jobs: Array<Omit<Job, 'link'> & { link: LinkKind | null; to: number }>;
  routes: Route[];
}

const percent = (n: number): number => Math.max(1, Math.round(n * 100));

export function viewFor(sim: Sim, me: number): View {
  const { world, city, bal, sight } = sim;
  const player = world.players[me];
  const sees = sight[me];
  const watching = world.over;
  const count = (kind: PoolUnit) => world.workers.filter((w) => w.owner === me && w.kind === kind).length +
    world.sites.reduce((n, s) => n + (s.owner === me ? s.queue.filter((q) => q.unit === kind).length : 0), 0);
  return {
    tick: world.tick, me, over: world.over, winners: world.winners, how: world.how,
    players: world.players.map((p, i) => ({ name: p.name, points: pointsOf(world, i) })),
    goods: {
      money: Math.floor(player.goods.money), food: Math.floor(player.goods.food),
      fuel: Math.floor(player.goods.fuel), metal: Math.floor(player.goods.metal),
    },
    command: [commandUsed(sim, me), bal.command],
    vans: [count('van') + count('truck'), vanLimit(sim, me)],
    crews: [count('crew'), bal.economy.crews],
    contracts: world.contracts.filter((c) => posted(sim, c)),
    headless: player.back < 0 ? 0 : Math.ceil((player.back - world.tick) / RATE),
    teams: world.teams.filter((t) => watching || sees.teams.has(t.id)).map((t) => ({
      id: t.id, owner: t.owner, x: Math.round(t.x), y: Math.round(t.y), kinds: t.members.map((m) => m.kind),
      health: t.members.map((m) => percent(m.hp / bal.units[m.kind].hp)), inside: t.inside,
      fighting: calmFor(world, t) < 1.5, led: t.led, ride: underground(sim, t) ? 3 : t.aboard ? 2 : t.van >= 0 ? 1 : 0,
    })),
    own: world.teams.filter((t) => t.owner === me).map((t) => ({
      id: t.id, speed: teamSpeed(sim, t), stance: t.stance, orders: t.orders, work: Math.round(t.work), metro: rideOf(sim, t),
    })),
    workers: world.workers.filter((w) => watching || sees.workers.has(w.id)).map((w) => ({
      id: w.id, owner: w.owner, x: Math.round(w.x), y: Math.round(w.y), kind: w.kind, load: w.load > 0 ? 1 : 0,
    })),
    staff: world.workers.filter((w) => w.owner === me).map((w) => ({
      id: w.id, health: percent(w.hp / bal.units[w.kind].hp),
      task: w.kind !== 'crew' ? w.task : (world.jobs.find((j) => j.crew === w.id)?.id ?? -1), post: w.post, only: w.only, lift: w.lift,
    })),
    sites: world.sites.map((s, i) => {
      const seen = watching || sees.sites[i] === 1;
      const [owner, facility] = seen ? [s.owner, s.facility] : player.seen[i];
      const limit = s.owner === NEUTRAL ? bal.take.neutral : bal.take.rival;
      return {
        owner, facility, seen,
        taker: seen || s.taker === me ? s.taker : NEUTRAL, taking: seen || s.taker === me ? Math.ceil((s.taking / limit) * 20) / 20 : 0,
        stock: seen ? Math.round((s.stock / bal.economy.siteStock) * 20) / 20 : 1,
        queue: s.owner === me ? s.queue.map((q) => ({ unit: q.unit, left: Math.ceil(q.left) })) : [],
      };
    }),
    links: world.links.flatMap((l, i) => l.hp > 0 && (watching || l.known.includes(me))
      ? [{ edge: city.edges.length + i, kind: l.kind, owner: l.owner, a: l.a, b: l.b, covers: l.covers }] : []),
    bridges: world.bridges.map((hp) => Math.round((hp / bal.bridge.hp) * 20) / 20),
    jobs: world.jobs.filter((j) => j.owner === me).map(({ link, ...j }) => ({
      ...j, left: Math.ceil(j.left), link: link?.kind ?? null, to: link?.b ?? -1,
    })),
    routes: world.routes.filter((r) => r.owner === me),
  };
}
