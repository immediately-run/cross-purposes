// Finding out what a rival is up to. It works the same whatever their mission is: orders come from the
// Head, so whoever gets close to it listens in. An agent nearby hears most, a telecom site from further off.
import { distance } from './city.ts';
import { tell, undercover, underground, type Sim } from './sim.ts';
import { hotSite } from './missions.ts';
import type { Mission } from './types.ts';

/** What is known of a rival: 0 nothing, 1 what kind of mission, 2 where as well, 3 how far along as well. */
export type Level = 0 | 1 | 2 | 3;

export const levelOf = (sim: Sim, heard: number): Level => Math.min(3, Math.floor(heard / sim.bal.intel.level)) as Level;

export function stepIntel(sim: Sim, seconds: number): void {
  const { world, city, bal } = sim;
  const { agent, wire } = bal.intel;
  world.players.forEach((rival, r) => {
    if (rival.out >= 0) return;
    const head = world.teams.find((t) => t.owner === r && t.members.some((m) => m.kind === 'head'));
    if (!head || underground(sim, head)) return;
    world.players.forEach((player, p) => {
      if (p === r || player.out >= 0) return;
      const before = levelOf(sim, player.heard[r]);
      if (before === 3) return;
      const shadowed = world.teams.some((t) => t.owner === p && !underground(sim, t) && undercover(world, t) && distance(t.x, t.y, head.x, head.y) <= agent.range);
      const wired = world.sites.some((s, i) => s.owner === p && city.sites[i].kind === 'comms' && distance(city.sites[i].x, city.sites[i].y, head.x, head.y) <= wire.range);
      const speed = shadowed ? agent.speed : wired ? wire.speed : 0;
      if (speed === 0) return;
      player.heard[r] += speed * seconds;
      const level = levelOf(sim, player.heard[r]);
      if (level === before) return;
      tell(sim, { to: p, t: 'intel', player: r, level });
      // They notice that, but not who it was.
      tell(sim, { to: r, t: 'overheard', level });
    });
  });
}

/** The places a rival still has to deal with, the next one first. The hidden person stays hidden. */
export function placesOf(m: Mission): number[] {
  if (m.stage === 2) return [hotSite(m)];
  const left = m.sites.filter((s) => !m.done.includes(s));
  // What is needed only at the very end comes last anyway.
  return m.kind === 'data' && m.done.length >= 2 ? [m.sites[3]] : left;
}
