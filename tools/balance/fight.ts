// Fights between teams on street corners of the map (gate B-6). Fights hold little luck, so the
// question is not how often a counter wins at the same price but how much more the other side has
// to pay to come out even.
import { BALANCE, TEAM_SIZE } from '../../src/data/balance.ts';
import { stepCombat } from '../../src/sim/combat.ts';
import { deal } from '../../src/sim/dealer.ts';
import { stepSight } from '../../src/sim/sight.ts';
import { newTeam } from '../../src/sim/make.ts';
import type { Goods, TeamUnit } from '../../src/sim/types.ts';
import { budapest } from './play.ts';

const worth = (g: Goods): number => g.money + g.food + g.fuel + g.metal;

/** Whether `na` of `a` beat `nb` of `b`, on average over a few fights. */
function clash(a: TeamUnit, na: number, b: TeamUnit, nb: number, seed: number): number {
  const city = budapest();
  const sim = deal(city, BALANCE, seed, ['a', 'b'], ['haul', 'data']);
  sim.world.teams = [];
  const at = city.edges[(seed * 37) % city.edges.length];
  const make = (owner: number, kind: TeamUnit, count: number) =>
    newTeam(sim, owner, at.a, Array.from({ length: count }, () => ({ kind, hp: BALANCE.units[kind].hp })));
  const [x, y] = [make(0, a, na), make(1, b, nb)];
  for (let i = 0; i < 600 && x.members.length > 0 && y.members.length > 0; i++) {
    sim.world.tick += 5;
    stepSight(sim);
    stepCombat(sim);
  }
  return x.members.length > 0 ? (y.members.length > 0 ? 0.5 : 1) : 0;
}

/** How many times the price of `a` the side with `b` has to pay for an even fight. */
export function evenPrice(a: TeamUnit, b: TeamUnit): [number, number] {
  const [pa, pb] = [worth(BALANCE.units[a].cost), worth(BALANCE.units[b].cost)];
  const fights: Array<{ ratio: number; win: number }> = [];
  for (let i = 1; i <= TEAM_SIZE; i++) {
    for (let j = 1; j <= TEAM_SIZE; j++) for (let s = 0; s < 3; s++) fights.push({ ratio: (j * pb) / (i * pa), win: clash(a, i, b, j, 900 + s * 7 + i * 31 + j) });
  }
  // The price ratio that sorts won from lost fights best. Teams are small, so only some ratios
  // occur and a whole range fits equally well: give the range.
  let range: [number, number] = [1, 1];
  let least = Infinity;
  for (let r = 0.3; r < 5; r *= 1.01) {
    const wrong = fights.reduce((n, f) => n + (f.ratio < r ? 1 - f.win : f.win), 0);
    if (wrong < least) [least, range] = [wrong, [r, r]];
    else if (wrong === least) range[1] = r;
  }
  return range;
}

export function fight(say: (gate: string, ok: boolean, text: string) => void): void {
  for (const [a, b] of [['rifles', 'breachers'], ['breachers', 'armour'], ['armour', 'rifles']] as Array<[TeamUnit, TeamUnit]>) {
    const [low, high] = evenPrice(a, b);
    const r = Math.sqrt(low * high);
    say('B-6', r >= 1.2 && r <= 2, `${a} against ${b}: even when the ${b} cost ${r.toFixed(2)} times as much (between ${low.toFixed(2)} and ${high.toFixed(2)}), wanted 1.2 to 2`);
  }
}
