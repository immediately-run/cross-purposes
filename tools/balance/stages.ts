// How far each mission gets, and when: `node tools/balance/stages.ts [matches]`.
import { STYLES } from '../../src/bots/bot.ts';
import { BALANCE } from '../../src/data/balance.ts';
import { MISSIONS } from '../../src/sim/dealer.ts';
import { playAll, type Game } from './pool.ts';

const count = Number(process.argv[2] ?? 90);
const games: Game[] = Array.from({ length: count }, (_, i) => ({
  seed: i + 1,
  seats: [0, 1, 2, 3].map((p) => ({ style: STYLES[(i * 5 + p * (1 + (i % 2)) + Math.floor(i / 6)) % 6] })),
  missions: [0, 1, 2, 3].map((p) => MISSIONS[(i + p) % 6]),
}));
const results = await playAll(games, BALANCE);

const median = (list: number[]): string => {
  const got = list.filter((n) => n >= 0).sort((a, b) => a - b);
  return `${got.length ? got[got.length >> 1].toFixed(1).padStart(5) : '    -'} min ${String(Math.round((100 * got.length) / list.length)).padStart(3)}%`;
};
const minutes = results.map((r) => r.minutes).sort((a, b) => a - b);
console.log(`${count} matches; length ${[0.1, 0.5, 0.9].map((q) => minutes[Math.floor(q * count)].toFixed(1)).join(' / ')} min;`,
  ['mission', 'last', 'time'].map((h) => `${h} ${Math.round((100 * results.filter((r) => r.how === h).length) / count)}%`).join(', '));
for (const kind of MISSIONS) {
  const rows = results.flatMap((r) => r.missions.flatMap((m, p) => (m === kind ? [{ r, p }] : [])));
  console.log(kind.padEnd(11), 'stage 2', median(rows.map(({ r, p }) => r.stages[p][0])), '  last', median(rows.map(({ r, p }) => r.stages[p][1])),
    '  won', median(rows.map(({ r, p }) => (r.how === 'mission' && r.winners.includes(p) ? r.minutes : -1))), '  out', rows.filter(({ r, p }) => r.out[p]).length);
}
for (const style of STYLES) {
  const rows = results.flatMap((r) => r.game.seats.flatMap((s, p) => (s.style === style ? [r.winners.includes(p) ? 1 / r.winners.length : 0] : [])));
  console.log(style.padEnd(11), 'wins', `${Math.round((100 * rows.reduce((a: number, b) => a + b, 0)) / rows.length)}%`);
}
