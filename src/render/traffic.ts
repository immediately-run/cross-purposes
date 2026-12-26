// Traffic: gives every vehicle a place of its own in the street. The rules let any number of vans be at the
// same spot; here no vehicle ever moves into another one. They drive on the right, wait behind whoever is in
// front, go round whoever is parked, back up, and people make way for them. A vehicle may lag behind its real
// place for that, and catches up; if it cannot get on at all, it vanishes and turns up where there is room.
// Only for looks.
import type { CarModel } from './models.ts';
import type { Motion } from './motion.ts';

/** From the middle to the front of each vehicle, and half its width, in body heights. */
export const LONG: Record<CarModel, [number, number]> = { van: [0.71, 0.32], loaded: [0.71, 0.32], crew: [0.76, 0.32], truck: [0.98, 0.35], armour: [0.92, 0.38] };
/** Vehicles are drawn a little smaller than people would have them, so that two fit beside each other. */
export const CAR = 0.92;
/** From the middle of the street to the middle of a lane, in body heights. */
const LANE = 0.29;
/** Lanes are narrow: only the mirrors may touch. */
const SLIM = 0.92;
/** Vehicles keep a distance to whoever is in front, as if they were this much longer. */
const GAP = 1.2;
/** Seconds without getting on before somebody looks for another place, and how long it takes to vanish or turn up. */
const PATIENCE = 3;
const VANISH = 0.22;
/** Whoever stops leaves the crossing free: this far from the middle of it, in body heights. */
const REST = 0.75;
/** No vehicle stays further behind its real place than this, in metres. */
const FAR = 230;

interface Box {
  x: number;
  y: number;
  fx: number;
  fy: number;
  half: number;
  wide: number;
}

export interface Car extends Box {
  id: number;
  model: CarModel;
  /** Metres from its real place back to its front, along the way it came. */
  lag: number;
  /** 1 on the right, -1 on the left: where it wants to be, and where it is. */
  lane: 1 | -1;
  aside: number;
  /** Its place in the middle of the street, and the direction of the street there. */
  mx: number;
  my: number;
  wx: number;
  wy: number;
  speed: number;
  /** Whether it has anywhere to go. */
  going: boolean;
  /** Seconds since it last got on, and for how long it still backs up to let somebody by. */
  stuck: number;
  yields: number;
  /** How much of it is there, 0 to 1, and whether it is about to vanish. */
  there: number;
  leaves: boolean;
  /** Whether it has lost its place in its team. */
  apart: boolean;
  /** Its real place when it was last drawn, and when that was. */
  px: number;
  py: number;
  seen: number;
}

/** How deep two vehicles are in each other when mirrors may touch; the first one may be made longer. */
const into = (a: Box, b: Box, longer = 1): number => depth({ ...a, half: a.half * longer, wide: a.wide * SLIM }, { ...b, wide: b.wide * SLIM });

/** How deep two boxes are in each other, in metres; negative if they are apart. */
export function depth(a: Box, b: Box): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  let least = Infinity;
  for (const [ux, uy] of [[a.fx, a.fy], [-a.fy, a.fx], [b.fx, b.fy], [-b.fy, b.fx]]) {
    const reach = a.half * Math.abs(a.fx * ux + a.fy * uy) + a.wide * Math.abs(a.fx * uy - a.fy * ux) + b.half * Math.abs(b.fx * ux + b.fy * uy) + b.wide * Math.abs(b.fx * uy - b.fy * ux);
    least = Math.min(least, reach - Math.abs(dx * ux + dy * uy));
  }
  return least;
}

export class Traffic {
  readonly cars = new Map<string, Car>();
  private now = 0;

  /** Where the middle of a vehicle is when its front is `lag` metres behind its place: both axles are on the way it came. */
  private middle(motion: Motion, id: number, lag: number, half: number): { mx: number; my: number; wx: number; wy: number } {
    const { now } = this;
    const [ax, ay] = motion.behind(id, now, lag + half * 0.4);
    const [bx, by] = motion.behind(id, now, lag + half * 1.6);
    const [cx, cy] = motion.behind(id, now, lag + half);
    const d = Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
    const at = motion.at(id, now);
    // Turning round in the street the axles meet for a moment.
    const [wx, wy] = d > half * 0.3 ? [(ax - bx) / d, (ay - by) / d] : at ? [at.fx, at.fy] : [0, 1];
    // In a bend the middle stays between its axles and the street, so that it does not cut the corner.
    return { mx: (ax + bx) / 4 + cx / 2, my: (ay + by) / 4 + cy / 2, wx, wy };
  }

  private boxAt(m: { mx: number; my: number; wx: number; wy: number }, aside: number, size: number, half: number, wide: number): Box {
    const right = aside * LANE * size;
    return { x: m.mx + m.wy * right, y: m.my - m.wx * right, fx: m.wx, fy: m.wy, half, wide };
  }

  /** Begin a picture; vehicles that have not been drawn lately are forgotten. */
  begin(now: number): void {
    this.now = now;
    for (const [key, c] of this.cars) if (now - c.seen > 400) this.cars.delete(key);
  }

  /** The first free place on its way, from `from` metres behind its real place. */
  private place(motion: Motion, c: Car, from: number, others: Car[], size: number, people: ReadonlyArray<readonly number[]>): number | null {
    for (let lag = from; lag < FAR; lag += size * 0.2) {
      const box = this.boxAt(this.middle(motion, c.id, lag, c.half), 1, size, c.half, c.wide);
      if (others.some((o) => into(box, o, GAP) > 0)) continue;
      if (!people.some(([x, y]) => (x - box.x) ** 2 + (y - box.y) ** 2 < (c.half + size * 0.4) ** 2)) return lag;
    }
    return null;
  }

  private put(motion: Motion, c: Car, lag: number, size: number): void {
    const m = this.middle(motion, c.id, lag, c.half);
    Object.assign(c, m, this.boxAt(m, 1, size, c.half, c.wide), { leaves: false, lag, lane: 1, aside: 1, speed: 0, stuck: 0, yields: 0 });
  }

  /**
   * Move one vehicle. `goal` is given for those that belong to a team, which have their place in it, so many
   * metres behind its front. `people` are points where somebody stands, which are left free when parking.
   */
  drive(key: string, id: number, model: CarModel, goal: number | null, size: number, motion: Motion, dt: number, people: ReadonlyArray<readonly number[]> = []): Car {
    const at = motion.at(id, this.now) ?? { x: 0, y: 0, fx: 0, fy: 1, moving: false };
    const [half, wide] = [LONG[model][0] * size * CAR, LONG[model][1] * size * CAR];
    const to = goal ?? (at.moving ? 0 : REST * size);
    const stands = at.moving ? [] : people;
    const near = (c: Car, far: number): Car[] => [...this.cars.values()].filter((o) => o !== c && !(o.leaves && o.there === 0) && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < far * far);
    let c = this.cars.get(key);
    const went = c ? Math.sqrt((at.x - c.px) ** 2 + (at.y - c.py) ** 2) : 0;
    if (c) {
      const m = this.middle(motion, id, c.lag + went, half);
      // Somebody who was out of sight, or of whom we now know better where they came from.
      if (Math.sqrt((m.mx - c.mx) ** 2 + (m.my - c.my) ** 2) > size * 2 + went) c = undefined;
    }
    if (!c) {
      c = { id, model, half, wide, x: at.x, y: at.y, fx: at.fx, fy: at.fy, mx: 0, my: 0, wx: 0, wy: 1, lag: to, lane: 1, aside: 1, speed: 0, going: at.moving, stuck: 0, yields: 0, there: 1, leaves: false, apart: false, px: at.x, py: at.y, seen: this.now };
      this.cars.set(key, c);
      this.put(motion, c, this.place(motion, c, to, near(c, FAR * 2), size, stands) ?? to, size);
      return c;
    }

    Object.assign(c, { model, half, wide, px: at.x, py: at.y, seen: this.now });
    c.there = Math.max(0, Math.min(1, c.there + (c.leaves ? -dt : dt) / VANISH));
    if (c.leaves && c.there === 0) {
      const free = this.place(motion, c, to, near(c, FAR * 2), size, stands);
      this.put(motion, c, free ?? to, size);
      return c;
    }

    const others = near(c, size * 9);
    const real = c.lag + went;
    const late = real - to;
    // As fast as its real place moves, and faster if it has to catch up.
    const pace = dt > 0 ? went / dt : 0;
    const wish = late > size * 0.05 ? pace + Math.max(size * 1.2, pace * 0.5) + Math.max(0, late - size * 2) * 0.5 : late > 0 || at.moving ? pace : 0;
    c.speed = Math.min(wish, c.speed + size * 6 * dt);
    const step = Math.max(0, Math.min(late, c.speed * dt));
    this.choose(c, real, others, size, motion, at.moving);
    const turn = Math.abs(c.lane - c.aside);
    const aside = c.aside + Math.sign(c.lane - c.aside) * Math.min(turn, dt * (step > 0 || turn > 0.8 ? 2.4 : 0.7));

    const now: Box = { x: c.x, y: c.y, fx: c.fx, fy: c.fy, half, wide };
    const deep = others.map((o) => into(now, o));
    const close = others.map((o) => into(now, o, GAP));
    let inFront: Car | undefined;
    /** Make a move, unless it leads into somebody, or further into them. */
    const move = (by: number, side: number, longer: number): boolean => {
      const m = this.middle(motion, id, real - by, half);
      // Whoever turns back is on the other side of the street all of a sudden.
      const lies = m.wx * c.wx + m.wy * c.wy < -0.2 ? -side : side;
      const box = this.boxAt(m, lies, size, half, wide);
      // It swings round instead of flipping over.
      const [was, want] = [Math.atan2(c.fy, c.fx), Math.atan2(m.wy, m.wx)];
      const angle = was + Math.max(-7 * dt, Math.min(7 * dt, Math.atan2(Math.sin(want - was), Math.cos(want - was))));
      [box.fx, box.fy] = [Math.cos(angle), Math.sin(angle)];
      inFront = others.find((o, i) => into(box, o) > Math.max(0, deep[i]) + 0.001 || (longer > 1 && into(box, o, longer) > Math.max(0, close[i]) + 0.001));
      if (inFront) return false;
      Object.assign(c, m, box, { lag: real - by, aside: lies });
      return true;
    };

    // Two who wait for each other: whoever overtakes, or came later, backs up until the other one is past.
    c.yields = Math.max(0, c.yields - dt);
    if (c.stuck > 0.5 && c.yields === 0 && others.some((o) => o.going && o.stuck > 0.3 && o.yields === 0 && o.fx * c.fx + o.fy * c.fy < 0.3
      && (o.x - c.x) * c.fx + (o.y - c.y) * c.fy > 0 && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < (size * 2.2) ** 2 && (o.lane === c.lane ? c.id > o.id : c.lane === -1))) c.yields = 1.2;
    const inside = deep.some((d) => d > size * 0.02);
    const back = -size * 1.5 * dt;
    let on = false;
    if ((inside || c.yields > 0) && real < FAR && move(back, c.aside, 1)) c.speed = 0;
    else if ((step > 0 || went === 0) && (move(step, aside, GAP) || (step > 0 && (move(step, c.aside, GAP) || move(step * 0.4, aside, GAP))))) on = true;
    else {
      // Wait here; its real place may have moved on.
      const waits = inFront;
      if (!move(0, aside, 1) && !move(0, c.aside, 1)) c.lag = real;
      inFront = waits;
      c.speed = 0;
    }
    // Whoever has arrived and waits behind others is parked, too.
    c.going = at.moving || (on && step > 0.01);
    c.apart = goal !== null && Math.abs(c.lag - goal) > size * 0.4;
    // Those in a line behind somebody who waits are more patient than the first.
    const first = inFront as Car | undefined;
    const inLine = first !== undefined && first.stuck > 0 && first.fx * c.fx + first.fy * c.fy > 0.3;
    c.stuck = on || (!at.moving && late < size * 4) ? 0 : c.stuck + dt * (inLine ? 0.3 : 1);
    if (c.lag > FAR * 0.7 || c.stuck > PATIENCE) {
      const free = this.place(motion, c, to, near(c, FAR * 2), size, stands);
      if (free !== null && free < c.lag - size) c.leaves = true;
      else c.stuck = Math.min(c.stuck, PATIENCE - 1);
    }
    return c;
  }

  /** Which side of the street to drive on: the right, unless somebody is parked there and nobody comes towards us. */
  private choose(c: Car, lag: number, others: Car[], size: number, motion: Motion, moving: boolean): void {
    if (others.length === 0) {
      c.lane = 1;
      return;
    }
    const free = (lane: 1 | -1, reach: number): boolean => {
      for (let k = -1.2 * size; k <= reach * size; k += 0.6 * size) {
        const over = Math.max(0, k - lag);
        const m = this.middle(motion, c.id, Math.max(0, lag - k), c.half);
        // Not beyond the point where it turns back.
        if (k > 0 && m.wx * c.wx + m.wy * c.wy < -0.2) break;
        const box = this.boxAt({ ...m, mx: m.mx + m.wx * over, my: m.my + m.wy * over }, lane, size, c.half, c.wide * 0.9);
        for (const o of others) {
          const same = o.fx * m.wx + o.fy * m.wy;
          let other: Box = o;
          if (o.going) {
            // Those going our way stay in front, and whoever crosses is waited for.
            if (same > -0.3) continue;
            other = this.boxAt(o, o.lane, size, o.half, o.wide);
          }
          if (depth(box, { ...other, wide: other.wide * 0.9 }) > 0) return false;
        }
      }
      return true;
    };
    if (c.lane === -1) {
      if (free(1, 0.8) || !free(-1, 0.8)) c.lane = 1;
    } else if (moving && !free(1, 1.4) && free(-1, 4)) c.lane = -1;
  }

  /** Where somebody who wants to be at x, y stands instead, to let vehicles by; `own` is their number in [0, 1). */
  dodge(x: number, y: number, size: number, team: number, own: number, ahead: boolean): [x: number, y: number] {
    for (let turn = 0; turn < 2; turn++) {
      for (const c of this.cars.values()) {
        if ((c.id === team && !c.apart) || c.there === 0) continue;
        const [dx, dy] = [x - c.x, y - c.y];
        if (dx * dx + dy * dy > (size * 3) ** 2) continue;
        const along = dx * c.fx + dy * c.fy;
        const right = dx * c.fy - dy * c.fx;
        const room = c.wide + size * 0.2;
        if (along < -c.half - size * 0.15 || along > c.half + size * (ahead && c.speed > 0 ? 1.1 : 0.15) || Math.abs(right) >= room) continue;
        // To the side where the street is, not the houses; or wherever nobody else drives.
        const side = c.aside > 0 ? -1 : 1;
        const wide = ahead ? room + own * 0.3 * size : room;
        const ends = c.half + size * 0.2;
        const ways = [[along, side * wide], [-ends - own * size * 1.5, right], [ends + own * size * 1.5 + (c.speed > 0 ? size : 0), right]].map(([a, r]) => [c.x + c.fx * a + c.fy * r, c.y + c.fy * a - c.fx * r]);
        [x, y] = ways.find(([wx, wy]) => ![...this.cars.values()].some((o) => o !== c && o.there > 0 && Math.abs((wx - o.x) * o.fx + (wy - o.y) * o.fy) < o.half && Math.abs((wx - o.x) * o.fy - (wy - o.y) * o.fx) < o.wide)) ?? ways[0];
      }
    }
    return [x, y];
  }
}
