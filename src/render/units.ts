// Puts the people and vehicles of every team, van and crew where they are, for the scene to draw. They are
// larger than life, and larger still from further away, so that a phone shows who they are.
import type { TeamView, View } from '../sim/view.ts';
import type { Bands } from './band.ts';
import { FLAT, RISE, screenX, screenY, type Camera } from './camera.ts';
import type { Hills } from './hills.ts';
import type { CarModel, ModelName } from './models.ts';
import type { Motion } from './motion.ts';
import { colorOf, rgb } from './palette.ts';

/** Below this zoom there are only badges. */
export const FIGURES_FROM = 0.34;

/** Numbers for each figure: x, y, z, direction x and y, size, red, green, blue, step, gait, aim, kneel. */
export const PER_FIGURE = 13;
/** Numbers for each patch of light or shadow on the ground: x, y, z, direction x and y, half length and width, red, green, blue, darkness. */
export const PER_PATCH = 11;
export interface Crowd {
  figures: Map<ModelName, number[]>;
  patches: number[];
  /** What they hide of the lines on the ground, on the screen: for each a stroke from x, y to x, y and its width. */
  covers: number[];
}

/** Figures are drawn this much higher than wide, because houses are drawn lower than they are. */
export const STRETCH = 1.25;
/** Pixels from the feet of a person to the top of the head: enough to be seen, little enough to walk at the speed they have. */
const heightOf = (cam: Camera): number => 7.5 + 5.5 * cam.zoom;
/** Height of a person in metres of the map. */
export const tall = (cam: Camera): number => heightOf(cam) / (STRETCH * RISE * cam.zoom);
/** Room to leave above a team for whatever is drawn over it. */
export const headroom = (cam: Camera): number => heightOf(cam) * 1.5;

export interface Placed {
  t: TeamView;
  /** Middle of the team on the map, and how high the ground or roof is there. */
  x: number;
  y: number;
  z: number;
  /** Where its feet are on the screen. */
  sx: number;
  sy: number;
  /** Direction it faces. */
  fx: number;
  fy: number;
  moving: boolean;
  /** Feet of everybody who is drawn, on the screen: x and y in turn. Without figures, the marker. */
  feet: number[];
  /** Middle of its tag, below them all. */
  tag: [x: number, y: number];
}

/** Where each team stands. Teams at the same place stand side by side. */
export function placeTeams(cam: Camera, hills: Hills, view: View, motion: Motion, now: number): Placed[] {
  const out: Placed[] = [];
  const near = cam.zoom >= FIGURES_FROM;
  for (const t of [...view.teams].sort((a, b) => a.id - b.id)) {
    const at = motion.at(t.id, now) ?? { x: t.x, y: t.y, fx: 0, fy: 1, moving: false, sure: false };
    const inside = t.inside >= 0;
    let { x, y } = at;
    if (inside) [x, y] = motion.site(t.inside);
    const z = inside && near ? hills.roofs[t.inside] : hills.at(x, y);
    const sy = screenY(cam, y, z);
    let sx = screenX(cam, x);
    // A long column may still be in sight when its first are not.
    const margin = near ? 220 : 80;
    if (sx < -margin || sy < -margin || sx > cam.width + margin || sy > cam.height + margin) continue;
    // Their figures and tags must not cover each other.
    const wide = near ? 40 : 32;
    if (t.ride !== 3) {
      for (let i = 0; i < 8 && out.some((p) => Math.abs(p.sx - sx) < wide - 2 && Math.abs(p.sy - sy) < wide - 2); i++) {
        sx += wide;
        x += wide / cam.zoom;
      }
    }
    out.push({ t, x, y, z, sx, sy, fx: at.fx, fy: at.fy, moving: at.moving, feet: [sx, sy], tag: [sx, sy + 13] });
  }
  return out;
}

const NEAR_WHITE: [number, number, number] = [235, 232, 245];
/** From the middle to the front of each vehicle, and half its width, in body heights. */
const LONG: Record<CarModel, [number, number]> = { van: [0.71, 0.32], loaded: [0.71, 0.32], crew: [0.76, 0.32], truck: [0.98, 0.35], armour: [0.92, 0.38] };
const HEADLIGHT = [0.5, 0.44, 0.3];
const BRAKES = [0.3, 0.03, 0.03];

/** Everybody who is drawn at this zoom. */
export function crowdOf(cam: Camera, hills: Hills, view: View, motion: Motion, bands: Bands, placed: Placed[], now: number): Crowd | null {
  const dt = bands.tick(now);
  if (cam.zoom < FIGURES_FROM) return null;
  const figures: Crowd['figures'] = new Map();
  const patches: number[] = [];
  const covers: number[] = [];
  const size = tall(cam);
  const add = (model: ModelName, x: number, y: number, z: number, fx: number, fy: number, scale: number, color: number[], light = 1, pose = [0, 0, 0, 0]) => {
    const [sx, sy] = [screenX(cam, x), screenY(cam, y, z)];
    const edge = 2.5 * size * cam.zoom;
    if (sx < -edge || sy < -edge || sx > cam.width + edge || sy > cam.height + edge) return;
    const list = figures.get(model) ?? [];
    figures.set(model, list);
    if (model in LONG) {
      const [half, wide] = LONG[model as CarModel];
      const [dx, dy, up] = [fx * (half - wide * 0.7) * size * cam.zoom, fy * (half - wide * 0.7) * size * cam.zoom * FLAT, 0.42 * size * STRETCH * RISE * cam.zoom];
      covers.push(sx - dx, sy - dy - up, sx + dx, sy + dy - up, wide * 2.3 * size * cam.zoom);
    } else covers.push(sx, sy, sx, sy - 0.85 * scale * STRETCH * RISE * cam.zoom, 0.3 * scale * cam.zoom);
    list.push(x, y, z, fx, fy, scale, (color[0] / 255) * light, (color[1] / 255) * light, (color[2] / 255) * light, ...pose);
  };
  const patch = (x: number, y: number, z: number, fx: number, fy: number, long: number, wide: number, [r, g, b]: number[], dark: number) =>
    patches.push(x, y, z, fx, fy, long, wide, r, g, b, dark);

  /** A vehicle whose front is `back` metres behind the place of its team or worker: both its axles are on the way it came. */
  const drive = (id: number, model: CarModel, back: number, color: number[], lit: boolean, key = `${id}`, ox = 0, oy = 0, right = 0): [number, number] => {
    const [half, wide] = LONG[model];
    const [ax, ay] = motion.behind(id, now, back + half * 0.4 * size);
    const [bx, by] = motion.behind(id, now, back + half * 1.6 * size);
    const at = motion.at(id, now);
    let [fx, fy] = [ax - bx, ay - by];
    const d = Math.sqrt(fx * fx + fy * fy);
    // Turning round in the street the axles meet for a moment.
    [fx, fy] = d > half * 0.3 * size ? [fx / d, fy / d] : at ? [at.fx, at.fy] : [0, 1];
    [fx, fy] = bands.steer(key, fx, fy, at?.sure ?? false, dt);
    const [x, y] = [(ax + bx) / 2 + ox + fy * right, (ay + by) / 2 + oy - fx * right];
    const z = hills.at(x, y);
    patch(x, y, z, fx, fy, half * 1.15 * size, wide * 1.35 * size, [0, 0, 0], 0.6);
    add(model, x, y, z, fx, fy, size, color);
    if (lit) {
      const front = (half + 0.75) * size;
      patch(x + fx * front, y + fy * front, z, fx, fy, 0.95 * size, 0.5 * size, HEADLIGHT, 0);
      const rear = (half + 0.12) * size;
      patch(x - fx * rear, y - fy * rear, z, fx, fy, 0.3 * size, 0.38 * size, BRAKES, 0);
    }
    return [x, y];
  };

  const here = new Set<number>();
  const onScreen = (x: number, y: number, z: number): [number, number] => [screenX(cam, x), screenY(cam, y, z)];
  for (const p of placed) {
    const { t } = p;
    // Those in a van or on the metro are not to be seen.
    if (t.ride >= 2) continue;
    here.add(t.id);
    const color = rgb(colorOf(t.owner));
    let foe: [number, number] | null = null;
    if (t.fighting) {
      const o = placed.filter((q) => q.t.owner !== t.owner && q.t.fighting).sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - (b.x - p.x) ** 2 - (b.y - p.y) ** 2)[0];
      const d = o ? Math.hypot(o.x - p.x, o.y - p.y) : 0;
      if (o && d > 1) foe = [o.x, o.y];
    }
    // Vehicles go in front, one after the other.
    let back = 0;
    const feet: number[] = [];
    const at = motion.at(t.id, now)!;
    const [ox, oy] = [p.x - at.x, p.y - at.y];
    for (const kind of t.kinds) {
      if (kind !== 'truck' && kind !== 'armour') continue;
      if (t.inside >= 0) {
        const x = p.x - p.fx * back;
        const y = p.y - p.fy * back;
        patch(x, y, p.z, p.fx, p.fy, LONG[kind][0] * 1.15 * size, LONG[kind][1] * 1.35 * size, [0, 0, 0], 0.6);
        add(kind, x, y, p.z, p.fx, p.fy, size, color);
        feet.push(...onScreen(x, y, p.z));
      } else {
        const [x, y] = drive(t.id, kind, back, color, p.moving, `${t.id} ${back / size}`, ox, oy);
        feet.push(...onScreen(x, y, hills.at(x, y)));
      }
      back += (LONG[kind][0] * 2 + 0.3) * size;
    }
    for (const w of bands.step(t, p.x, p.y, [p.fx, p.fy], at.sure, foe, size, back, motion, now, dt)) {
      const z = t.inside >= 0 ? p.z : hills.at(w.x, w.y);
      const big = (w.model === 'head' ? 1.2 : w.model === 'officer' ? 1.1 : 0.96 + w.own * 0.09) * size;
      feet.push(...onScreen(w.x, w.y, z));
      patch(w.x, w.y, z, w.fx, w.fy, 0.2 * size, 0.22 * size, [0, 0, 0], 0.5);
      add(w.model, w.x, w.y, z, w.fx, w.fy, big, w.model === 'person' ? NEAR_WHITE : color, 0.86 + ((w.own * 3) % 1) * 0.2, [w.step, w.gait, w.aim, w.kneel]);
      // Now and then a shot lights up the street.
      if (w.aim > 0.8 && w.model !== 'shield' && Math.sin(now / 47 + w.own * 400) > 0.93) {
        patch(w.x + w.fx * 0.5 * size, w.y + w.fy * 0.5 * size, z + 0.6 * size, w.fx, w.fy, 0.3 * size, 0.2 * size, [1, 0.8, 0.4], 0);
      }
    }
    if (feet.length > 0) p.feet = feet;
    if (t.cargo === 2) {
      const [x, y] = t.inside >= 0 ? [p.x, p.y] : motion.behind(t.id, now, LONG.truck[0] * 1.3 * size);
      add('object', x, y, (t.inside >= 0 ? p.z : hills.at(x, y)) + size * 1.03 * STRETCH, p.fx, p.fy, size, color);
    }
  }
  // Tags go below everybody, and not on top of each other.
  const tags: Array<[number, number]> = [];
  for (const p of placed) {
    if (p.feet.length > 2) {
      let [left, right, low] = [Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.feet.length; i += 2) {
        left = Math.min(left, p.feet[i]);
        right = Math.max(right, p.feet[i]);
        low = Math.max(low, p.feet[i + 1]);
      }
      p.tag = [(left + right) / 2, low + 14];
    }
    for (let i = 0; i < 6 && tags.some((o) => Math.abs(o[0] - p.tag[0]) < 36 && Math.abs(o[1] - p.tag[1]) < 20); i++) p.tag[1] += 20;
    tags.push(p.tag);
  }

  // Vans on the same way keep their distance instead of driving through each other.
  bands.drawn.clear();
  const spots: Array<[x: number, y: number, fx: number, fy: number]> = [];
  for (const w of [...view.workers].sort((a, b) => a.id - b.id)) {
    const at = motion.at(w.id, now) ?? { x: w.x, y: w.y, fx: 0, fy: 1, moving: false, sure: false };
    const sx = screenX(cam, at.x);
    if (sx < -60 || sx > cam.width + 60) continue;
    const sy = screenY(cam, at.y, hills.at(at.x, at.y));
    if (sy < -60 || sy > cam.height + 80) continue;
    const model: CarModel = w.kind === 'crew' ? 'crew' : w.load > 0 ? 'loaded' : 'van';
    const room = LONG[model][0] * 2.15 * size;
    let want = 0;
    for (let i = 0; i < 4; i++) {
      const [x, y] = motion.behind(w.id, now, want);
      if (!spots.some((o) => (o[0] - x) ** 2 + (o[1] - y) ** 2 < room * room * 0.8 && o[2] * at.fx + o[3] * at.fy > -0.3)) break;
      want += room;
    }
    const old = bands.queue.get(w.id);
    const back = old === undefined ? want : old + (want - old) * (1 - Math.exp(-dt * 3));
    bands.queue.set(w.id, back);
    const [x, y] = motion.behind(w.id, now, back);
    spots.push([x, y, at.fx, at.fy]);
    // Whoever meets somebody coming the other way, or round a corner, keeps to the right.
    const meets = view.workers.some((o) => {
      const other = o.id === w.id ? null : motion.at(o.id, now);
      return other && other.fx * at.fx + other.fy * at.fy < 0.5 && (other.x - x) ** 2 + (other.y - y) ** 2 < (room * 1.6) ** 2;
    });
    const was = bands.aside.get(w.id) ?? 0;
    const aside = was + (Number(meets) - was) * (1 - Math.exp(-dt * 4));
    bands.aside.set(w.id, aside);
    const right = aside * LONG[model][1] * 1.1 * size;
    const [cx, cy] = drive(w.id, model, back, rgb(colorOf(w.owner)), at.moving, `${w.id}`, 0, 0, right);
    bands.drawn.set(w.id, onScreen(cx, cy, hills.at(cx, cy)));
    here.add(w.id);
  }
  bands.keep(here);
  return { figures, patches, covers };
}
