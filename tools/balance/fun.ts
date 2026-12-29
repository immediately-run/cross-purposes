// How exciting a match is: every match is frozen again and again and played on many times from there, which
// tells how likely each side was to win at that moment. node tools/balance/fun.ts [matches] [replays] [seconds]
// Others take over every time, so that this is about the position and not about what one bot would do; SAME=1 lets the same ones go on.
// TWEAK as in report.ts; NAME labels the output.
import { playAll, type Result, type Tweak } from './pool.ts';
import { quantile, share, table } from './report.ts';

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
/** From this chance on a match counts as decided. */
const SURE = 0.9;

export function excitement(results: Result[], replays: number, every: number): string {
  /** Chances of the later winner over time. */
  const curves = results.filter((r) => r.winners.length === 1).map((r) => r.odds.map((o) => (r.winners[0] === 0 ? o : 1 - o)));
  const decided = curves.map((c) => {
    let i = c.length;
    while (i > 0 && c[i - 1] >= SURE) i--;
    return i / Math.max(1, c.length);
  });
  // A replayed chance is itself a draw: what that adds is taken off again.
  const swing = curves.map((c) => Math.sqrt(Math.max(0, mean(c.slice(1).map((p, i) => (p - c[i]) ** 2 - (p * (1 - p) + c[i] * (1 - c[i])) / replays)))));
  const at = (q: number) => mean(curves.map((c) => Math.max(...[c[Math.floor(q * (c.length - 1))]].map((p) => Math.max(p, 1 - p)))));
  return `decided after ${Math.round(100 * quantile(decided, 0.5))}% of the match (a quarter before ${Math.round(100 * quantile(decided, 0.25))}%); `
    + `favourite at the start ${Math.round(100 * at(0))}%, at a third ${Math.round(100 * at(1 / 3))}%, at two thirds ${Math.round(100 * at(2 / 3))}%; `
    + `swing ${Math.round(100 * mean(swing))} points every ${every} s; `
    + `won from under 30% ${share(curves.map((c) => Math.min(...c) < 0.3))}, from under 15% ${share(curves.map((c) => Math.min(...c) < 0.15))}`;
}

if (process.argv[1]?.endsWith('fun.ts')) {
  const [count, times, every] = [Number(process.argv[2] ?? 24), Number(process.argv[3] ?? 16), Number(process.argv[4] ?? 90)];
  const tweak = process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined;
  const results = await playAll(table(count, 2, tweak, Number(process.env.SEED ?? 1)).map((g) => ({ ...g, replay: { every, times, same: Boolean(process.env.SAME) } })));
  console.log(`${process.env.NAME ?? process.env.TWEAK ?? 'as it is'}: length ${quantile(results.map((r) => r.minutes), 0.5).toFixed(1)}; ${excitement(results, times, every)}`);
}
