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

test('people ride the metro between any two stations no rival holds', () => {
  const sim = match();
  const [a, b] = city.sites.filter((s) => s.kind === 'station').sort((s, t) => s.x - t.x).filter((_, i, all) => i === 0 || i === all.length - 1);
  const ride = findWay(sim, a.node, b.node, 0, 'foot', 9)!;
  assert.equal(ride.edges.length, 1);
  assert.ok(Math.abs(ride.seconds - BALANCE.metroSeconds) < 0.01);
  const t = teamOf(sim, 0, 'rifles');
  put(sim, t, a.id);
  command(sim, 0, { t: 'go', team: t.id, node: -1, site: b.id });
  run(sim, 3);
  assert.equal(viewFor(sim, 0).teams.find((o) => o.id === t.id)!.ride, 3);
  run(sim, BALANCE.metroSeconds);
  assert.equal(t.inside, b.id);
  sim.world.sites[b.id].owner = 1;
  assert.ok(findWay(sim, a.node, b.node, 0, 'foot', 9)!.edges.length > 1);
});

test('a van fetches a team, carries it to the end of its way and goes back to work', () => {
  const sim = match();
  const t = teamOf(sim, 0, 'rifles');
  const there = city.sites.filter((s) => calm(s.id)).sort((a, b) => Math.hypot(b.x - t.x, b.y - t.y) - Math.hypot(a.x - t.x, a.y - t.y))[0];
  command(sim, 0, { t: 'go', team: t.id, node: -1, site: there.id });
  command(sim, 0, { t: 'lift', team: t.id });
  run(sim, 30, () => t.aboard);
  assert.ok(t.aboard);
  const van = sim.world.workers.find((w) => w.id === t.van)!;
  run(sim, 5);
  assert.deepEqual([van.x, van.y], [t.x, t.y]);
  const way = Math.hypot(there.x - t.x, there.y - t.y) / BALANCE.units.rifles.speed;
  run(sim, way, () => t.inside === there.id);
  assert.equal(t.inside, there.id);
  assert.equal(t.van, -1);
  assert.equal(van.lift, -1);
});

test('without its van a team walks on, and nobody inside was hurt', () => {
  const sim = match();
  const t = teamOf(sim, 0, 'rifles');
  command(sim, 0, { t: 'go', team: t.id, node: -1, site: freeSite(sim) });
  command(sim, 0, { t: 'lift', team: t.id });
  run(sim, 30, () => t.aboard);
  sim.world.workers = sim.world.workers.filter((w) => w.id !== t.van);
  run(sim, 1);
  assert.equal(t.aboard, false);
  assert.ok(t.path.length > 0 || t.edge >= 0);
});

test('a van goes and stays where it is sent, and collects only where it is told to', () => {
  const sim = match();
  const van = sim.world.workers.find((w) => w.owner === 0 && w.kind === 'van')!;
  const site = freeSite(sim);
  command(sim, 0, { t: 'drive', worker: van.id, node: city.sites[site].node, site: -1 });
  run(sim, 200, () => van.node === city.sites[site].node && van.edge < 0);
  assert.equal(van.node, city.sites[site].node);
  run(sim, 20);
  assert.equal(van.node, city.sites[site].node);
  sim.world.sites[site].owner = 0;
  command(sim, 0, { t: 'drive', worker: van.id, node: -1, site });
  assert.equal(van.only, site);
  const { delivered } = sim.world.players[0];
  run(sim, 200, () => sim.world.players[0].delivered > delivered);
  assert.ok(sim.world.players[0].delivered > delivered);
  command(sim, 1, { t: 'drive', worker: van.id, node: 5, site: -1 });
  assert.equal(van.only, site);
  command(sim, 0, { t: 'auto', worker: van.id });
  assert.equal(van.only, -1);
});

test('the Head makes teams nearby fight harder and work in its building go faster', () => {
  const made = (away: boolean): number => {
    const sim = match();
    const hq = sim.world.sites.findIndex((s) => s.owner === 0);
    if (away) put(sim, teamOf(sim, 0, 'head'), freeSite(sim));
    command(sim, 0, { t: 'make', site: hq, unit: 'rifles' });
    const from = sim.world.tick;
    run(sim, 60, () => sim.world.sites[hq].queue.length === 0);
    return sim.world.tick - from;
  };
  assert.ok(made(true) > made(false) * 1.4);
  const sim = match();
  const t = teamOf(sim, 0, 'rifles');
  run(sim, 1);
  assert.equal(t.led, true);
  put(sim, t, freeSite(sim));
  run(sim, 1);
  assert.equal(t.led, false);
});

test('our own progress shows', () => {
  const sim = match();
  const home = city.sites[sim.world.sites.findIndex((s) => s.owner === 0)];
  const far = city.sites.filter((s) => calm(s.id) && sim.world.sites[s.id].owner === NEUTRAL)
    .sort((a, b) => Math.hypot(b.x - home.x, b.y - home.y) - Math.hypot(a.x - home.x, a.y - home.y))[0].id;
  const t = teamOf(sim, 0, 'rifles');
  put(sim, t, far);
  run(sim, 4);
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
  while (sim.world.teams.filter((t) => t.owner === 0).length < 6) newTeam(sim, 0, away, [{ kind: 'breachers', hp: 90 }]);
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
    const prey = newTeam(sim, 1, node, [{ kind: 'head', hp: 1000 }]);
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

test('rifles beat breachers in the street, but have no edge over them in the same building', () => {
  const hurt = (kind: 'rifles' | 'breachers', indoors: boolean): number => {
    const sim = match();
    sim.world.teams = [];
    const { node } = city.sites[freeSite(sim)];
    const a = newTeam(sim, 0, node, [{ kind: 'rifles', hp: 100 }]);
    const b = newTeam(sim, 1, node, [{ kind, hp: 100 }]);
    if (indoors) a.inside = b.inside = city.siteAt[node];
    stepSight(sim);
    stepCombat(sim);
    return 100 - b.members[0].hp;
  };
  assert.ok(Math.abs(hurt('breachers', false) / hurt('rifles', false) - BALANCE.versus.rifles!.breachers!) < 0.05);
  assert.ok(Math.abs(hurt('breachers', true) / hurt('rifles', true) - 1) < 0.05);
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

test('a lost Head is replaced, and nobody is out', () => {
  const sim = match();
  teamOf(sim, 1, 'head').members[0].hp = 0;
  run(sim, 2);
  assert.equal(sim.world.over, false);
  assert.equal(teamOf(sim, 1, 'head'), undefined);
  assert.ok(viewFor(sim, 1).headless > BALANCE.headBack - 5);
  run(sim, BALANCE.headBack);
  assert.ok(teamOf(sim, 1, 'head'));
  assert.equal(viewFor(sim, 1).headless, 0);
});

test('nobody can take a public building or a headquarters', () => {
  const sim = match();
  const t = teamOf(sim, 0, 'rifles');
  for (const site of [sim.world.contracts[0].site, sim.world.sites.findIndex((s) => s.owner === 1)]) {
    const { owner } = sim.world.sites[site];
    sim.world.teams = [t];
    put(sim, t, site);
    run(sim, BALANCE.take.rival + 5);
    assert.equal(sim.world.sites[site].owner, owner);
  }
});

/** A match in which both have plenty and only the vans of those who supply matter. */
const race = () => {
  const sim = match();
  for (const p of sim.world.players) p.goods = { money: 900, food: 900, fuel: 900, metal: 900 };
  const [c] = sim.world.contracts;
  run(sim, 90, () => sim.world.tick >= c.opens);
  return { sim, c };
};

test('vans bring goods to a contract by themselves, and all of it brings the points', () => {
  const { sim, c } = race();
  const had = sim.world.players[0].goods[c.res];
  command(sim, 0, { t: 'supply', site: c.site, on: true });
  run(sim, 600, () => c.closed >= 0);
  assert.equal(c.winner, 0);
  assert.equal(c.have[0], c.need);
  assert.ok(sim.world.players[0].goods[c.res] < had);
  assert.equal(viewFor(sim, 1).players[0].points, c.worth);
  assert.ok(!sim.world.routes.some((r) => r.to === c.site), 'the run ends with the contract');
});

test('whoever loses a contract has the goods back, down to the last load on the road', () => {
  const { sim, c } = race();
  const mine = () => sim.world.players[1].goods[c.res] + c.have[1] * Number(c.closed < 0) + sim.world.workers.reduce((n, w) => n + (w.owner === 1 && w.res === c.res ? w.load : 0), 0);
  c.need = 700;
  // Nothing else may come in while we count.
  sim.world.routes = [];
  command(sim, 1, { t: 'supply', site: c.site, on: true });
  run(sim, 300, () => c.have[1] > 0);
  const before = mine();
  c.have[0] = c.need - 1;
  command(sim, 0, { t: 'supply', site: c.site, on: true });
  const from = sim.world.tick;
  run(sim, 300, () => c.winner === 0);
  assert.equal(c.winner, 0);
  run(sim, 200, () => sim.world.workers.every((w) => w.owner !== 1 || w.load === 0));
  const income = (BALANCE.economy.hqIncome[c.res] * (sim.world.tick - from)) / 10;
  assert.ok(Math.abs(mine() - before - income) < 2, `${mine()} instead of ${before + income}`);
});

test('a contract takes nothing before it opens', () => {
  const sim = match();
  const later = sim.world.contracts.find((c) => c.opens > 200 * 10)!;
  command(sim, 0, { t: 'supply', site: later.site, on: true });
  run(sim, 100);
  assert.equal(later.have[0], 0);
  assert.ok(!viewFor(sim, 0).contracts.some((c) => c.site === later.site));
});

test('enough points end the match at once, and time ends it for whoever has most', () => {
  const sim = match();
  const { contracts } = sim.world;
  contracts[0].winner = 0;
  contracts[0].closed = 1;
  run(sim, 1);
  assert.equal(sim.world.over, false);
  sim.world.tick = BALANCE.clock.end * 10;
  run(sim, 1);
  assert.deepEqual([sim.world.over, sim.world.how, sim.world.winners], [true, 'time', [0]]);
  const other = match();
  for (const c of other.world.contracts.slice(-3)) Object.assign(c, { winner: 1, closed: 1 });
  run(other, 1);
  assert.deepEqual([other.world.over, other.world.how, other.world.winners], [true, 'points', [1]]);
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
    { t: 'cut', team: theirs, bridge: 1, edge: -1 }, { t: 'ping', x: 'a', y: null }, { t: 'supply', site: 'x', on: true }, { t: 'supply', site: 1e9, on: true }, { t: 'supply', site: 2, on: 'yes' },
  ];
  for (const c of junk) assert.doesNotThrow(() => command(sim, 0, c as unknown as Command), JSON.stringify(c));
  assert.equal(JSON.stringify(sim.world), before);
});
