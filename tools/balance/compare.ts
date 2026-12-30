// Several versions of the rules next to each other, on the same deals.
// node tools/balance/compare.ts variants.json [matches] [players…]; the file holds { "name": tweak }, see report.ts.
// A name that ends in "@3" is played with three players only.
import fs from 'node:fs';
import type { Result, Tweak } from './pool.ts';
import { playAll } from './pool.ts';
import { quantile, share, table } from './report.ts';

const variants = Object.entries(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) as Record<string, Tweak>);
const count = Number(process.argv[3] ?? 120);
const sizes = process.argv.length > 4 ? process.argv.slice(4).map(Number) : [2, 3, 4];
const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const pct = (n: number): string => `${Math.round(100 * n)}%`;

const COLUMNS: Array<[string, (all: Result[], one: Result[]) => string]> = [
  ['min', (all) => quantile(all.map((r) => r.minutes), 0.5).toFixed(1)],
  ['by points', (all) => share(all.map((r) => r.how === 'points'))],
  ['ahead@50', (_, one) => share(one.filter((r) => r.ahead[1] >= 0).map((r) => r.ahead[1] === r.winners[0]))],
  ['ahead@75', (_, one) => share(one.filter((r) => r.ahead[2] >= 0).map((r) => r.ahead[2] === r.winners[0]))],
  ['for good', (all) => pct(quantile(all.map((r) => r.settled), 0.5))],
  ['lead chg', (all) => mean(all.map((r) => r.leads)).toFixed(1)],
  ['margin', (all) => mean(all.map((r) => r.margin)).toFixed(1)],
  ['by <=1', (all) => share(all.map((r) => r.margin <= 1))],
  ['no point', (all) => share(all.flatMap((r) => r.points.map((p) => p === 0)))],
  ['2nd had', (all) => pct(mean(all.flatMap((r) => r.races)))],
  ['close', (all) => share(all.flatMap((r) => r.races.map((x) => x >= 0.8)))],
  ['army won', (_, one) => share(one.filter((r) => new Set(r.half.army).size > 1).map((r) => r.half.army[r.winners[0]] === Math.max(...r.half.army)))],
  ['fights', (all) => mean(all.map((r) => r.fights)).toFixed(1)],
  ...(['van', 'truck', 'rifles', 'breachers', 'armour'] as const).map((u): [string, (all: Result[]) => string] => [u, (all) => mean(all.flatMap((r) => r.made.map((m) => m[u] ?? 0))).toFixed(1)]),
];

const games = sizes.flatMap((n) => variants.filter(([name]) => !name.includes('@') || name.endsWith(`@${n}`)).map(([name, tweak]) => ({ name, n, list: table(count, n, tweak, Number(process.env.SEED ?? 70000), true) })));
const results = await playAll(games.flatMap((g) => g.list));
console.log(['players', 'rules'.padEnd(22), ...COLUMNS.map(([c]) => c)].join(' | '));
let i = 0;
for (const { name, n, list } of games) {
  const all = results.slice(i, (i += list.length));
  const one = all.filter((r) => r.winners.length === 1);
  console.log([String(n).padEnd(7), name.padEnd(22), ...COLUMNS.map(([c, f]) => f(all, one).padStart(c.length))].join(' | '));
}
