// What each part of the game is worth: two bots of the same style play on the same streets, one of them does
// one thing differently, and every match is played again with the seats swapped.
// node tools/balance/duel.ts [matches] [names…]; with PLAYERS=3 or 4 one of them differs from all others.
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
  /** Going for one unit on purpose, whatever it costs the contracts. */
  'keen-armour': { taste: { keen: ['armour'], mix: { rifles: 2, armour: 4 } } },
  'keen-breachers': { taste: { keen: ['breachers'], mix: { rifles: 2, breachers: 4 } } },
  'keen-rifles': { taste: { keen: ['rifles'], mix: { rifles: 1 } } },
  'keen-trucks': { taste: { keen: ['truck'] } },
  /** Teams of three and more stay at contracts. */
  sentry: { taste: { sentry: 3 } },
  'sentry-2': { taste: { sentry: 2 } },
  /** The question of this game: many vans and few soldiers, or the other way round. */
  supplier: { taste: { fleet: 18, sites: 12, army: 3, build: 1, raid: 0, hunt: 0 } },
  warrior: { taste: { fleet: 5, sites: 6, army: 14, build: 0, raid: 1.2, hunt: 0.5, guard: 1.4 } },
};

const count = Number(process.argv[2] ?? 48);
/** One is different, the others are all alike. */
const players = Number(process.env.PLAYERS ?? 2);
const names = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(DUELS);
const tweak = process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined;
const games: Game[] = names.flatMap((name) => Array.from({ length: count }, (_, i) => {
  const deal = Math.floor(i / players);
  const style = STYLES[deal % 6];
  const seats: Seat[] = Array.from({ length: players }, (_, p) => ({ style, ...(p === i % players ? DUELS[name] : {}) }));
  return { seed: Number(process.env.SEED ?? 500) + deal, tweak, seats };
}));
const results = await playAll(games);
names.forEach((name, n) => {
  const rows = results.slice(n * count, (n + 1) * count);
  const won = rows.reduce((sum, r, i) => sum + (r.winners.includes(i % players) ? 1 / r.winners.length : 0), 0) / count;
  const made = (p: (i: number) => number) => ['van', 'truck', 'rifles', 'armour', 'breachers'].map((u) => `${u} ${(rows.reduce((s, r, i) => s + (r.made[p(i)][u as 'van'] ?? 0), 0) / count).toFixed(1)}`).join(', ');
  console.log(`${name.padEnd(15)} wins ${String(Math.round(won * 100)).padStart(3)}% of ${Math.round(100 / players)} ± ${Math.round(196 * Math.sqrt((won * (1 - won)) / count))}   made ${made((i) => i % players)}`);
});
