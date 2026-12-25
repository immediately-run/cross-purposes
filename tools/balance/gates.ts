// The release gates of SPEC §9.4 on seeds the fitting never saw:
// `node tools/balance/gates.ts [fair|styles|limits|fights] [matches] [first seed]`. One group at a time, or all;
// `limits:armour,agents` runs only the limits with these words in their names.
import { STYLES, type Ban, type Style } from '../../src/bots/bot.ts';
import { BALANCE } from '../../src/data/balance.ts';
import { MISSIONS } from '../../src/sim/dealer.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { fight } from './fight.ts';
import { playAll, type Game, type Result } from './pool.ts';

const [group, only] = (process.argv[2] ?? 'all').split(':');
const size = Number(process.argv[3] ?? 0);
/** Matches that were looked at while changing the rules are not fresh any more: move on after each round. */
const FRESH = Number(process.argv[4] ?? 90_000_000);

const pct = (n: number): string => `${(100 * n).toFixed(1)}%`;
const say = (gate: string, ok: boolean, text: string): void => console.log(`${ok ? 'pass' : 'FAIL'}  ${gate.padEnd(5)} ${text}`);
const won = (r: Result, p: number): number => (r.winners.includes(p) ? 1 / r.winners.length : 0);
const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
/** Half of the 95% interval of a share. */
const about = (p: number, n: number): string => `±${(196 * Math.sqrt((p * (1 - p)) / n)).toFixed(1)}`;
const within = (n: number, low: number, high: number): boolean => n >= low && n <= high;

async function fair(count: number): Promise<void> {
  const games: Game[] = Array.from({ length: count }, (_, i) => ({
    seed: FRESH + i,
    seats: [0, 1, 2, 3].map((p) => ({ style: STYLES[(i * 5 + p * (1 + (i % 2)) + Math.floor(i / 6)) % 6], pace: [8, 15, 40][Math.floor(i / 36) % 3] })),
    missions: [0, 1, 2, 3].map((p) => MISSIONS[(i + p * (1 + (Math.floor(i / 6) % 2) * 4)) % 6]),
  }));
  const results = await playAll(games, BALANCE);
  const report = (label: string, rows: Result[]) => {
    const missions = MISSIONS.map((k) => mean(rows.flatMap((r) => r.missions.flatMap((m, p) => (m === k ? [won(r, p)] : [])))));
    say(`B-1${label}`, missions.every((w) => within(w, 0.22, 0.28)), `missions win ${MISSIONS.map((k, i) => `${k} ${pct(missions[i])}`).join(', ')} (${about(0.25, (rows.length * 4) / 6)})`);
  };
  report('', results);
  [8, 15, 40].forEach((pace) => report(`/${pace}`, results.filter((r) => r.game.seats[0].pace === pace)));
  const starts = [0, 1, 2, 3].map((p) => mean(results.map((r) => won(r, p))));
  say('B-2', starts.every((w) => within(w, 0.22, 0.28)), `starts win ${starts.map(pct).join(', ')} (${about(0.25, count)})`);
  const ahead = results.filter((r) => r.minutes > 10 && r.lead[0] > 0);
  const leader = mean(ahead.map((r) => won(r, r.lead[1])));
  say('B-8', within(leader, 0.4, 0.6), `whoever leads at 10:00 wins ${pct(leader)} (${about(leader, ahead.length)})`);
  const minutes = results.map((r) => r.minutes).sort((a, b) => a - b);
  const [median, inside, time] = [minutes[count >> 1], mean(minutes.map((m) => Number(m >= 15 && m < 30))), mean(results.map((r) => Number(r.how === 'time')))];
  say('B-9', within(median, 20, 24) && inside >= 0.8 && time < 0.1, `median ${median.toFixed(1)} min, 10-90%: ${minutes[Math.floor(count / 10)].toFixed(1)}-${minutes[Math.floor(count * 0.9)].toFixed(1)}; ${pct(inside)} between 15 and 30, ${pct(time)} ended by the clock`);
  const last = mean(results.map((r) => Number(r.how === 'last')));
  say('B-10', last < 0.2, `${pct(last)} ended by elimination, ${pct(mean(results.flatMap((r) => r.out.map(Number))))} of players lost their Head`);
}

/** Two against each other, each deal played both ways round. */
async function duels(count: number, a: (i: number) => Game['seats'][number], b: (i: number) => Game['seats'][number], kinds: MissionKind[] = MISSIONS): Promise<number> {
  const games: Game[] = Array.from({ length: count }, (_, i) => {
    const seats = [a(i >> 1), b(i >> 1)];
    const missions = [kinds[(i >> 1) % kinds.length], kinds[((i >> 1) + 1 + (Math.floor(i / (2 * kinds.length)) % Math.max(1, kinds.length - 1))) % kinds.length]];
    return { seed: FRESH + 10_000_000 + (i >> 1), seats: i % 2 ? [seats[1], seats[0]] : seats, missions };
  });
  const results = await playAll(games, BALANCE);
  return mean(results.map((r, i) => won(r, i % 2)));
}

async function styles(count: number): Promise<void> {
  const table = STYLES.map(() => STYLES.map(() => 0.5));
  for (let i = 0; i < 6; i++) {
    for (let j = i + 1; j < 6; j++) {
      table[i][j] = await duels(count, () => ({ style: STYLES[i] }), () => ({ style: STYLES[j] }));
      table[j][i] = 1 - table[i][j];
    }
  }
  console.log(' '.repeat(12) + STYLES.map((s) => s.slice(0, 7).padStart(8)).join(''));
  STYLES.forEach((s, i) => console.log(s.padEnd(12) + table[i].map((w) => pct(w).padStart(8)).join('')));
  // Fictitious play finds the mix that no style beats.
  const played = STYLES.map(() => 1);
  for (let n = 0; n < 200_000; n++) {
    const gain = table.map((row) => row.reduce((sum, w, j) => sum + w * played[j], 0));
    played[gain.indexOf(Math.max(...gain))]++;
  }
  const all = played.reduce((a, b) => a + b, 0);
  const mix = played.map((n) => n / all);
  const against = table.map((row) => row.reduce((sum, w, j) => sum + w * mix[j], 0));
  say('B-3', mix.filter((m) => m > 0.05).length >= 4 && Math.max(...against) <= 0.55,
    `equilibrium ${STYLES.map((s, i) => `${s} ${pct(mix[i])}`).join(', ')}; best against it ${pct(Math.max(...against))}; against all: ${STYLES.map((s, i) => `${s} ${pct(mean(table[i]))}`).join(', ')}`);
}

async function limits(count: number): Promise<void> {
  const style = (i: number): Style => STYLES[i % 6];
  const without = async (gate: string, name: string, ban: Ban, low: number, high: number, kinds?: MissionKind[], as?: Style) => {
    if (only && !only.split(',').some((o) => name.includes(o))) return;
    const w = await duels(count, (i) => ({ style: as ?? style(i), ban }), (i) => ({ style: as ?? style(i) }), kinds);
    say(gate, within(w, low, high), `without ${name}: wins ${pct(w)} (${about(w, count)}), wanted ${pct(low)} to ${pct(high)}`);
  };
  const free = MISSIONS.filter((k) => k !== 'data');
  await without('B-4', 'breachers', { units: ['breachers'] }, 0.3, 0.47);
  await without('B-4', 'armour', { units: ['armour'] }, 0.3, 0.47);
  await without('B-4', 'agents', { units: ['agent'] }, 0.3, 0.47, free);
  await without('B-4', 'lieutenants', { units: ['lieutenant'] }, 0.3, 0.47);
  await without('B-5', 'building or cutting', { links: true }, 0.3, 0.47);
  await without('B-13', 'spying (infiltrators)', { spying: true }, 0.3, 0.5, free, 'infiltrator');
  await without('B-7', 'looking at rivals', { blind: true }, 0, 0.4);
  if (only && !only.includes('orders')) return;
  const fast = await duels(count, (i) => ({ style: style(i), pace: 40 }), (i) => ({ style: style(i), pace: 15 }));
  say('B-12', fast <= 0.6, `40 orders a minute against 15: wins ${pct(fast)} (${about(fast, count)})`);
}

const wanted = (g: string): boolean => group === 'all' || group === g;
if (wanted('fights')) fight(say);
if (wanted('fair')) await fair(size || 2700);
if (wanted('styles')) await styles(size || 200);
if (wanted('limits')) await limits(size || 600);
