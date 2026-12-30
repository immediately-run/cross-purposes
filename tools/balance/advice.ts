// Is the advice any good? Somebody who does nothing but tap "Do it for me" plays against bots.
// node tools/balance/advice.ts [matches]
import { advise } from '../../src/lib/advice.ts';
import { Table, type Level } from '../../src/net/table.ts';
import { pointsOf } from '../../src/sim/contracts.ts';
import { command } from '../../src/sim/commands.ts';
import { here } from './play.ts';

const matches = Number(process.argv[2] ?? 6);
for (const [name, level, guided] of [['the match for learning', 'easy', true], ['easy', 'easy', false], ['normal', 'normal', false]] as Array<[string, Level, boolean]>) {
  const shown: Record<string, number> = {}, refused: Record<string, number> = {};
  const lines: string[] = [];
  for (let seed = 1; seed <= matches; seed++) {
    const table = Table.open(here(), [{ id: 'x', name: 'x' }], 2, level, seed * 1001, guided);
    const { sim } = table;
    while (!sim.world.over) {
      table.advance(1);
      if (sim.world.tick % 50 !== 0) continue;
      const a = advise(table.view(0), sim.city);
      const text = (a?.text ?? '(nothing)').replace(/(the \w+( \w+)?) in [^.,:]+/g, '$1');
      shown[text] = (shown[text] ?? 0) + 1;
      for (const c of a?.act ?? []) {
        const before = sim.events.length;
        command(sim, 0, c);
        for (const e of sim.events.slice(before)) if (e.t === 'refused') refused[`${c.t} ${e.why}: ${text}`] = (refused[`${c.t} ${e.why}: ${text}`] ?? 0) + 1;
      }
      sim.events.length = 0;
    }
    lines.push(`${sim.world.winners.includes(0) ? 'won' : 'LOST'} ${pointsOf(sim.world, 0)}:${pointsOf(sim.world, 1)} ${(sim.world.tick / 600).toFixed(1)} min`);
  }
  const top = (r: Record<string, number>, n: number) => Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, n).map(([t, c]) => `    ${c} × ${t}`).join('\n');
  console.log(`${name}: ${lines.join(', ')}\n  most shown\n${top(shown, 7)}\n  refused\n${top(refused, 4)}`);
}
