// The contracts of the city: a public building needs goods, everybody may bring them, and whoever has
// brought all of it first gets the points. Nothing about them is secret once they are posted.
import { RATE, tellAll, type Sim } from './sim.ts';
import { NEUTRAL, type Contract, type Worker, type World } from './types.ts';

/** Everybody has been told about it. */
export const posted = (sim: Sim, c: Contract): boolean => sim.world.tick >= c.opens - sim.bal.contracts.lead * RATE;

/** Goods are accepted. */
export const isOpen = (world: World, c: Contract): boolean => world.tick >= c.opens && c.closed < 0;

export const pointsOf = (world: World, player: number): number =>
  world.contracts.reduce((n, c) => n + (c.winner === player ? c.worth : 0), 0);

export const broughtBy = (world: World, player: number): number => world.contracts.reduce((n, c) => n + c.have[player], 0);

export const contractAt = (world: World, site: number): Contract | undefined => world.contracts.find((c) => c.site === site);

/** Whether this player still needs loads for the contract at a site. */
export function wanted(world: World, site: number): boolean {
  const c = contractAt(world, site);
  return c !== undefined && isOpen(world, c);
}

/** A van or truck has unloaded at a contract; false if nobody takes it any more. */
export function deliver(sim: Sim, w: Worker, site: number): boolean {
  const { world, bal } = sim;
  const c = contractAt(world, site);
  if (!c || !isOpen(world, c) || w.res !== c.res) return false;
  const before = c.have[w.owner];
  c.have[w.owner] = Math.min(c.need, before + w.load);
  const near = c.need * bal.contracts.warnAt;
  if (before < near && c.have[w.owner] >= near && c.have[w.owner] < c.need) tellAll(sim, { to: 0, t: 'close', player: w.owner, site });
  if (c.have[w.owner] < c.need) return true;
  close(sim, c, w.owner);
  return true;
}

function close(sim: Sim, c: Contract, winner: number): void {
  const { world, bal } = sim;
  c.winner = winner;
  c.closed = world.tick;
  world.routes = world.routes.filter((r) => r.kind !== 'haul' || r.to !== c.site);
  // The others have more to bring to the next one.
  world.players.forEach((p, i) => {
    if (i !== winner) p.goods[c.res] += Math.floor(c.have[i] * bal.contracts.back);
  });
  tellAll(sim, { to: 0, t: 'won', player: winner, site: c.site, worth: c.worth });
}

export function stepContracts(sim: Sim): void {
  const { world, bal } = sim;
  for (const c of world.contracts) {
    if (world.tick === Math.max(5, c.opens - bal.contracts.lead * RATE)) tellAll(sim, { to: 0, t: 'posted', site: c.site });
    if (world.tick === c.opens && c.opens > 0) tellAll(sim, { to: 0, t: 'opened', site: c.site });
    if (c.closes > 0 && c.closed < 0 && world.tick >= c.closes) {
      const most = Math.max(...c.have);
      const first = c.have.flatMap((n, p) => (n === most && most > 0 ? [p] : []));
      close(sim, c, first.length === 1 ? first[0] : NEUTRAL);
    }
  }
}

export function finish(sim: Sim, winners: number[], how: 'points' | 'time'): void {
  const { world } = sim;
  if (world.over) return;
  world.over = true;
  world.winners = winners;
  world.how = how;
  tellAll(sim, { to: 0, t: 'over' });
}

export function stepEnd(sim: Sim): void {
  const { world, bal } = sim;
  const points = world.players.map((_, p) => pointsOf(world, p));
  const first = points.findIndex((n) => n >= bal.contracts.goal);
  if (first >= 0) return finish(sim, [first], 'points');
  if (world.tick < bal.clock.end * RATE && world.contracts.some((c) => c.closed < 0)) return;
  // Points first; then whoever has brought the city most.
  const rank = world.players.map((_, p) => points[p] * 1e6 + broughtBy(world, p));
  const best = Math.max(...rank);
  finish(sim, rank.flatMap((n, p) => (n === best ? [p] : [])), world.contracts.some((c) => c.closed < 0) ? 'time' : 'points');
}
