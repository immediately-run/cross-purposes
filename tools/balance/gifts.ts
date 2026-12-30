// What a unit is worth: one of several equal bots finds units for about 400 goods at its headquarters three minutes
// into the match. How much more often it wins then is the worth of that unit in the hands of a bot.
// node tools/balance/gifts.ts [matches] [players] [names…]
import { STYLES } from '../../src/bots/bot.ts';
import { BALANCE } from '../../src/data/balance.ts';
import type { UnitKind } from '../../src/sim/types.ts';
import { playAll, tweaked, type Game, type Tweak } from './pool.ts';

const GIFTS: Record<string, { units?: Partial<Record<UnitKind, number>>; goods?: number }> = {
  nothing: {}, goods: { goods: 400 },
  rifles: { units: { rifles: 4 } }, breachers: { units: { breachers: 5 } }, armour: { units: { armour: 2 } },
  van: { units: { van: 7 } }, truck: { units: { truck: 3 } }, crew: { units: { crew: 4 } },
};

const [count, players] = [Number(process.argv[2] ?? 120), Number(process.argv[3] ?? 2)];
const names = process.argv.length > 4 ? process.argv.slice(4) : Object.keys(GIFTS);
const tweak = process.env.TWEAK ? (JSON.parse(process.env.TWEAK) as Tweak) : undefined;
const from = Number(process.env.SEED ?? 50000), at = Number(process.env.AT ?? 180);
const games: Game[] = names.flatMap((name) => Array.from({ length: count }, (_, i): Game => ({
  // The same matches for every gift.
  seed: from + i, tweak, seats: Array.from({ length: players }, () => ({ style: STYLES[i % 6] })), gift: { at, to: i % players, ...GIFTS[name] },
})));
const results = await playAll(games);
const { units } = tweak ? tweaked(tweak) : BALANCE;
names.forEach((name, n) => {
  const wins = results.slice(n * count, (n + 1) * count).map((r) => (r.winners.includes(r.game.gift!.to) ? 1 / r.winners.length : 0));
  const p = wins.reduce((a, b) => a + b, 0) / count;
  const price = GIFTS[name].goods ?? Object.entries(GIFTS[name].units ?? {}).reduce((s, [k, c]) => s + c * Object.values(units[k as UnitKind].cost).reduce((a, b) => a + b, 0), 0);
  console.log(`${players} players  ${name.padEnd(10)} (${String(price).padStart(3)} goods)  wins ${(100 * p).toFixed(0).padStart(3)}% ± ${Math.round(196 * Math.sqrt((p * (1 - p)) / count))}   ${(100 * (p - 1 / players)).toFixed(0).padStart(3)} points`);
});
