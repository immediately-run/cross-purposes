import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE, TRUCK_SEATS } from '../src/data/balance.ts';
import { advise } from '../src/lib/advice.ts';
import { rideChoices } from '../src/lib/transport.ts';
import { roster } from '../src/render/band.ts';
import { command } from '../src/sim/commands.ts';
import { newTeam } from '../src/sim/make.ts';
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
  const site = sim.world.players[0].mission.sites[0];
  command(sim, 0, { t: 'drive', worker: van.id, site, node: -1 });
  run(sim, 1);
  assert.equal(team.aboard, true);
  assert.deepEqual([van.x, van.y], [team.x, team.y]);
  run(sim, 200, () => team.inside === site);
  assert.equal(team.inside, site);
  assert.equal(van.lift, -1);
  assert.equal(team.van, -1);
});

test('a Head holding the relocation target is not called back into a van', () => {
  const sim = match(1, ['relocation', 'data']);
  const head = teamOf(sim, 0, 'head');
  const view = viewFor(sim, 0);
  view.mission.stage = 2;
  const [site] = view.mission.sites;
  view.sites[site].owner = 0;
  view.teams.find((t) => t.id === head.id)!.inside = site;
  view.own.find((t) => t.id === head.id)!.orders = [{ t: 'go', site, node: city.sites[site].node }];
  view.goods.money = 0;
  const tip = advise(view, city)!;
  assert.equal(tip.team, head.id);
  assert.deepEqual(tip.act, []);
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

test('a truck fetches the team, drives the queued leg with passengers and can unload them', () => {
  const sim = match();
  const team = teamOf(sim, 0, 'rifles');
  const site = sim.world.players[0].mission.sites[0];
  const truck = newTeam(sim, 0, city.sites[site].node, [{ kind: 'truck', hp: BALANCE.units.truck.hp }]);
  assert.equal(team.members.length, TRUCK_SEATS);
  command(sim, 0, { t: 'pickup', team: truck.id, passenger: team.id });
  command(sim, 0, { t: 'go', team: truck.id, site: -1, node: 5 });
  command(sim, 0, { t: 'go', team: truck.id, site, node: -1 });
  assert.equal(truck.orders.length, 2);
  run(sim, 200, () => !sim.world.teams.includes(team));
  assert.equal(truck.node, team.node);
  assert.equal(truck.members.length, TRUCK_SEATS + 1);
  assert.equal(teamSpeed(sim, truck), BALANCE.units.truck.speed);
  run(sim, 1);
  const visible = viewFor(sim, 0).teams.find((t) => t.id === truck.id)!;
  assert.deepEqual(roster(visible), []);
  run(sim, 200, () => truck.inside === site);
  assert.equal(truck.inside, site);
  command(sim, 0, { t: 'split', team: truck.id, members: [1, 2, 3] });
  assert.equal(truck.members.length, 1);
  assert.equal(teamOf(sim, 0, 'rifles').inside, site);
  assert.equal(teamSpeed(sim, teamOf(sim, 0, 'rifles')), BALANCE.units.rifles.speed);
});

test('truck pickup checks ownership, capacity, cargo, and changed orders at rendezvous', () => {
  const sim = match();
  const team = teamOf(sim, 0, 'rifles');
  const truck = newTeam(sim, 0, team.node, [{ kind: 'truck', hp: BALANCE.units.truck.hp }]);
  const pick = { t: 'pickup', team: truck.id, passenger: team.id } as const;
  command(sim, 1, pick);
  command(sim, 0, { ...pick, passenger: teamOf(sim, 1, 'rifles').id });
  command(sim, 0, { ...pick, team: teamOf(sim, 0, 'head').id });
  team.members.push({ kind: 'agent', hp: 60 });
  command(sim, 0, pick);
  team.members.pop();
  truck.cargo = { kind: 'object', mission: 0 };
  command(sim, 0, pick);
  truck.cargo = null;
  assert.equal(truck.orders.length, 0);
  command(sim, 0, pick);
  command(sim, 0, { t: 'go', team: team.id, node: 5, site: -1 });
  run(sim, 1);
  assert.equal(truck.members.length, 1);
  assert.equal(truck.orders.length, 0);
});
