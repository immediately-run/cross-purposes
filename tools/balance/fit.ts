// Finds the six `effort` dials with which every mission wins equally often and matches last long enough:
// `node tools/balance/fit.ts [rounds] [matches a round] [first seed] [spread]`. Prints the values to put into balance.ts.
//
// Every round plays with dials a little off the best guess. One model of who wins is then fitted to all
// matches so far, so that no round is wasted: the chance of a mission is exp(ease - slope * ln effort),
// against the same of the other three in its match.
import { STYLES } from '../../src/bots/bot.ts';
import { BALANCE, type Balance } from '../../src/data/balance.ts';
import { MISSIONS } from '../../src/sim/dealer.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { dice } from './play.ts';
import { playAll, type Game } from './pool.ts';

const [rounds, size, first, spread] = [Number(process.argv[2] ?? 8), Number(process.argv[3] ?? 180), Number(process.argv[4] ?? 1_000_000), Number(process.argv[5] ?? 0.2)];
const LENGTH = 21.5;

interface Row {
  kinds: number[];
  /** Logarithm of the effort of each. */
  work: number[];
  /** Share of the win. */
  won: number[];
}

/** The ease of each mission and the slope, by climbing the likelihood. */
function learn(rows: Row[], ease: number[], slope: number): number {
  for (let n = 0; n < 3000; n++) {
    const up = ease.map(() => 0);
    let steeper = 0;
    for (const { kinds, work, won } of rows) {
      const odds = kinds.map((k, p) => Math.exp(ease[k] - slope * work[p]));
      const all = odds.reduce((a, b) => a + b, 0);
      kinds.forEach((k, p) => {
        const off = won[p] - odds[p] / all;
        up[k] += off;
        steeper -= off * work[p];
      });
    }
    up.forEach((u, k) => { ease[k] += (4 * u) / rows.length; });
    slope += (4 * steeper) / rows.length;
  }
  return slope;
}

const guess = MISSIONS.map((k) => Math.log(BALANCE.missions.effort[k]));
const ease = MISSIONS.map(() => 0);
let slope = 1;
const rows: Row[] = [];
const roll = dice(first);

for (let round = 0; round < rounds; round++) {
  const bal: Balance = structuredClone(BALANCE);
  const work = guess.map((g) => g + spread * (2 * roll() - 1));
  MISSIONS.forEach((k, i) => { bal.missions.effort[k] = Math.exp(work[i]); });
  const games: Game[] = Array.from({ length: size }, (_, i) => ({
    seed: first + round * size + i,
    seats: [0, 1, 2, 3].map((p) => ({ style: STYLES[(i * 5 + p * (1 + (i % 2)) + Math.floor(i / 6)) % 6] })),
    missions: [0, 1, 2, 3].map((p) => MISSIONS[(i + p * (1 + (Math.floor(i / 6) % 2) * 4)) % 6]),
  }));
  const results = await playAll(games, bal);
  for (const r of results) {
    const kinds = r.missions.map((m) => MISSIONS.indexOf(m));
    rows.push({ kinds, work: kinds.map((k) => work[k]), won: kinds.map((_, p) => (r.winners.includes(p) ? 1 / r.winners.length : 0)) });
  }
  const minutes = results.map((r) => r.minutes).sort((a, b) => a - b);
  const median = minutes[size >> 1];
  slope = learn(rows, ease, slope);
  // Equal chances need ease - slope * ln effort to be the same for all; the length of the match sets how much that is.
  const level = work.reduce((a, b) => a + b, 0) / 6 + (LENGTH - median) / LENGTH;
  const middle = ease.reduce((a, b) => a + b, 0) / 6;
  const old = guess.reduce((a, b) => a + b, 0) / 6;
  const now = old + (level - old) / (round + 1);
  // Too little is known at first to go far.
  ease.forEach((e, k) => { guess[k] = Math.max(guess[k] - 0.5, Math.min(guess[k] + 0.5, now + (e - middle) / Math.max(0.4, slope))); });
  console.log(`${String(round + 1).padStart(2)}  median ${median.toFixed(1)} min, in 15-30: ${Math.round((100 * minutes.filter((m) => m >= 15 && m < 29.9).length) / size)}%, slope ${slope.toFixed(2)}, next:`,
    MISSIONS.map((k, i) => `${k} ${Math.exp(guess[i]).toFixed(2)}`).join('  '));
}
const effort = Object.fromEntries(MISSIONS.map((k, i) => [k, Math.round(100 * Math.exp(guess[i])) / 100])) as Record<MissionKind, number>;
console.log('effort:', JSON.stringify(effort));
