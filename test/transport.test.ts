import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../src/data/balance.ts';
import { advise } from '../src/lib/advice.ts';
import { rideChoices } from '../src/lib/transport.ts';
import { command } from '../src/sim/commands.ts';
import { teamSpeed } from '../src/sim/network.ts';
import { viewFor } from '../src/sim/view.ts';
import { city, match, run, teamOf } from './helpers.ts';

test('pick a van before giving a destination, including when a team is holding a building', () => {
  const sim = match();
  const team = teamOf(sim, 0, 'rifles');
  const van = sim.world.workers.filter((w) => w.kind === 'van' && w.owner === 0)[1];
  command(sim, 0, { t: 'go', team: team.id, site: team.inside, node: -1 });
  const view = viewFor(sim, 0);
  const ride = rideChoices(view, view.teams.find((t) => t.id === team.id)!, false).find((c) => c.id === van.id)!;
  const load = rideChoices(view, view.workers.find((w) => w.id === van.id)!, true).find((c) => c.id === team.id)!;
  assert.deepEqual(ride.order, load.order);
  command(sim, 0, ride.order!);
  run(sim, 5);
  assert.equal(team.van, van.id);
  assert.equal(team.aboard, true);
  assert.equal(team.inside, -1);
  assert.equal(teamSpeed(sim, team), BALANCE.units.van.speed);
  assert.match(advise(viewFor(sim, 0), city)!.text, /destination/);
  const site = sim.world.contracts[0].site;
  command(sim, 0, { t: 'drive', worker: van.id, site, node: -1 });
  run(sim, 1);
  assert.equal(team.aboard, true);
  assert.deepEqual([van.x, van.y], [team.x, team.y]);
  run(sim, 200, () => team.inside === site);
  assert.equal(team.inside, site);
  assert.equal(van.lift, -1);
  assert.equal(team.van, -1);
});

test('asking for an unavailable or foreign van never commandeers another', () => {
  const sim = match();
  const team = teamOf(sim, 0, 'rifles');
  const van = sim.world.workers.find((w) => w.kind === 'van' && w.owner === 0)!;
  const head = teamOf(sim, 0, 'head');
  command(sim, 0, { t: 'lift', team: head.id, van: van.id });
  for (const id of [van.id, -1, sim.world.workers.find((w) => w.owner === 1)!.id]) {
    command(sim, 0, { t: 'lift', team: team.id, van: id });
    assert.equal(team.van, -1);
  }
  run(sim, 1);
  command(sim, 0, { t: 'walk', team: head.id });
  assert.equal(head.aboard, false);
  assert.equal(van.lift, -1);
});

test('a truck hauls three times a van’s load, only by road, and never carries people', () => {
  const sim = match();
  const { world } = sim;
  world.workers = world.workers.filter((w) => w.owner !== 0);
  const hq = world.sites.findIndex((s) => s.owner === 0);
  world.sites[hq].facility = 'depot';
  sim.world.players[0].goods = { money: 900, food: 900, fuel: 900, metal: 900 };
  command(sim, 0, { t: 'make', site: hq, unit: 'truck' });
  run(sim, 60, () => world.workers.some((w) => w.owner === 0));
  const truck = world.workers.find((w) => w.owner === 0)!;
  assert.equal(truck.kind, 'truck');
  command(sim, 0, { t: 'lift', team: teamOf(sim, 0, 'rifles').id, van: truck.id });
  assert.equal(truck.lift, -1);
  assert.deepEqual(rideChoices(viewFor(sim, 0), viewFor(sim, 0).teams[0], false), []);
  const [c] = world.contracts;
  run(sim, 60, () => world.tick >= c.opens);
  command(sim, 0, { t: 'supply', site: c.site, on: true });
  run(sim, 500, () => c.have[0] > 0);
  assert.equal(c.have[0], Math.min(c.need, BALANCE.economy.load.truck));
  assert.equal(BALANCE.economy.load.truck, BALANCE.economy.load.van * 3);
});
