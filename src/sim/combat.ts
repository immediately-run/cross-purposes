// Shooting. Teams fight whatever hostile thing is in range and in sight; only so many of a team can
// fire along a street at once, so numbers help most when they come from two sides.
import { clearLine, distance } from './city.ts';
import { calmFor, onFoot, random, RATE, tell, tellAll, underground, type Sim } from './sim.ts';
import { NEUTRAL, type Team, type UnitKind, type Worker } from './types.ts';

/** Combat runs twice a second. */
export const COMBAT_STEP = 0.5;

export const armed = (sim: Sim, t: Team): boolean => t.members.some((m) => sim.bal.units[m.kind].dps > 0);

const fights = (sim: Sim, kind: UnitKind): boolean => sim.bal.units[kind].dps >= 8;

export const soldiers = (sim: Sim, t: Team): boolean => t.members.some((m) => fights(sim, m.kind));

/** Whether `a` may shoot at `b` right now. */
export function canHit(sim: Sim, a: Team, b: Team): boolean {
  if (a.owner === b.owner || underground(sim, a) || underground(sim, b)) return false;
  const together = a.inside >= 0 && a.inside === b.inside;
  if (together) return true;
  const d = distance(a.x, a.y, b.x, b.y);
  const { range, rangeInside } = sim.bal.combat;
  if (d > (a.inside >= 0 ? rangeInside : range)) return false;
  return clearLine(sim.city, a.x, a.y, b.x, b.y);
}

const versus = (sim: Sim, a: UnitKind, b: UnitKind): number => sim.bal.versus[a]?.[b] ?? 1;

export function stepCombat(sim: Sim): void {
  const { world, bal } = sim;
  const wounds = new Map<{ hp: number }, number>();
  const hurt = (who: { hp: number }, by: number) => wounds.set(who, (wounds.get(who) ?? 0) + by);

  for (const a of world.teams) {
    // Nobody shoots out of a van.
    if (!armed(sim, a) || a.aboard) continue;
    let target: Team | null = null;
    let least = Infinity;
    for (const b of world.teams) {
      if (!canHit(sim, a, b)) continue;
      // Quiet teams only shoot back.
      if (a.stance === 'quiet' && calmFor(world, a) > 5) continue;
      const wanted = a.orders[0]?.t === 'chase' && a.orders[0].team === b.id;
      const d = wanted ? -1 : distance(a.x, a.y, b.x, b.y);
      if (d < least) {
        least = d;
        target = b;
      }
    }
    let prey: Worker | null = null;
    if (!target && a.stance === 'engage') {
      least = a.inside >= 0 ? bal.combat.rangeInside : bal.combat.range;
      for (const w of world.workers) {
        if (w.owner === a.owner) continue;
        const d = distance(a.x, a.y, w.x, w.y);
        if (d < least && clearLine(sim.city, a.x, a.y, w.x, w.y)) {
          least = d;
          prey = w;
        }
      }
    }
    if (!target && !prey) continue;
    a.fought = world.tick;
    if (target) {
      if (calmFor(world, target) > 12) tell(sim, { to: target.owner, t: 'attack', x: target.x, y: target.y });
      target.fought = world.tick;
    } else if (prey && world.tick % 50 === 0) tell(sim, { to: prey.owner, t: 'attack', x: prey.x, y: prey.y });

    const shooters = a.members.filter((m) => bal.units[m.kind].dps > 0)
      .sort((m, n) => bal.units[n.kind].dps - bal.units[m.kind].dps)
      .slice(0, bal.combat.frontage);
    const spirit = a.led ? bal.lead.fight : 1;
    const van = target?.aboard ? world.workers.find((w) => w.id === target.van) : undefined;
    for (const m of shooters) {
      const power = bal.units[m.kind].dps * COMBAT_STEP * spirit;
      if (prey) hurt(prey, power * versus(sim, m.kind, prey.kind));
      if (!target) continue;
      // The van has to go first.
      if (van) {
        hurt(van, power * versus(sim, m.kind, 'van'));
        continue;
      }
      // Everybody goes for what they are good against, and otherwise for whoever is in front.
      let pick = target.members[Math.floor(random(world) * target.members.length)];
      for (const n of target.members) if (versus(sim, m.kind, n.kind) > versus(sim, m.kind, pick.kind)) pick = n;
      const covered = target.inside >= 0 && onFoot(pick.kind) && m.kind !== 'breachers' ? bal.combat.cover : 1;
      // Room by room, nobody has an edge over breachers.
      const edge = versus(sim, m.kind, pick.kind);
      const close = pick.kind === 'breachers' && target.inside >= 0 && a.inside === target.inside;
      hurt(pick, power * (close ? Math.min(1, edge) : edge) * covered);
    }
  }
  for (const [who, by] of wounds) who.hp -= by;
  bury(sim);
}

/** Take away the dead, and see whether a Head is among them. */
function bury(sim: Sim): void {
  const { world } = sim;
  const nearestFoe = (x: number, y: number, owner: number): number => {
    let who = NEUTRAL;
    let least = 260;
    for (const t of world.teams) {
      const d = distance(x, y, t.x, t.y);
      if (t.owner !== owner && d < least) {
        least = d;
        who = t.owner;
      }
    }
    return who;
  };
  for (const t of world.teams) {
    for (const m of t.members) {
      if (m.hp > 0) continue;
      const by = nearestFoe(t.x, t.y, t.owner);
      for (const to of new Set([t.owner, by])) {
        if (to !== NEUTRAL) tell(sim, { to, t: 'killed', unit: m.kind, owner: t.owner, x: t.x, y: t.y });
      }
      if (m.kind !== 'head') continue;
      world.players[t.owner].back = world.tick + sim.bal.headBack * RATE;
      tellAll(sim, { to: 0, t: 'headless', player: t.owner });
    }
    t.members = t.members.filter((m) => m.hp > 0);
  }
  world.teams = world.teams.filter((t) => t.members.length > 0);

  for (const w of world.workers) {
    if (w.hp > 0) continue;
    const by = nearestFoe(w.x, w.y, w.owner);
    for (const to of new Set([w.owner, by])) {
      if (to !== NEUTRAL) tell(sim, { to, t: 'killed', unit: w.kind, owner: w.owner, x: w.x, y: w.y });
    }
    if (w.load > 0 && by !== NEUTRAL) {
      const amount = Math.round(w.load * sim.bal.economy.lootShare);
      world.players[by].goods[w.res] += amount;
      tell(sim, { to: by, t: 'loot', res: w.res, amount });
    }
    for (const j of world.jobs) if (j.crew === w.id) j.crew = -1;
  }
  world.workers = world.workers.filter((w) => w.hp > 0);
}
