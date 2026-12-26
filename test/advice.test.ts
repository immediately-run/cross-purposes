// Whoever only does what the advice says must get through the match for learning.
import assert from 'node:assert/strict';
import test from 'node:test';
import { advise } from '../src/lib/advice.ts';
import { Table } from '../src/net/table.ts';
import { command } from '../src/sim/commands.ts';
import { viewFor } from '../src/sim/view.ts';
import { cityOf } from '../tools/balance/play.ts';

test('the advice alone wins the match for learning', () => {
  for (const seed of [1001, 2002]) {
    const table = Table.open(cityOf('budapest'), [{ id: 'x', name: 'x' }], 2, 'easy', seed, true);
    const { world } = table.sim;
    while (!world.over) {
      table.advance(1);
      if (world.tick % 50 === 0) for (const c of advise(viewFor(table.sim, 0), table.sim.city)?.act ?? []) command(table.sim, 0, c);
    }
    assert.deepEqual(world.winners, [0], `match ${seed}`);
  }
});
