// Who sees what, and whom a leader's orders reach.
import { clearLine, distance, type City } from './city.ts';
import { alive, undercover, type Sim } from './sim.ts';
import { NEUTRAL, type Team } from './types.ts';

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
    // Triples of x, y and range; first those that move, then the buildings.
    const eyes: number[] = [];
    for (const t of world.teams) if (t.owner === p && t.linked) eyes.push(t.x, t.y, far);
    for (const w of world.workers) if (w.owner === p) eyes.push(w.x, w.y, near);
    const moving = eyes.length;
    world.sites.forEach((s, i) => {
      if (s.owner !== p) return;
      const at = city.nodes[city.sites[i].node];
      eyes.push(at.x, at.y, siteRange);
      for (const o of outlook(city, i, near, siteRange)) mine.sites[o] = 1;
    });
    const sees = (x: number, y: number, hidden: boolean, count = eyes.length): boolean => {
      if (all) return true;
      for (let i = 0; i < count; i += 3) {
        const range = eyes[i + 2];
        const dx = eyes[i] - x;
        if (dx > range || dx < -range) continue;
        const d = distance(eyes[i], eyes[i + 1], x, y);
        if (d <= near) return true;
        if (!hidden && d <= range && clearLine(city, eyes[i], eyes[i + 1], x, y)) return true;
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
