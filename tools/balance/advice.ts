// Is the advice any good? Somebody who does nothing but tap "Do it for me" plays every mission.
// node tools/balance/advice.ts [matches per mission] [orders a minute of the rival]
import { createBot, decide } from '../../src/bots/bot.ts';
import { advise } from '../../src/lib/advice.ts';
import { command } from '../../src/sim/commands.ts';
import { Table } from '../../src/net/table.ts';
import { deal } from '../../src/sim/dealer.ts';
import { step } from '../../src/sim/step.ts';
import type { MissionKind } from '../../src/sim/types.ts';
import { viewFor } from '../../src/sim/view.ts';
import { BALANCE } from '../../src/data/balance.ts';
import { budapest, dice } from './play.ts';

/** The match for learning, exactly as the game opens it. */
{
  const minutes = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const table = Table.open(budapest(), [{ id: 'x', name: 'x' }], 2, 'easy', seed * 1001, true);
    const { sim } = table;
    while (!sim.world.over) {
      table.advance(1);
      if (sim.world.tick % 50 === 0) for (const c of advise(viewFor(sim, 0), sim.city)?.act ?? []) command(sim, 0, c);
    }
    return `${(sim.world.tick / 600).toFixed(1)}${sim.world.winners.includes(0) ? '' : ' LOST'}`;
  });
  console.log(`the match for learning, minutes: ${minutes.join(', ')}`);
}

const matches = Number(process.argv[2] ?? 4), pace = Number(process.argv[3] ?? 1.5);
const kinds: MissionKind[] = ['extraction', 'heist', 'data', 'haul', 'relocation', 'lifeline'];
for (const kind of kinds) {
  let won = 0;
  const minutes: number[] = [];
  const stuck: Record<string, number> = {};
  const refused: Record<string, number> = {};
  for (let i = 0; i < matches; i++) {
    const sim = deal(budapest(), BALANCE, 4_000_000 + i, ['a', 'b'], [kind, kind === 'relocation' ? 'haul' : 'relocation']);
    const roll = dice(i + 5), bot = createBot('turtle', pace);
    while (!sim.world.over) {
      step(sim);
      sim.events.length = 0;
      if (sim.world.tick >= bot.next && sim.world.players[1].out < 0) {
        const c = decide(bot, viewFor(sim, 1), sim.city, roll, BALANCE);
        if (c) command(sim, 1, c);
      }
      if (sim.world.tick % 50 !== 0 || sim.world.players[0].out >= 0) continue;
      const a = advise(viewFor(sim, 0), sim.city);
      const text = a?.text ?? '(nothing)';
      stuck[text] = (stuck[text] ?? 0) + 1;
      for (const c of a?.act ?? []) {
        const before = sim.events.length;
        command(sim, 0, c);
        for (const e of sim.events.slice(before)) if (e.t === 'refused') refused[`${c.t} ${e.why}: ${text}`] = (refused[`${c.t} ${e.why}: ${text}`] ?? 0) + 1;
      }
    }
    if (sim.world.winners.includes(0)) won++;
    minutes.push(Math.round(sim.world.tick / 60) / 10);
  }
  const top = (r: Record<string, number>, n: number) => Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, n).map(([t, c]) => `    ${c} × ${t}`).join('\n');
  console.log(`${kind}: won ${won} of ${matches}, minutes ${minutes.join(' ')}\n  most shown\n${top(stuck, 5)}\n  refused\n${top(refused, 4)}`);
}
