// What a match is like, and whether it is a good one: node tools/balance/report.ts [matches] [players]
// MIRROR=1 gives everybody in a match the same style. TWEAK='{"contracts":{"goal":6}}' tries other numbers; LOG=3 prints the events of the first matches.
import { STYLES, type Style } from '../../src/bots/bot.ts';
import type { UnitKind } from '../../src/sim/types.ts';
import { playAll, type Game, type Result, type Tweak } from './pool.ts';

export const quantile = (list: number[], q: number): number => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] ?? NaN;
export const share = (list: boolean[]): string => `${Math.round((100 * list.filter(Boolean).length) / Math.max(1, list.length))}%`;
const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** Every style meets every other one, in all seats. */
export const table = (count: number, players: number, tweak?: Tweak, seed = 1, mirror = Boolean(process.env.MIRROR)): Game[] => Array.from({ length: count }, (_, i) => ({
  seed: seed + i, tweak,
  seats: Array.from({ length: players }, (_, p) => ({ style: STYLES[(i + (mirror ? 0 : p * (1 + (Math.floor(i / 6) % 5)))) % 6] })),
}));

export function report(name: string, results: Result[]): void {
  const n = results.length, players = results[0].game.seats.length;
  const minutes = results.map((r) => r.minutes);
  const two = results.filter((r) => r.winners.length === 1);
  const more = (of: (r: Result) => number[]) => share(two.filter((r) => new Set(of(r)).size > 1).map((r) => of(r)[r.winners[0]] === Math.max(...of(r))));
  const units = (of: (r: Result) => Array<Partial<Record<UnitKind, number>>>) => {
    const sum: Partial<Record<UnitKind, number>> = {};
    for (const r of results) for (const p of of(r)) for (const [k, v] of Object.entries(p)) sum[k as UnitKind] = (sum[k as UnitKind] ?? 0) + v / n / players;
    return Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ');
  };
  console.log(`== ${name}: ${n} matches of ${players}
  length ${[0.1, 0.5, 0.9].map((q) => quantile(minutes, q).toFixed(1)).join(' / ')} min; ended by points ${share(results.map((r) => r.how === 'points'))}; shared wins ${share(results.map((r) => r.winners.length !== 1))}
  who was ahead won: ${[0, 1, 2].map((q) => `${share(two.filter((r) => r.ahead[q] >= 0).map((r) => r.ahead[q] === r.winners[0]))} at ${25 * (q + 1)}%`).join(', ')} of the match
  first shot ${quantile(results.map((r) => (r.contact < 0 ? 99 : r.contact)), 0.5).toFixed(1)} min; fights ${mean(results.map((r) => r.fights)).toFixed(1)}; lead changes ${mean(results.map((r) => r.leads)).toFixed(1)}
  points ${mean(results.map((r) => Math.max(...r.points))).toFixed(1)} : ${mean(results.map((r) => Math.min(...r.points))).toFixed(1)}; loser with none ${share(results.map((r) => Math.min(...r.points) === 0))}; contracts won ${mean(results.map((r) => r.races.length)).toFixed(1)}, the second had ${Math.round(100 * mean(results.flatMap((r) => r.races)))}% (within a fifth: ${share(results.flatMap((r) => r.races.map((x) => x >= 0.8)))})
  winner brought more goods to contracts ${more((r) => r.brought)}, had collected more by half-time ${more((r) => r.half.gathered)}, had the stronger army then ${more((r) => r.half.army)}
  in front for good after ${Math.round(100 * quantile(results.map((r) => r.settled), 0.5))}% of the match (median); won by ${mean(results.map((r) => r.margin)).toFixed(1)} points; by one or less ${share(results.map((r) => r.margin <= 1))}; still in it at 75%: ${Math.round(100 * mean(results.map((r) => r.alive)))}% of players
  contracts that two worked for ${Math.round(100 * mean(results.map((r) => r.contested)))}%; quiet half minutes ${Math.round(100 * mean(results.map((r) => r.quiet)))}%; players without a point ${share(results.flatMap((r) => r.points.map((p) => p === 0)))}
  built ${units((r) => r.built as Array<Partial<Record<UnitKind, number>>>)}; carried by trucks ${Math.round((100 * mean(results.map((r) => r.hauled.truck))) / mean(results.map((r) => r.hauled.van + r.hauled.truck)))}%
  brought ${Math.round(mean(results.flatMap((r) => r.brought)))} each, collected ${Math.round(mean(results.flatMap((r) => r.gathered)))}; seats ${results[0].game.seats.map((_, p) => share(results.map((r) => r.winners.includes(p)))).join(' ')}
  made ${units((r) => r.made)}
  lost ${units((r) => r.lost)}
  wins by style ${STYLES.map((s: Style) => `${s} ${share(results.flatMap((r) => r.game.seats.flatMap((x, p) => (x.style === s ? [r.winners.includes(p)] : []))))}`).join(', ')}`);
}

if (process.argv[1]?.endsWith('report.ts')) {
  const [count, players] = [Number(process.argv[2] ?? 48), Number(process.argv[3] ?? 2)];
  const results = await playAll(table(count, players, process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined, Number(process.env.SEED ?? 1)));
  report(process.env.TWEAK ?? 'as it is', results);
  for (const r of results.slice(0, Number(process.env.LOG ?? 0))) console.log(`-- match ${r.game.seed}: ${r.game.seats.map((s) => s.style).join(' v ')}, won by ${r.winners.join()} (${r.points.join(':')}) at ${r.minutes.toFixed(1)}\n${r.log.join('\n')}`);
}
