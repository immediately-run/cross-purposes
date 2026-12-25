// Who sees what, and whom a leader's orders reach.
import { clearLine, distance } from './city.ts';
import { alive, undercover, type Sim } from './sim.ts';
import { NEUTRAL, type Team } from './types.ts';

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
    const eyes: Array<{ x: number; y: number; range: number }> = [];
    for (const t of world.teams) if (t.owner === p && t.linked) eyes.push({ x: t.x, y: t.y, range: far });
    for (const w of world.workers) if (w.owner === p) eyes.push({ x: w.x, y: w.y, range: near });
    world.sites.forEach((s, i) => {
      if (s.owner === p) eyes.push({ ...city.nodes[city.sites[i].node], range: siteRange });
    });
    const sees = (x: number, y: number, hidden: boolean): boolean => {
      if (all) return true;
      for (const e of eyes) {
        const d = distance(e.x, e.y, x, y);
        if (d <= near) return true;
        if (!hidden && d <= e.range && clearLine(city, e.x, e.y, x, y)) return true;
      }
      return false;
    };
    for (const t of world.teams) {
      if (t.owner === p) mine.teams.add(t.id);
      else if (t.inside >= 0 && undercover(world, t) && !all) {
        // An agent indoors is found out only by somebody in the same building.
        if (world.teams.some((o) => o.owner === p && o.inside === t.inside)) mine.teams.add(t.id);
      } else if (sees(t.x, t.y, undercover(world, t) || t.inside >= 0)) mine.teams.add(t.id);
    }
    for (const w of world.workers) if (w.owner === p || sees(w.x, w.y, false)) mine.workers.add(w.id);
    world.sites.forEach((s, i) => {
      const at = city.nodes[city.sites[i].node];
      if (s.owner !== p && !sees(at.x, at.y, false)) return;
      mine.sites[i] = 1;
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

/** Leaders and telecom sites pass orders on, as long as their ranges touch back to the Head. */
export function stepCommand(sim: Sim): void {
  const { world, city, bal } = sim;
  const reach = bal.command;
  world.players.forEach((_, p) => {
    if (!alive(world, p)) return;
    interface Post { x: number; y: number; range: number }
    const posts: Post[] = [];
    const linked: Post[] = [];
    const mine: Team[] = [];
    for (const t of world.teams) {
      if (t.owner !== p) continue;
      mine.push(t);
      for (const m of t.members) {
        if (m.kind === 'head') linked.push({ x: t.x, y: t.y, range: reach.rangeHead });
        if (m.kind === 'lieutenant') posts.push({ x: t.x, y: t.y, range: reach.rangeLieutenant });
      }
    }
    world.sites.forEach((s, i) => {
      if (s.owner !== p) return;
      const range = s.facility === 'hq' ? reach.rangeHq : city.sites[i].kind === 'comms' ? reach.rangeComms : 0;
      if (range) posts.push({ ...city.nodes[city.sites[i].node], range });
    });
    for (let i = 0; i < linked.length; i++) {
      for (let k = posts.length - 1; k >= 0; k--) {
        if (distance(posts[k].x, posts[k].y, linked[i].x, linked[i].y) <= posts[k].range + linked[i].range) linked.push(...posts.splice(k, 1));
      }
    }
    for (const t of mine) t.linked = linked.some((c) => distance(c.x, c.y, t.x, t.y) <= c.range);
  });
  for (const t of world.teams) if (t.owner === NEUTRAL) t.linked = false;
}
