// The line of a team's orders shows the way it really takes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { command } from '../src/sim/commands.ts';
import { distance } from '../src/sim/city.ts';
import { viewFor } from '../src/sim/view.ts';
import { Lines } from '../src/ui/lines.ts';
import { city, match, put, run, teamOf } from './helpers.ts';

const stations = city.sites.filter((s) => s.kind === 'station').sort((a, b) => a.x - b.x);
const [west, east] = [stations[0], stations[stations.length - 1]];
const node = (id: number) => [city.nodes[id].x, city.nodes[id].y];
/** Every leg starts where the one before it ended. */
const unbroken = (legs: Array<{ points: number[] }>) => {
  for (let i = 1; i < legs.length; i++) assert.deepEqual(legs[i].points.slice(0, 2), legs[i - 1].points.slice(-2));
};

test('the line shows the ride a team will take, and the stations are the ones it uses', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const sim = match(seed);
    const lines = new Lines(city);
    const t = teamOf(sim, 0, 'rifles');
    const far = [...city.sites].sort((a, b) => distance(b.x, b.y, t.x, t.y) - distance(a.x, a.y, t.x, t.y))[0];
    command(sim, 0, { t: 'go', team: t.id, node: -1, site: far.id });
    run(sim, 1);
    const own = () => viewFor(sim, 0).own.find((o) => o.id === t.id)!;
    const said = own().metro!;
    assert.ok(said);
    const legs = lines.build(viewFor(sim, 0), t.id, -1).orders;
    unbroken(legs);
    const ride = legs.filter((l) => l.ride);
    assert.deepEqual(ride.map((l) => l.points), [[...node(city.sites[said[0]].node), ...node(city.sites[said[1]].node)]]);
    assert.deepEqual(legs[legs.length - 1].points.slice(-2), node(far.node));

    const riding = () => viewFor(sim, 0).teams.find((o) => o.id === t.id)!.ride === 3;
    run(sim, 400, riding);
    assert.ok(riding());
    assert.deepEqual(own().metro, said);
    const during = lines.build(viewFor(sim, 0), t.id, -1).orders;
    unbroken(during);
    assert.deepEqual(during[0].ride, said);
    assert.deepEqual(during[0].points.slice(-2), node(city.sites[said[1]].node));

    run(sim, 20, () => !riding());
    assert.deepEqual(own().metro, []);
    assert.equal(lines.rideOf(viewFor(sim, 0), t.id), null);
    assert.ok(lines.build(viewFor(sim, 0), t.id, -1).orders.every((l) => !l.ride));
  }
});

test('the line stays on the streets for those who cannot ride, and when a rival holds the station', () => {
  const sim = match();
  const lines = new Lines(city);
  const t = teamOf(sim, 0, 'rifles');
  const legs = () => lines.build(viewFor(sim, 0), t.id, -1).orders;
  const go = () => {
    put(sim, t, west.id);
    command(sim, 0, { t: 'go', team: t.id, node: -1, site: east.id });
    run(sim, 0.1);
  };
  go();
  assert.deepEqual(legs().map((l) => l.ride), [[west.id, east.id]]);
  t.members[0].kind = 'armour';
  go();
  assert.deepEqual(legs().map((l) => l.ride), [null]);
  t.members[0].kind = 'rifles';
  sim.world.sites[east.id].owner = 1;
  go();
  const metro = viewFor(sim, 0).own.find((o) => o.id === t.id)!.metro;
  assert.ok(metro && !metro.includes(east.id));
  assert.deepEqual(legs().flatMap((l) => l.ride ?? []), metro);
});

test('a ride later in the chain of orders is drawn too', () => {
  const sim = match();
  const t = teamOf(sim, 0, 'rifles');
  put(sim, t, west.id);
  const near = city.edges.find((e) => !e.metro && e.a === west.node)!.b;
  command(sim, 0, { t: 'go', team: t.id, node: near, site: -1 });
  command(sim, 0, { t: 'go', team: t.id, node: -1, site: east.id, queue: true });
  run(sim, 0.1);
  assert.equal(viewFor(sim, 0).own.find((o) => o.id === t.id)!.metro?.length, 0);
  const lines = new Lines(city);
  const { orders } = lines.build(viewFor(sim, 0), t.id, -1);
  unbroken(orders);
  assert.equal(orders.filter((l) => l.ride).length, 1);
  assert.equal(lines.rideOf(viewFor(sim, 0), t.id)?.[1], east.id);
});

test('an order in the middle of a street shows the ride before the team has reached the corner', () => {
  const sim = match();
  const lines = new Lines(city);
  const t = teamOf(sim, 0, 'rifles');
  put(sim, t, west.id);
  const street = city.edges.filter((e) => !e.metro && (e.a === west.node || e.b === west.node)).sort((a, b) => b.length - a.length)[0];
  command(sim, 0, { t: 'go', team: t.id, node: street.a === west.node ? street.b : street.a, site: -1 });
  run(sim, 1);
  assert.ok(t.edge >= 0);
  command(sim, 0, { t: 'go', team: t.id, node: -1, site: east.id });
  run(sim, 0.1);
  assert.equal(viewFor(sim, 0).own.find((o) => o.id === t.id)!.metro, null);
  assert.equal(lines.rideOf(viewFor(sim, 0), t.id)?.[1], east.id);
  const { orders } = lines.build(viewFor(sim, 0), t.id, -1);
  unbroken(orders);
  assert.equal(orders.filter((l) => l.ride).length, 1);
  run(sim, 60, () => viewFor(sim, 0).teams.find((o) => o.id === t.id)!.ride === 3);
  assert.equal(viewFor(sim, 0).own.find((o) => o.id === t.id)!.metro?.[1], east.id);
});
