// What every place in the game must offer, so that no match can get stuck on its map.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../src/data/balance.ts';
import { HELP } from '../src/data/help.ts';
import { PLACES, say } from '../src/data/places.ts';
import { LINK, SITE, siteName } from '../src/lib/describe.ts';
import { Table } from '../src/net/table.ts';
import { deal } from '../src/sim/dealer.ts';
import { findWay } from '../src/sim/network.ts';
import { cityOf } from '../tools/balance/play.ts';

for (const { id, name, words } of Object.values(PLACES)) {
  const city = cityOf(id);

  test(`${name}: the bridges are the only streets between two banks with sites on both`, () => {
    assert.equal(city.file.name, name);
    for (const bank of [0, 1]) assert.ok(city.sites.filter((s) => city.bank[s.node] === bank).length > city.sites.length / 5);
    assert.ok(city.bridgeNodes.length > 0 && city.bridgeNodes.every((nodes) => nodes.length >= 2));
    const sim = deal(city, BALANCE, 1, ['a', 'b']);
    const [a, b] = [0, 1].map((bank) => city.sites.find((s) => city.bank[s.node] === bank)!.node);
    assert.ok(findWay(sim, a, b, 0, 'wheels', 10));
    sim.world.bridges = sim.world.bridges.map(() => 0);
    assert.equal(findWay(sim, a, b, 0, 'wheels', 10), null);
  });

  test(`${name}: every site has a door of its own that can be reached`, () => {
    const sim = deal(city, BALANCE, 1, ['a', 'b']);
    assert.equal(new Set(city.sites.map((s) => s.node)).size, city.sites.length);
    for (const s of city.sites) assert.ok(findWay(sim, city.sites[0].node, s.node, 0, 'wheels', 10), siteName(city, s.id));
  });

  test(`${name}: no player starts much nearer to the contracts than another`, () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const sim = deal(city, BALANCE, seed, ['a', 'b']);
      const homes = [0, 1].map((p) => sim.world.sites.findIndex((s) => s.owner === p));
      assert.equal(sim.world.contracts.length, BALANCE.contracts.rounds.reduce((n, r) => n + r.count, 0));
      const ways = homes.map((h) => sim.world.contracts.reduce((n, c) => n + c.worth * findWay(sim, city.sites[h].node, city.sites[c.site].node, 0, 'van', BALANCE.units.van.speed)!.seconds, 0));
      gaps.push(Math.max(...ways) / Math.min(...ways));
    }
    gaps.sort((a, b) => a - b);
    assert.ok(gaps[15] < 1.4, `usually ${gaps[15].toFixed(2)} times as far`);
  });

  test(`${name}: a match goes on from its copy`, () => {
    const table = Table.open(city, [{ id: 'x', name: 'x' }], 4, 'normal', 7);
    table.advance(1);
    const again = Table.restore(city, structuredClone(table.checkpoint()));
    for (const t of [table, again]) for (let i = 0; i < 60; i++) t.advance(1);
    assert.deepEqual(again.checkpoint(), table.checkpoint());
  });

  test(`${name}: no text is left with a gap`, () => {
    const texts = [HELP, SITE, LINK].flatMap((of) => JSON.stringify(of).match(/"[^"]*"/g)!);
    for (const text of texts) assert.doesNotMatch(say(words, text), /[{}]/);
  });
}
