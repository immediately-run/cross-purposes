import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Differ, applyChanges, applyMoves, packMoves } from '../src/net/protocol.ts';
import { pack, unpackText } from '../src/net/pack.ts';
import { Table, type Checkpoint } from '../src/net/table.ts';
import { deal, MISSIONS } from '../src/sim/dealer.ts';
import { BALANCE } from '../src/data/balance.ts';
import { findWay } from '../src/sim/network.ts';
import type { View } from '../src/sim/view.ts';
import { city } from './helpers.ts';

const table = (seed: number) => Table.open(city, [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Bela' }], 4, 'normal', seed);
const pass = (t: Table, seconds: number) => { for (let i = 0; i < seconds * 4; i++) t.advance(0.25); };

test('the same deal and the same orders give the same match', () => {
  const [a, b] = [table(7), table(7)];
  pass(a, 200);
  pass(b, 200);
  assert.equal(JSON.stringify(a.sim.world), JSON.stringify(b.sim.world));
});

test('another phone can go on from a copy and gets the same match', async () => {
  const a = table(8);
  pass(a, 150);
  const copy = await unpackText<Checkpoint>(await pack(a.checkpoint()));
  const b = Table.restore(city, copy);
  pass(a, 100);
  pass(b, 100);
  assert.equal(JSON.stringify(b.sim.world), JSON.stringify(a.sim.world));
});

test('what a guest pieces together is what the host sent', () => {
  const t = table(9);
  const differ = new Differ();
  let mine: View | null = null;
  for (let i = 0; i < 60; i++) {
    pass(t, 5);
    const view = t.view(1);
    const changes = differ.changes(view);
    if (changes) mine = applyChanges(mine, JSON.parse(JSON.stringify(changes)));
    mine = applyMoves(mine!, JSON.parse(JSON.stringify(packMoves(view))));
    assert.deepEqual({ ...mine, teams: null, workers: null }, { ...JSON.parse(JSON.stringify(view)), teams: null, workers: null });
    assert.equal(mine.teams.length, view.teams.length);
  }
});

test('nobody is told what they cannot know', () => {
  const t = table(10);
  pass(t, 240);
  const view = t.view(0);
  const { world, sight } = t.sim;
  assert.equal(view.missions, null);
  assert.equal(view.mission.secret, -1);
  for (const seen of view.teams) assert.ok(seen.owner === 0 || sight[0].teams.has(seen.id));
  assert.ok(view.teams.length < world.teams.length);
  assert.ok(view.own.every((o) => world.teams.find((x) => x.id === o.id)!.owner === 0));
  view.sites.forEach((s, i) => { if (world.sites[i].owner !== 0) assert.equal(s.queue.length, 0); });
  assert.ok(view.jobs.every((j) => j.owner === 0) && view.routes.every((r) => r.owner === 0));
});

test('every deal can be played: homes apart, sites distinct and within reach', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const kinds = [0, 1, 2, 3].map((p) => MISSIONS[(seed + p) % 6]);
    const sim = deal(city, BALANCE, seed, ['a', 'b', 'c', 'd'], kinds);
    const homes = sim.world.players.map((_, p) => city.sites[sim.world.sites.findIndex((s) => s.owner === p)]);
    homes.forEach((h, i) => homes.forEach((g, j) => { if (i < j) assert.ok(Math.hypot(h.x - g.x, h.y - g.y) > 600, `seed ${seed}`); }));
    sim.world.players.forEach(({ mission }, p) => {
      assert.equal(new Set(mission.sites).size, mission.sites.length, `seed ${seed} ${mission.kind}`);
      for (const s of mission.sites) assert.ok(findWay(sim, homes[p].node, city.sites[s].node, p, 'wheels', 10), `seed ${seed} ${mission.kind}`);
    });
  }
});

test('an away player with a new page gets the same seat, and only that way', () => {
  const t = table(11);
  pass(t, 30);
  const mission = JSON.stringify(t.view(1).mission);
  assert.equal(t.claim(1, 'new'), null, 'taken while the player is there');
  assert.equal(t.claim(2, 'new'), null, 'a bot seat is not free');
  t.setAway('b', true);
  pass(t, 25);
  assert.ok(t.chairs[1].bot, 'a caretaker plays meanwhile');
  assert.deepEqual(t.free(), [{ seat: 1, name: 'Bela' }]);
  assert.equal(t.claim(1, 'a'), null, 'nobody plays two seats');
  for (const junk of [-1, 9, '1', null, {}]) assert.equal(t.claim(junk, 'new'), null);
  assert.equal(t.claim(1, 'new'), 'b');
  assert.equal(t.chairs[1].bot, null);
  assert.equal(t.seatOf('new'), 1);
  assert.equal(t.seatOf('b'), -1);
  assert.deepEqual(t.free(), []);
  assert.equal(JSON.parse(mission).kind, t.view(1).mission.kind);
});
