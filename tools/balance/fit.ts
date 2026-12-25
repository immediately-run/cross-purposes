// Turns the six `effort` dials until every mission wins equally often and matches last long enough:
// `node tools/balance/fit.ts [rounds] [matches a round] [first seed] [size of the first step]`. Prints the values to put into balance.ts.
import { STYLES } from '../../src/bots/bot.ts';
import { BALANCE, type Balance } from '../../src/data/balance.ts';
import { MISSIONS } from '../../src/sim/dealer.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { playAll, type Game } from './pool.ts';

const [rounds, size, first] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 180), Number(process.argv[4] ?? 1_000_000)];
const stride = Number(process.argv[5] ?? 1.4);
const LENGTH = 21.5;

const bal: Balance = structuredClone(BALANCE);
const { effort } = bal.missions;
const trail: Array<Record<MissionKind, number>> = [];

for (let round = 0; round < rounds; round++) {
  const games: Game[] = Array.from({ length: size }, (_, i) => ({
    seed: first + round * size + i,
    seats: [0, 1, 2, 3].map((p) => ({ style: STYLES[(i * 5 + p * (1 + (i % 2)) + Math.floor(i / 6)) % 6] })),
    missions: [0, 1, 2, 3].map((p) => MISSIONS[(i + p * (1 + (Math.floor(i / 6) % 2) * 4)) % 6]),
  }));
  const results = await playAll(games, bal);
  const share = (kind: MissionKind): number => {
    const rows = results.flatMap((r) => r.missions.flatMap((m, p) => (m === kind ? [r.winners.includes(p) ? 1 / r.winners.length : 0] : [])));
    return rows.reduce((a: number, b) => a + b, 0) / rows.length;
  };
  const minutes = results.map((r) => r.minutes).sort((a, b) => a - b);
  const median = minutes[size >> 1];
  console.log(`${String(round + 1).padStart(2)}  median ${median.toFixed(1)} min, in 15-30: ${Math.round((100 * minutes.filter((m) => m >= 15 && m < 29.9).length) / size)}%, time ${Math.round((100 * results.filter((r) => r.how === 'time').length) / size)}%  `,
    MISSIONS.map((k) => `${k.slice(0, 5)} ${Math.round(100 * share(k))}%@${effort[k].toFixed(2)}`).join('  '));
  trail.push({ ...effort });
  const pace = stride / (1 + round * 0.12);
  for (const k of MISSIONS) effort[k] = Math.max(0.2, Math.min(4, effort[k] * Math.exp(pace * (share(k) - 0.25) + (0.5 * (LENGTH - median)) / LENGTH)));
}
const late = trail.slice(-Math.ceil(rounds / 3));
console.log('effort:', JSON.stringify(Object.fromEntries(MISSIONS.map((k) => [k, Math.round((100 * late.reduce((a, t) => a + t[k], 0)) / late.length) / 100]))));
