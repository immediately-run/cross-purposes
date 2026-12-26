// Who sees what, and whom a leader inspires.
import { clearLine, distance, type City } from './city.ts';
import { levelOf } from './intel.ts';
import { undercover, underground, type Sim } from './sim.ts';
import { NEUTRAL } from './types.ts';

/** Which sites each site looks out on. Houses do not move, so it is worked out once. */
const outlooks = new WeakMap<City, { range: number; from: Array<number[] | undefined> }>();

function outlook(city: City, site: number, near: number, range: number): number[] {
  let known = outlooks.get(city);
  if (!known || known.range !== range) outlooks.set(city, (known = { range, from: [] }));
  const at = city.nodes[city.sites[site].node];
  return (known.from[site] ??= city.sites.flatMap((s, i) => {
    const to = city.nodes[s.node];
    const d = distance(at.x, at.y, to.x, to.y);
    return d <= near || (d <= range && clearLine(city, at.x, at.y, to.x, to.y)) ? [i] : [];
  }));
}

export function stepSight(sim: Sim): void {
  const { world, city, bal, sight } = sim;
  const { near, far, site: siteRange } = bal.sight;
  world.players.forEach((player, p) => {
    const mine = sight[p];
    mine.teams.clear();
    mine.workers.clear();
    mine.sites.fill(0);
    // Whoever is out watches the rest of the match.
    const all = player.out >= 0 || world.over;
    // x, y, range, and the range within which walls do not matter; first those that move, then the buildings.
    const eyes: number[] = [];
    for (const t of world.teams) if (t.owner === p && !underground(sim, t)) eyes.push(t.x, t.y, far, near);
    for (const w of world.workers) if (w.owner === p) eyes.push(w.x, w.y, near, near);
    const moving = eyes.length;
    const ears: number[] = [];
    world.sites.forEach((s, i) => {
      if (s.owner !== p) return;
      const at = city.nodes[city.sites[i].node];
      eyes.push(at.x, at.y, siteRange, near);
      if (city.sites[i].kind === 'comms') ears.push(at.x, at.y);
      for (const o of outlook(city, i, near, siteRange)) mine.sites[o] = 1;
    });
    const sees = (x: number, y: number, hidden: boolean, count = eyes.length): boolean => {
      if (all) return true;
      for (let i = 0; i < count; i += 4) {
        const range = eyes[i + 2];
        const dx = eyes[i] - x;
        if (dx > range || dx < -range) continue;
        const d = distance(eyes[i], eyes[i + 1], x, y);
        if (d <= eyes[i + 3]) return true;
        if (!hidden && d <= range && clearLine(city, eyes[i], eyes[i + 1], x, y)) return true;
      }
      return false;
    };
    // Telecom sites hear whatever moves around them, walls or not.
    const hears = (x: number, y: number): boolean => {
      for (let i = 0; i < ears.length; i += 2) if (distance(ears[i], ears[i + 1], x, y) <= bal.sight.comms) return true;
      return false;
    };
    for (const t of world.teams) {
      if (t.owner === p) mine.teams.add(t.id);
      // Whoever follows a mission live knows who carries what it is about.
      else if (t.cargo && t.cargo.mission === t.owner && !underground(sim, t) && levelOf(sim, player.heard[t.owner]) === 3) mine.teams.add(t.id);
      else if (underground(sim, t) && !all) continue;
      else if (t.inside >= 0 && undercover(world, t) && !all) {
        // An agent indoors is found out only by somebody in the same building.
        if (world.teams.some((o) => o.owner === p && o.inside === t.inside)) mine.teams.add(t.id);
      } else if (sees(t.x, t.y, undercover(world, t) || t.inside >= 0) || (t.inside < 0 && !undercover(world, t) && hears(t.x, t.y))) mine.teams.add(t.id);
    }
    for (const w of world.workers) if (w.owner === p || sees(w.x, w.y, false) || hears(w.x, w.y)) mine.workers.add(w.id);
    world.sites.forEach((s, i) => {
      const at = city.nodes[city.sites[i].node];
      const old = player.seen[i];
      const seen = s.owner === p || mine.sites[i] === 1 || sees(at.x, at.y, false, moving);
      if (seen) mine.sites[i] = 1;
      // Nobody has to be there to notice that one of our own buildings is gone.
      else if (old?.[0] !== p) return;
      if (old && old[0] === s.owner && old[1] === s.facility) return;
      player.seen[i] = [s.owner, s.facility];
    });
    for (const l of world.links) {
      if (l.hp <= 0 || l.known.includes(p)) continue;
      const a = city.nodes[l.a];
      const b = city.nodes[l.b];
      if (sees(a.x, a.y, l.kind === 'tunnel') || sees(b.x, b.y, l.kind === 'tunnel')) l.known.push(p);
    }
  });
}

/** Teams with a leader nearby fight harder and work faster. */
export function stepLead(sim: Sim): void {
  const { world, bal } = sim;
  const leaders = world.teams.flatMap((t) => {
    if (t.owner === NEUTRAL || underground(sim, t)) return [];
    const by = t.members.some((m) => m.kind === 'head') ? 2 : t.members.some((m) => m.kind === 'lieutenant') ? 1 : 0;
    return by === 0 ? [] : [{ t, by, range: by === 2 ? bal.lead.head.range : bal.lead.lieutenant.range }];
  });
  for (const t of world.teams) {
    t.led = 0;
    for (const l of leaders) if (l.t.owner === t.owner && l.by > t.led && distance(l.t.x, l.t.y, t.x, t.y) <= l.range) t.led = l.by as 1 | 2;
  }
}
