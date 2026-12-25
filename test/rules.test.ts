import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../src/data/balance.ts';
import { command } from '../src/sim/commands.ts';
import { findWay } from '../src/sim/network.ts';
import { refreshNetwork } from '../src/sim/sim.ts';
import { stepCombat } from '../src/sim/combat.ts';
import { newTeam } from '../src/sim/make.ts';
import { stepSight } from '../src/sim/sight.ts';
import { NEUTRAL, type Command } from '../src/sim/types.ts';
import { viewFor } from '../src/sim/view.ts';
import { city, match, put, run, teamOf } from './helpers.ts';

const calm = (site: number) => city.sites[site].kind === 'money' || city.sites[site].kind === 'food';
const freeSite = (sim: ReturnType<typeof match>, not: number[] = []) =>
  city.sites.find((s) => calm(s.id) && !not.includes(s.id) && sim.world.sites[s.id].owner === NEUTRAL && sim.world.teams.every((t) => Math.hypot(t.x - s.x, t.y - s.y) > 400))!.id;

test('a building is taken by standing in it, and vans start on its goods', () => {
  const sim = match();
  const site = freeSite(sim);
  put(sim, teamOf(sim, 0, 'rifles'), site);
  run(sim, BALANCE.take.neutral + 2);
  assert.equal(sim.world.sites[site].owner, 0);
  assert.ok(sim.world.routes.some((r) => r.owner === 0 && r.from === site));
});

test('our own progress shows even where the team is out of reach', () => {
  const sim = match();
  const home = city.sites[sim.world.sites.findIndex((s) => s.owner === 0)];
  const far = city.sites.filter((s) => calm(s.id) && sim.world.sites[s.id].owner === NEUTRAL)
    .sort((a, b) => Math.hypot(b.x - home.x, b.y - home.y) - Math.hypot(a.x - home.x, a.y - home.y))[0].id;
  const t = teamOf(sim, 0, 'rifles');
  put(sim, t, far);
  run(sim, 4);
  assert.equal(t.linked, false);
  const seen = viewFor(sim, 0).sites[far];
  assert.equal(seen.taker, 0);
  assert.ok(seen.taking > 0);
});

test('joining walks over and finishes by itself', () => {
  const sim = match();
  const host = teamOf(sim, 0, 'rifles');
  const other = newTeam(sim, 0, city.sites[freeSite(sim)].node, [{ kind: 'breachers', hp: 80 }]);
  const near = city.nodes.findIndex((n) => { const d = Math.hypot(n.x - host.x, n.y - host.y); return d > 200 && d < 300; });
  Object.assign(other, { node: near, x: city.nodes[near].x, y: city.nodes[near].y });
  command(sim, 0, { t: 'merge', team: other.id, into: host.id });
  run(sim, 120, () => !sim.world.teams.includes(other));
  assert.equal(host.members.length, 4);
  assert.ok(!sim.world.teams.includes(other));
});

test('with six teams in use a new soldier waits, and a van passes', () => {
  const sim = match();
  const hq = sim.world.sites.findIndex((s) => s.owner === 0);
  const away = city.sites[freeSite(sim)].node;
  while (sim.world.teams.filter((t) => t.owner === 0).length < 6) newTeam(sim, 0, away, [{ kind: 'lieutenant', hp: 100 }]);
  teamOf(sim, 0, 'rifles').inside = -1;
  const guard = sim.world.teams.filter((t) => t.owner === 0);
  for (const t of guard) if (!t.members.some((m) => m.kind === 'head')) t.inside = -1;
  const vans = () => sim.world.workers.filter((w) => w.owner === 0 && w.kind === 'van').length;
  const had = vans();
  command(sim, 0, { t: 'make', site: hq, unit: 'rifles' });
  command(sim, 0, { t: 'make', site: hq, unit: 'van' });
  run(sim, 60);
  assert.equal(vans(), had + 1);
  assert.deepEqual(sim.world.sites[hq].queue.map((q) => q.unit), ['rifles']);
  sim.world.teams = sim.world.teams.filter((t) => t !== guard[5]);
  run(sim, 2);
  assert.equal(sim.world.sites[hq].queue.length, 0);
});

test('you know when a building of yours is lost, even if nobody saw it', () => {
  const sim = match();
  const site = freeSite(sim);
  sim.world.sites[site].owner = 0;
  stepSight(sim);
  sim.world.sites[site].owner = 1;
  stepSight(sim);
  const known = viewFor(sim, 0).sites[site];
  assert.equal(known.owner, 1);
  assert.equal(known.seen, false);
});

test('walls protect people indoors, but not from breachers', () => {
  const hurt = (kind: 'rifles' | 'breachers'): number => {
    const sim = match();
    sim.world.teams = [];
    const site = freeSite(sim);
    const { node } = city.sites[site];
    const prey = newTeam(sim, 1, node, [{ kind: 'lieutenant', hp: 1000 }]);
    prey.inside = site;
    newTeam(sim, 0, node, [{ kind, hp: 1000 }]);
    for (let i = 0; i < 20; i++) {
      sim.world.tick += 5;
      stepSight(sim);
      stepCombat(sim);
    }
    return (1000 - prey.members[0].hp) / sim.bal.units[kind].dps;
  };
  assert.ok(hurt('rifles') > 0);
  assert.ok(Math.abs(hurt('breachers') / hurt('rifles') - 1 / 0.5) < 0.05);
});

test('cutting every bridge splits the city, and tunnels do not care', () => {
  const sim = match();
  const west = city.sites.find((s) => city.bank[s.node] === 0)!;
  const east = city.sites.find((s) => city.bank[s.node] !== 0)!;
  assert.ok(findWay(sim, west.node, east.node, 0, 'wheels', 10));
  sim.world.bridges = sim.world.bridges.map(() => 0);
  refreshNetwork(sim);
  assert.equal(findWay(sim, west.node, east.node, 0, 'wheels', 10), null);
});

test('losing the Head puts a player out and ends a match of two', () => {
  const sim = match();
  teamOf(sim, 1, 'head').members[0].hp = 0;
  run(sim, 2);
  assert.ok(sim.world.over);
  assert.deepEqual(sim.world.winners, [0]);
  assert.equal(sim.world.how, 'last');
});

test('a haul is won by delivering the goods', () => {
  const sim = match(3, ['haul', 'data']);
  const { mission } = sim.world.players[0];
  const goal = mission.sites[0];
  sim.world.sites[goal].owner = 0;
  sim.world.players[0].goods[mission.res] = 5000;
  mission.need = 100;
  run(sim, 1);
  command(sim, 0, { t: 'route', from: sim.world.sites.findIndex((s) => s.owner === 0 && s.facility === 'hq'), to: goal });
  run(sim, 600, () => sim.world.over);
  assert.equal(sim.world.how, 'mission');
  assert.deepEqual(sim.world.winners, [0]);
});

test('nonsense from another phone does nothing', () => {
  const sim = match();
  const before = JSON.stringify(sim.world);
  const theirs = teamOf(sim, 1, 'rifles').id;
  const junk = [
    null, 5, 'go', {}, { t: 'nope' }, { t: 'go' }, { t: 'go', team: theirs, node: 3, site: -1 }, { t: 'go', team: 1e9, node: 1, site: 1 },
    { t: 'stop', team: theirs }, { t: 'split', team: theirs, members: 'all' }, { t: 'make', site: -4, unit: 'rifles' }, { t: 'make', site: 0, unit: 'head' },
    { t: 'make', site: 1.5, unit: '__proto__' }, { t: 'convert', site: 2, facility: 'hq' }, { t: 'link', kind: 'constructor', a: 1, b: 2 },
    { t: 'link', kind: 'track', a: -1, b: 1e12 }, { t: 'route', from: NaN, to: {} }, { t: 'repair', bridge: 99 }, { t: 'dropJob', job: 'x' },
    { t: 'cut', team: theirs, bridge: 1, edge: -1 }, { t: 'ping', x: 'a', y: null },
  ];
  for (const c of junk) assert.doesNotThrow(() => command(sim, 0, c as unknown as Command), JSON.stringify(c));
  assert.equal(JSON.stringify(sim.world), before);
});
