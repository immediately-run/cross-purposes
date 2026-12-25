// How long each mission takes when nobody interferes: `node tools/balance/par.ts [matches per mission]`.
import { STYLES } from '../../src/bots/bot.ts';
import { BALANCE } from '../../src/data/balance.ts';
import { MISSIONS } from '../../src/sim/dealer.ts';
import { playAll, type Game } from './pool.ts';

const count = Number(process.argv[2] ?? 24);
const games: Game[] = MISSIONS.flatMap((mission, k) =>
  Array.from({ length: count }, (_, i) => ({
    seed: 50_000 + i,
    // The other one never gives an order.
    seats: [{ style: STYLES[i % 6] }, { style: 'turtle' as const, pace: 0.001 }],
    missions: [mission, MISSIONS[(k + 1) % 6]],
  })),
);
const results = await playAll(games, BALANCE);
const at = (list: number[], q: number): string => (list[Math.floor(q * (list.length - 1))] ?? 0).toFixed(1).padStart(5);
for (const mission of MISSIONS) {
  const rows = results.filter((r) => r.missions[0] === mission);
  const done = rows.filter((r) => r.how === 'mission').map((r) => r.minutes).sort((a, b) => a - b);
  const stage = (s: number) => rows.map((r) => (r.stages[0][s] < 0 ? 30 : r.stages[0][s])).sort((a, b) => a - b);
  const slow = STYLES.map((s) => { const own = rows.filter((r) => r.game.seats[0].style === s).map((r) => (r.how === 'mission' ? r.minutes : 30)); return `${s} ${(own.reduce((a, b) => a + b, 0) / own.length).toFixed(0)}`; });
  console.log(mission.padEnd(11), `done ${done.length}/${rows.length}`, ` 10/50/90%: ${at(done, 0.1)} ${at(done, 0.5)} ${at(done, 0.9)}`, `  stage 2 at ${at(stage(0), 0.5)}, last at ${at(stage(1), 0.5)}  |`, slow.join(', '));
}
