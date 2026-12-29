// What each part of the game is worth: two bots of the same style play on the same streets, one of them does
// one thing differently, and every match is played again with the seats swapped.
// node tools/balance/duel.ts [matches] [names…]
import { STYLES } from '../../src/bots/bot.ts';
import type { Seat } from './play.ts';
import { playAll, type Game, type Tweak } from './pool.ts';

/** Same bot, but… */
const DUELS: Record<string, Partial<Seat>> = {
  slow: { pace: 5 },
  hasty: { pace: 30 },
  'no-depots': { ban: { forward: true } },
  'no-links': { ban: { links: true } },
  'no-trucks': { ban: { units: ['truck'] } },
  'no-guards': { ban: { guards: true } },
  'no-armour': { ban: { units: ['armour'] } },
  'no-breachers': { ban: { units: ['breachers'] } },
  blind: { ban: { blind: true } },
  /** The question of this game: many vans and few soldiers, or the other way round. */
  supplier: { taste: { fleet: 18, sites: 12, army: 3, build: 1, raid: 0, hunt: 0 } },
  warrior: { taste: { fleet: 5, sites: 6, army: 14, build: 0, raid: 1.2, hunt: 0.5, guard: 1.4 } },
};

const count = Number(process.argv[2] ?? 48);
const names = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(DUELS);
const tweak = process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined;
const games: Game[] = names.flatMap((name) => Array.from({ length: count }, (_, i) => {
  const style = STYLES[(i >> 1) % 6];
  const seats: Seat[] = [{ style, ...DUELS[name] }, { style }];
  return { seed: 500 + (i >> 1), tweak, seats: i % 2 ? seats.reverse() : seats };
}));
const results = await playAll(games);
names.forEach((name, n) => {
  const rows = results.slice(n * count, (n + 1) * count);
  const won = rows.reduce((sum, r, i) => sum + (r.winners.includes(i % 2) ? 1 / r.winners.length : 0), 0) / count;
  const made = (p: (i: number) => number) => ['van', 'truck', 'rifles', 'armour', 'breachers'].map((u) => `${u} ${(rows.reduce((s, r, i) => s + (r.made[p(i)][u as 'van'] ?? 0), 0) / count).toFixed(1)}`).join(', ');
  console.log(`${name.padEnd(15)} wins ${String(Math.round(won * 100)).padStart(3)}% ± ${Math.round(196 * Math.sqrt((won * (1 - won)) / count))}   made ${made((i) => i % 2)}`);
});
