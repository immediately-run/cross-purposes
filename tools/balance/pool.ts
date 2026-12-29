// Plays many matches on all cores and hands back what matters of each.
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createBot, STYLES, type Bot, type Style } from '../../src/bots/bot.ts';
import { BALANCE, type Balance } from '../../src/data/balance.ts';
import { broughtBy, pointsOf } from '../../src/sim/contracts.ts';
import type { UnitKind, World } from '../../src/sim/types.ts';
import { play, type Seat } from './play.ts';

/** Changes to the balance table: { contracts: { goal: 6 } }. */
export type Tweak = { [key: string]: Tweak | number | unknown[] };

export interface Game {
  seed: number;
  seats: Seat[];
  tweak?: Tweak;
  /** Freeze the match every so many seconds and play it on this many times from there. */
  /** Every time other plans take over, so that it is the position that counts; with `same`, the same bots go on. */
  replay?: { every: number; times: number; same?: boolean };
}

export interface Result {
  game: Game;
  winners: number[];
  how: string;
  minutes: number;
  points: number[];
  brought: number[];
  /** Goods collected. */
  gathered: number[];
  /** Minute of the first shot at a rival; -1 if there was none. */
  contact: number;
  /** Fights, counted anew after half a minute of quiet; and minutes in which there was one. */
  fights: number;
  /** Times the lead changed hands, by points and by goods under way. */
  leads: number;
  /** Of the contracts that were won: how much the second had of what was needed. */
  races: number[];
  made: Array<Partial<Record<UnitKind, number>>>;
  lost: Array<Partial<Record<UnitKind, number>>>;
  /** Command points in soldiers, and goods collected, halfway through the match. */
  half: { army: number[]; gathered: number[] };
  /** How likely the first player was to win, each time the match was frozen. */
  odds: number[];
  /** Who was ahead a quarter, half and three quarters into the match, by points and goods under way. */
  ahead: number[];
  log: string[];
}

export function tweaked(tweak: Tweak = {}): Balance {
  const bal = structuredClone(BALANCE);
  const mix = (into: Record<string, unknown>, from: Tweak) => {
    for (const [k, v] of Object.entries(from)) {
      if (!(k in into)) throw new Error(`no such number: ${k}`);
      if (typeof v === 'object' && !Array.isArray(v)) mix(into[k] as Record<string, unknown>, v);
      else into[k] = v;
    }
  };
  mix(bal as unknown as Record<string, unknown>, tweak);
  return bal;
}

/** Points, and part of the points of whatever is under way. */
const standing = (world: World, p: number): number =>
  world.contracts.reduce((n, c) => n + (c.winner >= 0 ? (c.winner === p ? c.worth : 0) : (0.6 * c.worth * c.have[p]) / c.need), 0);

/** Two styles for the time a position is played on, every pair in both seats. */
export const plans = (seed: number, i: number): Style[] => {
  const pair = [STYLES[(seed + (i >> 1)) % 6], STYLES[(seed + (i >> 1) * 2 + 1) % 6]];
  return i % 2 ? pair.reverse() : pair;
};

function run(game: Game): Result {
  const bal = tweaked(game.tweak);
  const r: Result = {
    game, winners: [], how: '', minutes: 0, points: [], brought: [], gathered: [], contact: -1, fights: 0, leads: 0, races: [],
    made: game.seats.map(() => ({})), lost: game.seats.map(() => ({})), half: { army: [], gathered: [] }, odds: [], ahead: [], log: [],
  };
  let lastShot = -1e6, leader = -1;
  const armies: number[][] = [], goods: number[][] = [], front: number[] = [];
  const frozen: Array<{ world: World; bots: Bot[] }> = [];
  let bots: Bot[] = [];
  const o = play(game.seed, game.seats, {
    bal,
    watch: (sim, events) => {
      const { world } = sim;
      if (world.teams.some((t) => t.fought === world.tick)) {
        if (r.contact < 0) r.contact = world.tick / 600;
        if (world.tick - lastShot > 300) r.fights++;
        lastShot = world.tick;
      }
      const at = `${String(Math.floor(world.tick / 600)).padStart(2)}:${String(Math.floor((world.tick % 600) / 10)).padStart(2, '0')}`;
      for (const e of events) {
        if (e.t === 'made' && e.to >= 0) r.made[e.to][e.unit] = (r.made[e.to][e.unit] ?? 0) + 1;
        if (e.t === 'killed' && e.to === e.owner) r.lost[e.owner][e.unit] = (r.lost[e.owner][e.unit] ?? 0) + 1;
        if (e.t === 'won' && e.to === 0) {
          const c = world.contracts.find((x) => x.site === e.site)!;
          r.races.push(Math.max(...c.have.filter((_, p) => p !== e.player)) / c.need);
          r.log.push(`${at} ${e.player} wins ${c.res} for ${c.worth}, brought ${c.have.join(':')}`);
        } else if (['headless', 'taken', 'converted', 'built', 'killed', 'loot'].includes(e.t) && (e.t !== 'headless' || e.to === 0)) r.log.push(`${at} ${e.to} ${JSON.stringify({ ...e, to: undefined })}`);
      }
      if (world.tick % 50 !== 0) return;
      armies.push(game.seats.map((_, p) => world.teams.reduce((s, t) => s + (t.owner === p ? t.members.reduce((m, u) => m + (bal.units[u.kind].dps >= 8 ? bal.units[u.kind].command : 0), 0) : 0), 0)));
      goods.push(world.players.map((p) => p.delivered));
      const st = game.seats.map((_, p) => standing(world, p));
      const top = Math.max(...st), first = st.indexOf(top);
      front.push(st.filter((x) => x === top).length > 1 ? -1 : first);
      if (first !== leader && (leader < 0 || top - st[leader] > 0.15)) {
        if (leader >= 0) r.leads++;
        leader = top > 0 ? first : -1;
      }
      if (game.replay && world.tick % (game.replay.every * 10) === 0) frozen.push({ world: structuredClone(world), bots: structuredClone(bots) });
    },
    expose: (b: Bot[]) => (bots = b),
  });
  const { world } = o.sim;
  const middle = armies.length >> 1;
  Object.assign(r, {
    winners: world.winners, how: world.how!, minutes: world.tick / 600, points: game.seats.map((_, p) => pointsOf(world, p)),
    brought: game.seats.map((_, p) => broughtBy(world, p)), gathered: world.players.map((p) => p.delivered),
    ahead: [0.25, 0.5, 0.75].map((q) => front[Math.floor(q * front.length)]),
    half: { army: armies[middle], gathered: goods[middle] },
  });
  for (const from of frozen) {
    let won = 0;
    for (let i = 0; i < game.replay!.times; i++) {
      from.world.rng = (game.seed * 31 + i * 7717) | 0;
      const { winners } = play(game.seed * 1000 + i + 1, game.seats, { bal, from: { world: from.world, bots: game.replay!.same ? from.bots : plans(game.seed, i).map((style) => createBot(style, 15)) } }).sim.world;
      if (winners.includes(0)) won += 1 / winners.length;
    }
    r.odds.push(won / game.replay!.times);
  }
  return r;
}

export async function playAll(games: Game[]): Promise<Result[]> {
  const cores = Math.min(os.availableParallelism(), games.length);
  const results: Result[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: cores }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { plays: true } });
    const more = () => {
      if (next < games.length) worker.postMessage([next, games[next++]]);
      else void worker.terminate().then(() => done());
    };
    worker.on('message', ([i, result]: [number, Result]) => {
      results[i] = result;
      more();
    });
    worker.on('error', fail);
    more();
  })));
  return results;
}

if (!isMainThread && workerData?.plays) {
  parentPort!.on('message', ([i, game]: [number, Game]) => parentPort!.postMessage([i, run(game)]));
}
