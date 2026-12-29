// How fair single deals are: the same deal is played many times by equal bots, and what the winners had in common
// tells what makes a start lucky. node tools/balance/deals.ts [deals] [times]
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createBot, STYLES } from '../../src/bots/bot.ts';
import { deal } from '../../src/sim/dealer.ts';
import { findWay } from '../../src/sim/network.ts';
import type { Sim } from '../../src/sim/sim.ts';
import { here, play } from './play.ts';
import { plans, tweaked } from './pool.ts';

const bal = tweaked(process.env.TWEAK ? JSON.parse(process.env.TWEAK) : undefined);

/** What the first player has more of than the second, in parts of what both have. */
function edges(sim: Sim): number[] {
  const { city, world } = sim;
  const homes = [0, 1].map((p) => city.sites[world.sites.findIndex((s) => s.owner === p)]);
  const seconds = (a: number, b: number) => findWay(sim, a, b, -1, 'van', bal.units.van.speed)?.seconds ?? 999;
  const compare = ([a, b]: number[]) => (a - b) / (a + b || 1);
  /** How near things are: 1 next door, half as much a minute away. */
  const near = (home: number, kinds: string[]) => city.sites.reduce((n, s) => (kinds.includes(s.kind) ? n + 1 / (1 + (seconds(home, s.node) / 30) ** 2) : n), 0);
  const way = (h: number, site: number) => seconds(homes[h].node, city.sites[site].node);
  /** From -1 to 1: how much sooner the first is there than the second. */
  const sooner = (list: typeof world.contracts) => list.reduce((n, c) => n + c.worth * Math.max(-1, Math.min(1, (way(1, c.site) - way(0, c.site)) / 20)), 0) / list.reduce((n, c) => n + c.worth, 0);
  const goods = ['money', 'food', 'fuel', 'metal'];
  const { contracts } = world;
  return [
    sooner(contracts), sooner(contracts.slice(0, 2)), sooner(contracts.slice(2, 6)), sooner(contracts.slice(6)),
    compare(homes.map((h) => near(h.node, goods))), compare(homes.map((h) => near(h.node, ['money']))), compare(homes.map((h) => near(h.node, ['fuel']))),
    compare(homes.map((h) => Math.min(...goods.map((g) => near(h.node, [g]))))),
    compare(homes.map((h) => contracts.reduce((n, c) => n + c.worth * near(h.node, [c.res]), 0))),
    compare(homes.map((h) => contracts.slice(0, 2).reduce((n, c) => n + near(h.node, [c.res]), 0))),
    compare(homes.map((h) => near(h.node, ['station', 'hotel', 'comms']))),
  ];
}

if (!isMainThread && workerData?.deals) {
  parentPort!.on('message', ([seed, times]: [number, number]) => {
    const style = STYLES[seed % 6];
    const sim = deal(here(), bal, seed, ['a', 'b']);
    let won = 0;
    for (let i = 0; i < times; i++) {
      const world = structuredClone(sim.world);
      world.rng = (seed * 31 + i * 7717) | 0;
      // Every time with other plans, or everything would hang on what these bots happen to do first.
      const styles = process.env.SAME ? [style, style] : plans(seed, i);
      const { winners } = play(seed * 1000 + i, styles.map((style) => ({ style })), { bal, from: { world, bots: styles.map((style) => createBot(style, 15)) } }).sim.world;
      if (winners.includes(0)) won += 1 / winners.length;
    }
    parentPort!.postMessage([won / times, ...edges(sim)]);
  });
} else if (process.argv[1]?.endsWith('deals.ts')) {
  const [count, times, from] = [Number(process.argv[2] ?? 48), Number(process.argv[3] ?? 10), Number(process.env.SEED ?? 5000)];
  const rows: number[][] = [];
  let next = 0;
  await Promise.all([0, 1, 2, 3].map(() => new Promise<void>((done) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { deals: true } });
    const more = () => (next < count ? worker.postMessage([from + next++, times]) : void worker.terminate().then(() => done()));
    worker.on('message', (row: number[]) => { rows.push(row); more(); });
    more();
  })));
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  // What chance adds to the spread is taken off.
  const spread = Math.sqrt(Math.max(0, mean(rows.map(([w]) => (w - 0.5) ** 2 - (w * (1 - w)) / (times - 1)))));
  const link = (i: number) => {
    const [mx, my] = [mean(rows.map((r) => r[i])), mean(rows.map((r) => r[0]))];
    const cov = mean(rows.map((r) => (r[i] - mx) * (r[0] - my)));
    return (cov / Math.sqrt(mean(rows.map((r) => (r[i] - mx) ** 2)) * mean(rows.map((r) => (r[0] - my) ** 2)))).toFixed(2);
  };
  console.log(`${count} deals, ${times} times each: chance of the first player is 50% ± ${Math.round(100 * spread)}; the better start wins ${Math.round(100 * mean(rows.map(([w]) => Math.max(w, 1 - w))))}% (with fair deals chance alone would give ${Math.round(100 * fairest(times))}%)`);
  const names = ['nearer contracts', 'of the first round', 'of the middle rounds', 'of the last round', 'goods nearby', 'money', 'fuel', 'its rarest goods', 'the goods asked for', 'those of the first round', 'cheap depots'];
  console.log(`goes with: ${names.map((n, i) => `${n} ${link(i + 1)}`).join(', ')}`);
  if (process.env.ROWS) console.log(JSON.stringify(rows));
}

/** What the better side of a fair coin gets when it is thrown so many times. */
function fairest(times: number): number {
  let sum = 0, ways = 1;
  for (let k = 0; k <= times; k++) {
    sum += (ways / 2 ** times) * Math.max(k, times - k) / times;
    ways = (ways * (times - k)) / (k + 1);
  }
  return sum;
}
